import { Router } from 'express';
import { z } from 'zod';
import Project, { STATUSES, CATEGORIES } from '../models/Project.js';
import { PUBLIC_USER } from '../models/User.js';
import { CollabRequest, Order, OwnershipHistory, Task, Meeting, Activity, Conversation, Message } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { imageUpload, fileUpload } from '../middleware/upload.js';
import { saveToGrid, removeFromGrid, streamFromGrid } from '../utils/gridfs.js';
import { getProject, assertOwner, canDownload, hasBoughtCopy, ensureProjectChat } from '../utils/access.js';
import { badRequest, notFound, forbidden } from '../utils/http.js';
import { logActivity } from '../utils/events.js';
import * as ai from '../services/ai/index.js';

const router = Router();
const TRASH_DAYS = 30;

const list = (max, len) => z.array(z.string().trim().min(1).max(len)).max(max);
const link = z.union([z.literal(''), z.string().trim().url('Enter a full URL (https://...)').max(300)]);

const projectSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    summary: z.string().trim().max(200),
    description: z.string().max(20000),
    category: z.enum(CATEGORIES),
    status: z.enum(STATUSES),
    techStack: list(15, 30),
    tags: list(10, 30),
    rolesNeeded: list(8, 40),
    repoUrl: link,
    demoUrl: link,
    progress: z.number().int().min(0).max(100),
    openToCollab: z.boolean(),
    wizardStep: z.number().int().min(1).max(5),
    sale: z.object({
      mode: z.enum(['none', 'copy', 'transfer']),
      price: z.number().min(0).max(100000),
      keepSeller: z.boolean().default(false),
    }),
  })
  .partial();

const populate = [
  { path: 'owner', select: PUBLIC_USER },
  { path: 'members.user', select: PUBLIC_USER },
];

// ---------- my projects ----------
router.get('/mine', requireAuth, async (req, res) => {
  const tab = req.query.tab || 'published';
  const me = req.user._id;
  let filter;
  if (tab === 'drafts') filter = { owner: me, isDraft: true, deletedAt: null };
  else if (tab === 'trash') filter = { owner: me, deletedAt: { $ne: null }, purged: false };
  else if (tab === 'collaborating') filter = { 'members.user': me, owner: { $ne: me }, deletedAt: null };
  else if (tab === 'purchased') {
    const ids = await Order.find({ buyer: me, mode: 'copy', status: 'paid' }).distinct('project');
    filter = { _id: { $in: ids } }; // also deleted ones, buyers keep what they paid for
  } else filter = { owner: me, isDraft: false, deletedAt: null };

  const items = await Project.find(filter).populate(populate).sort({ updatedAt: -1 }).limit(100);
  res.json({ items, trashDays: TRASH_DAYS });
});

// ---------- AI Project Coach (before the project even exists) ----------
router.post(
  '/ai/coach',
  requireAuth,
  validate(
    z.object({
      notes: z.string().trim().min(20, 'Write at least a couple of sentences').max(4000),
      status: z.enum(STATUSES).optional(),
      category: z.enum(CATEGORIES).optional(),
    })
  ),
  async (req, res) => {
    res.json({ suggestion: await ai.projectCoach(req.body), mode: ai.aiMode() });
  }
);

// ---------- create / read / update ----------
router.post('/', requireAuth, validate(projectSchema), async (req, res) => {
  const project = await Project.create({
    title: 'Untitled project',
    ...req.body,
    owner: req.user._id,
    members: [{ user: req.user._id, role: 'owner', title: 'Owner' }],
    isDraft: true,
  });
  await OwnershipHistory.create({ project: project._id, to: req.user._id, reason: 'created' });
  res.status(201).json({ project });
});

