import { Router } from 'express';
import { z } from 'zod';
import User, { PUBLIC_USER } from '../models/User.js';
import { CollabRequest, Conversation, Message } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getProject, assertOwner, ensureProjectChat } from '../utils/access.js';
import { badRequest, conflict, forbidden, notFound, isObjectId } from '../utils/http.js';
import { notify, logActivity } from '../utils/events.js';
import * as ai from '../services/ai/index.js';

const router = Router();
router.use(requireAuth);

const populate = [
  { path: 'project', select: 'title cover status owner' },
  { path: 'from', select: PUBLIC_USER },
  { path: 'to', select: PUBLIC_USER },
];

const MAX_MEMBERS = 12;

router.post(
  '/requests',
  validate(
    z.object({
      projectId: z.string(),
      role: z.string().trim().max(60).default(''),
      message: z.string().trim().max(600).default(''),
    })
  ),
  async (req, res) => {
    const project = await getProject(req.body.projectId);
    if (project.isDraft) throw notFound('Project');
    if (project.isMember(req.user._id)) throw badRequest("You're already on this team");
    if (!project.openToCollab) throw badRequest('This project is not open to collaboration right now');
    if (await CollabRequest.exists({ project: project._id, from: req.user._id, status: 'pending' }))
      throw conflict('You already have a pending request for this project');

    const request = await CollabRequest.create({
      project: project._id,
      type: 'request',
      from: req.user._id,
      to: project.owner,
      role: req.body.role,
      message: req.body.message,
    });
    notify(project.owner, {
      actor: req.user._id,
      type: 'collab_request',
      title: `${req.user.name} wants to join "${project.title}"`,
      body: req.body.message.slice(0, 140),
      link: '/requests?box=incoming',
    });
    await request.populate(populate);
    res.status(201).json({ request });
  }
);

router.post(
  '/invites',
  validate(
    z.object({
      projectId: z.string(),
      userId: z.string(),
      role: z.string().trim().max(60).default(''),
      message: z.string().trim().max(600).default(''),
    })
  ),
  async (req, res) => {
    const project = await getProject(req.body.projectId);
    assertOwner(project, req.user);
    if (!isObjectId(req.body.userId)) throw notFound('User');
    const invitee = await User.findById(req.body.userId);
    if (!invitee || invitee.isBanned) throw notFound('User');
    if (project.isMember(invitee._id)) throw badRequest(`${invitee.name} is already on the team`);
    if (await CollabRequest.exists({ project: project._id, to: invitee._id, status: 'pending' }))
      throw conflict(`${invitee.name} already has a pending invite or request`);

    const request = await CollabRequest.create({
      project: project._id,
      type: 'invite',
      from: req.user._id,
      to: invitee._id,
      role: req.body.role,
      message: req.body.message,
    });
    notify(invitee._id, {
      actor: req.user._id,
      type: 'collab_invite',
      title: `${req.user.name} invited you to "${project.title}"`,
      body: req.body.message.slice(0, 140),
      link: '/requests?box=incoming',
    });
    await request.populate(populate);
    res.status(201).json({ request });
  }
);