router.get('/:id', optionalAuth, async (req, res) => {
  const project = await getProject(req.params.id, { withDeleted: true });
  const user = req.user;
  const isOwner = !!user && project.isOwner(user._id);
  const isMember = !!user && project.isMember(user._id);
  const isAdmin = user?.role === 'admin';

  const boughtCopy = await hasBoughtCopy(project._id, user?._id);

  // buyers of a copy can still open a deleted project to download their files
  if ((project.deletedAt || project.isDraft) && !isOwner && !isAdmin && !boughtCopy) throw notFound('Project');

  if (!isOwner && !isMember) {
    // count a view, but not the owner's own visits
    await Project.updateOne({ _id: project._id }, { $inc: { views: 1 } });
    project.views += 1;
  }
  await project.populate(populate);

  const [pendingRequest, download] = await Promise.all([
    user && !isMember
      ? CollabRequest.findOne({ project: project._id, from: user._id, status: 'pending', type: 'request' }).select('_id')
      : null,
    canDownload(project, user),
  ]);

  const json = project.toJSON();
  if (!download) json.files = json.files.map((f) => ({ name: f.name, size: f.size, type: f.type, locked: true }));
  if (!isOwner && !isAdmin) delete json.revivalPlan;

  res.json({
    project: json,
    access: {
      isOwner,
      isMember,
      isAdmin,
      canDownload: download,
      boughtCopy,
      pendingRequestId: pendingRequest?._id || null,
    },
  });
});

router.patch('/:id', requireAuth, validate(projectSchema), async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  const { sale, ...rest } = req.body;
  Object.assign(project, rest);
  if (sale) {
    if (sale.mode !== 'none' && sale.price <= 0) throw badRequest('Set a price above 0 to sell the project');
    project.sale = sale;
  }
  await project.save();
  if (!project.isDraft && (rest.status || sale)) {
    logActivity(project._id, req.user._id, rest.status ? `changed status to ${rest.status}` : 'updated marketplace settings');
  }
  await project.populate(populate);
  res.json({ project, savedAt: new Date() });
});

router.post('/:id/publish', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  const missing = [];
  if (!project.title || project.title === 'Untitled project') missing.push('a title');
  if (project.summary.length < 10) missing.push('a short summary');
  if (project.description.length < 30) missing.push('a description (at least 30 characters)');
  if (missing.length) throw badRequest(`Add ${missing.join(', ')} before publishing`);

  project.isDraft = false;
  await project.save();
  await ensureProjectChat(project);
  logActivity(project._id, req.user._id, 'published the project');
  res.json({ project });
});

router.post('/:id/duplicate', requireAuth, async (req, res) => {
  const src = await getProject(req.params.id);
  assertOwner(src, req.user);
  const copy = await Project.create({
    owner: req.user._id,
    title: `${src.title} (copy)`.slice(0, 100),
    summary: src.summary,
    description: src.description,
    category: src.category,
    status: src.status,
    techStack: src.techStack,
    tags: src.tags,
    rolesNeeded: src.rolesNeeded,
    repoUrl: src.repoUrl,
    demoUrl: src.demoUrl,
    progress: src.progress,
    openToCollab: src.openToCollab,
    members: [{ user: req.user._id, role: 'owner', title: 'Owner' }],
    isDraft: true,
    // images and files are not copied, each project owns its own uploads
  });
  await OwnershipHistory.create({ project: copy._id, to: req.user._id, reason: 'created' });
  res.status(201).json({ project: copy });
});

// ---------- delete with undo (soft delete -> trash -> purge after 30 days) ----------
router.delete('/:id', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  const sevenDaysAgo = new Date(Date.now() - 7 * 864e5);
  if (await Order.exists({ project: project._id, mode: 'copy', status: 'paid', createdAt: { $gte: sevenDaysAgo } })) {
    throw badRequest('Someone bought this project in the last 7 days. Take it off sale instead, you can delete it after the refund window.');
  }
  project.deletedAt = new Date();
  project.removedByAdmin = !project.isOwner(req.user._id);
  await project.save();
  res.json({ ok: true, message: `Moved to trash. It will be removed for good after ${TRASH_DAYS} days.` });
});

router.post('/:id/restore', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id, { withDeleted: true });
  assertOwner(project, req.user);
  if (project.purged) throw badRequest('This project was permanently deleted');
  if (project.removedByAdmin && req.user.role !== 'admin') throw forbidden('An admin removed this project, so only an admin can restore it');
  project.deletedAt = null;
  project.removedByAdmin = false;
  await project.save();
  res.json({ project });
});

// permanent delete from the trash
router.delete('/:id/permanent', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id, { withDeleted: true });
  assertOwner(project, req.user);
  if (!project.deletedAt) throw badRequest('Move it to the trash first');
  await purgeProject(project);
  res.json({ ok: true });
});