router.get('/requests', async (req, res) => {
  const box = req.query.box === 'outgoing' ? 'from' : 'to';
  const filter = { [box]: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  const items = await CollabRequest.find(filter).populate(populate).sort({ createdAt: -1 }).limit(100);
  res.json({ items });
});

router.patch(
  '/requests/:id',
  validate(z.object({ action: z.enum(['accept', 'reject', 'cancel']) })),
  async (req, res) => {
    if (!isObjectId(req.params.id)) throw notFound('Request');
    const request = await CollabRequest.findById(req.params.id);
    if (!request) throw notFound('Request');
    if (request.status !== 'pending') throw badRequest(`This request was already ${request.status}`);

    const me = String(req.user._id);
    const { action } = req.body;
    if (action === 'cancel' && String(request.from) !== me) throw forbidden('Only the sender can cancel');
    if (action !== 'cancel' && String(request.to) !== me) throw forbidden('Only the receiver can answer this');

    const project = await getProject(request.project);

    if (action === 'accept') {
      const newMember = request.type === 'request' ? request.from : request.to;
      if (project.members.length >= MAX_MEMBERS) throw badRequest(`Teams are limited to ${MAX_MEMBERS} members`);
      if (!project.isMember(newMember)) {
        project.members.push({ user: newMember, role: 'collaborator', title: request.role });
        await project.save();
      }
      const chat = await ensureProjectChat(project);
      const person = await User.findById(newMember).select('name');
      await Message.create({ conversation: chat._id, sender: null, text: `${person?.name || 'Someone'} joined the team` });
      await Conversation.updateOne({ _id: chat._id }, { lastMessage: { text: `${person?.name} joined the team`, at: new Date() } });
      logActivity(project._id, newMember, `joined the team${request.role ? ` as ${request.role}` : ''}`);
      // the sender is the one waiting for an answer (requester, or the owner who invited)
      notify(request.from, {
        actor: req.user._id,
        type: 'collab_accepted',
        title: request.type === 'request' ? `You're in! You joined "${project.title}"` : `${req.user.name} accepted your invite to "${project.title}"`,
        link: `/workspace/${project._id}`,
      });
    } else if (action === 'reject') {
      notify(request.from, {
        actor: req.user._id,
        type: 'collab_rejected',
        title: `Your ${request.type} for "${project.title}" was declined`,
        link: `/projects/${project._id}`,
      });
    }

    request.status = { accept: 'accepted', reject: 'rejected', cancel: 'cancelled' }[action];
    request.respondedAt = new Date();
    await request.save();
    await request.populate(populate);
    res.json({ request });
  }
);

// owner removes a member, or a member leaves
router.delete('/projects/:id/members/:userId', async (req, res) => {
  const project = await getProject(req.params.id);
  const target = req.params.userId;
  const leaving = String(req.user._id) === target;
  if (!leaving) assertOwner(project, req.user);
  if (project.isOwner(target)) throw badRequest("The owner can't leave. Transfer or delete the project instead.");
  if (!project.isMember(target)) throw notFound('Member');

  project.members = project.members.filter((m) => String(m.user) !== target);
  await project.save();
  await ensureProjectChat(project);
  const person = await User.findById(target).select('name');
  logActivity(project._id, req.user._id, leaving ? 'left the team' : `removed ${person?.name || 'a member'} from the team`);
  if (!leaving) {
    notify(target, {
      actor: req.user._id,
      type: 'collab_removed',
      title: `You were removed from "${project.title}"`,
      link: `/projects/${project._id}`,
    });
  }
  res.json({ ok: true });
});

// AI Collaborator Match: shortlist by skills first, then let the AI rank
router.get('/projects/:id/match', async (req, res) => {
  const project = await getProject(req.params.id);
  assertOwner(project, req.user);

  const memberIds = project.members.map((m) => m.user);
  const wanted = [...project.techStack, ...project.tags, ...project.rolesNeeded].map(
    (s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
  );
  const base = { _id: { $nin: memberIds }, isBanned: false };
  let pool = wanted.length ? await User.find({ ...base, skills: { $in: wanted } }).limit(25) : [];
  if (pool.length < 8) {
    const extra = await User.find({ ...base, _id: { $nin: [...memberIds, ...pool.map((u) => u._id)] }, availability: 'open' })
      .sort({ followersCount: -1 })
      .limit(8 - pool.length);
    pool = pool.concat(extra);
  }

  const ranked = await ai.matchCollaborators(project, pool);
  const byId = new Map(pool.map((u) => [String(u._id), u]));
  const pending = new Set(
    (await CollabRequest.find({ project: project._id, status: 'pending' }).select('from to')).flatMap((r) => [String(r.from), String(r.to)])
  );
  const items = ranked.slice(0, 8).map((r) => {
    const u = byId.get(String(r.userId));
    return {
      user: { _id: u._id, name: u.name, username: u.username, avatar: u.avatar, headline: u.headline, kind: u.kind, skills: u.skills, availability: u.availability },
      score: Math.round(r.score),
      reason: r.reason,
      pending: pending.has(String(u._id)),
    };
  });
  res.json({ items, mode: ai.aiMode() });
});

export default router;