export async function purgeProject(project) {
  // files are kept if a buyer still has a paid copy, everything else goes
  const buyers = await Order.exists({ project: project._id, mode: 'copy', status: 'paid' });
  await removeFromGrid('images', project.cover);
  for (const img of project.images) await removeFromGrid('images', img.fileId);
  if (!buyers) for (const f of project.files) await removeFromGrid('files', f.fileId);

  const convos = await Conversation.find({ project: project._id }).distinct('_id');
  const shared = await Message.find({ conversation: { $in: convos }, 'files.0': { $exists: true } }).select('files');
  for (const m of shared) for (const f of m.files) await removeFromGrid('files', f.fileId);
  await Promise.all([
    Task.deleteMany({ project: project._id }),
    Meeting.deleteMany({ project: project._id }),
    Activity.deleteMany({ project: project._id }),
    CollabRequest.deleteMany({ project: project._id }),
    Message.deleteMany({ conversation: { $in: convos } }),
    Conversation.deleteMany({ _id: { $in: convos } }),
  ]);
  if (buyers) {
    // keep a stub so buyers can still download what they paid for
    project.isDraft = true;
    project.images = [];
    project.cover = null;
    project.purged = true;
    await project.save();
  } else {
    await Project.deleteOne({ _id: project._id });
  }
}

// ---------- images & files ----------
router.post('/:id/cover', requireAuth, imageUpload.single('cover'), async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  if (!req.file) throw badRequest('Choose an image');
  const saved = await saveToGrid('images', req.file, { project: String(project._id) });
  await removeFromGrid('images', project.cover);
  project.cover = saved.fileId;
  await project.save();
  res.json({ cover: project.cover });
});

router.post('/:id/images', requireAuth, imageUpload.array('images', 6), async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  if (!req.files?.length) throw badRequest('Choose at least one image');
  if (project.images.length + req.files.length > 8) throw badRequest('A project can have up to 8 gallery images');
  for (const f of req.files) project.images.push(await saveToGrid('images', f, { project: String(project._id) }));
  await project.save();
  res.json({ images: project.images });
});

router.delete('/:id/images/:fileId', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  project.images = project.images.filter((i) => String(i.fileId) !== req.params.fileId);
  await project.save();
  await removeFromGrid('images', req.params.fileId);
  res.json({ images: project.images });
});

router.post('/:id/files', requireAuth, fileUpload.array('files', 5), async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  if (!req.files?.length) throw badRequest('Choose at least one file');
  if (project.files.length + req.files.length > 10) throw badRequest('A project can have up to 10 files');
  for (const f of req.files) project.files.push(await saveToGrid('files', f, { project: String(project._id) }));
  await project.save();
  logActivity(project._id, req.user._id, `uploaded ${req.files.length} file(s)`);
  res.json({ files: project.files });
});

router.delete('/:id/files/:fileId', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  if (await Order.exists({ project: project._id, mode: 'copy', status: 'paid' }))
    throw badRequest('Buyers have paid for these files, so they cannot be removed. Upload a new version instead.');
  project.files = project.files.filter((f) => String(f.fileId) !== req.params.fileId);
  await project.save();
  await removeFromGrid('files', req.params.fileId);
  res.json({ files: project.files });
});

// only owner, members, admins and people who bought a copy get the files
router.get('/:id/files/:fileId', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id, { withDeleted: true });
  if (!project.files.some((f) => String(f.fileId) === req.params.fileId)) throw notFound('File');
  if (!(await canDownload(project, req.user))) throw forbidden('Buy this project or join the team to download its files');
  await streamFromGrid('files', req.params.fileId, res, { download: true });
});

// ---------- AI Revival Plan ----------
router.post('/:id/ai/revival', requireAuth, async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);
  const plan = await ai.revivalPlan(project);
  project.revivalPlan = { ...plan, createdAt: new Date() };
  project.markModified('revivalPlan');
  await project.save();
  res.json({ plan: project.revivalPlan, mode: ai.aiMode() });
});

// ---------- ownership history ----------
router.get('/:id/history', async (req, res) => {
  const project = await getProject(req.params.id);
  if (project.isDraft) throw notFound('Project');
  const items = await OwnershipHistory.find({ project: project._id })
    .populate('from to', PUBLIC_USER)
    .sort({ createdAt: 1 });
  res.json({ items });
});

export default router;
