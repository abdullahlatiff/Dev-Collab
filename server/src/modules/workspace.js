import { Router } from 'express';
import { z } from 'zod';
import { PUBLIC_USER } from '../models/User.js';
import { Task, Meeting, Activity, TASK_STATUSES } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { getProject, assertMember, ensureProjectChat } from '../utils/access.js';
import { badRequest, forbidden, notFound, isObjectId } from '../utils/http.js';
import { notify, logActivity } from '../utils/events.js';

const router = Router();
router.use(requireAuth);

const STATUS_LABEL = { todo: 'To do', 'in-progress': 'In progress', review: 'Review', done: 'Done' };
// Google Meet codes look like abc-defg-hij
export const MEET_RX = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?.*)?$/;

async function workspace(req) {
  const project = await getProject(req.params.projectId);
  assertMember(project, req.user);
  return project;
}

const memberIds = (project) => project.members.map((m) => String(m.user?._id || m.user));

router.get('/:projectId', async (req, res) => {
  const project = await workspace(req);
  await project.populate('members.user', `${PUBLIC_USER} lastSeenAt`);
  const chat = await ensureProjectChat(project);
  const counts = await Task.aggregate([{ $match: { project: project._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0]));
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const nextMeeting = await Meeting.findOne({ project: project._id, startsAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) } }).sort({ startsAt: 1 });
  res.json({
    project: {
      _id: project._id,
      title: project.title,
      summary: project.summary,
      status: project.status,
      progress: project.progress,
      cover: project.cover,
      owner: project.owner,
      repoUrl: project.repoUrl,
      demoUrl: project.demoUrl,
      members: project.members,
    },
    stats: { ...byStatus, total, done: byStatus.done, percent: total ? Math.round((byStatus.done / total) * 100) : 0 },
    chatId: chat._id,
    nextMeeting,
    isOwner: project.isOwner(req.user._id),
  });
});

// ---------- tasks ----------
const taskSchema = z.object({
  title: z.string().trim().min(1, 'Task needs a title').max(140),
  description: z.string().trim().max(3000).default(''),
  status: z.enum(TASK_STATUSES).default('todo'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  label: z.string().trim().max(30).default(''),
  assignee: z.string().nullable().default(null),
  dueDate: z.string().nullable().default(null),
});

function checkAssignee(project, assignee) {
  if (assignee && !memberIds(project).includes(assignee)) throw badRequest('Tasks can only be assigned to team members');
}

router.get('/:projectId/tasks', async (req, res) => {
  const project = await workspace(req);
  const filter = { project: project._id };
  if (req.query.mine === 'true') filter.assignee = req.user._id;
  const items = await Task.find(filter).populate('assignee', 'name username avatar').sort({ status: 1, order: 1, createdAt: 1 });
  res.json({ items });
});

router.post('/:projectId/tasks', validate(taskSchema), async (req, res) => {
  const project = await workspace(req);
  checkAssignee(project, req.body.assignee);
  const last = await Task.findOne({ project: project._id, status: req.body.status }).sort({ order: -1 }).select('order');
  const task = await Task.create({
    ...req.body,
    dueDate: req.body.dueDate ? new Date(req.body.dueDate) : null,
    project: project._id,
    order: (last?.order ?? -1) + 1,
    createdBy: req.user._id,
  });
  logActivity(project._id, req.user._id, `added the task "${task.title}"`);
  if (task.assignee && !task.assignee.equals(req.user._id)) {
    notify(task.assignee, { actor: req.user._id, type: 'task', title: `${req.user.name} assigned you "${task.title}"`, link: `/workspace/${project._id}` });
  }
  await task.populate('assignee', 'name username avatar');
  res.status(201).json({ task });
});

router.patch('/:projectId/tasks/:taskId', validate(taskSchema.partial()), async (req, res) => {
  const project = await workspace(req);
  if (!isObjectId(req.params.taskId)) throw notFound('Task');
  const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
  if (!task) throw notFound('Task');
  if (req.body.assignee !== undefined) checkAssignee(project, req.body.assignee);

  const before = { status: task.status, assignee: String(task.assignee || '') };
  Object.assign(task, req.body);
  if (req.body.dueDate !== undefined) task.dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
  await task.save();

  if (req.body.status && req.body.status !== before.status) {
    logActivity(project._id, req.user._id, `moved "${task.title}" to ${STATUS_LABEL[task.status]}`);
  }
  if (req.body.assignee && req.body.assignee !== before.assignee && req.body.assignee !== String(req.user._id)) {
    notify(req.body.assignee, { actor: req.user._id, type: 'task', title: `${req.user.name} assigned you "${task.title}"`, link: `/workspace/${project._id}` });
  }
  await task.populate('assignee', 'name username avatar');
  res.json({ task });
});

// drag & drop: the client sends the new order of one column
router.post(
  '/:projectId/tasks/reorder',
  validate(z.object({ status: z.enum(TASK_STATUSES), ids: z.array(z.string()).max(500) })),
  async (req, res) => {
    const project = await workspace(req);
    const ids = req.body.ids.filter(isObjectId);
    const moved = await Task.find({ _id: { $in: ids }, project: project._id, status: { $ne: req.body.status } }).select('title');
    await Promise.all(
      ids.map((id, i) => Task.updateOne({ _id: id, project: project._id }, { status: req.body.status, order: i }))
    );
    for (const t of moved) logActivity(project._id, req.user._id, `moved "${t.title}" to ${STATUS_LABEL[req.body.status]}`);
    res.json({ ok: true });
  }
);

router.delete('/:projectId/tasks/:taskId', async (req, res) => {
  const project = await workspace(req);
  if (!isObjectId(req.params.taskId)) throw notFound('Task');
  const task = await Task.findOneAndDelete({ _id: req.params.taskId, project: project._id });
  if (!task) throw notFound('Task');
  logActivity(project._id, req.user._id, `deleted the task "${task.title}"`);
  res.json({ ok: true });
});

// ---------- meetings (Google Meet links) ----------
router.get('/:projectId/meetings', async (req, res) => {
  const project = await workspace(req);
  const items = await Meeting.find({ project: project._id }).populate('createdBy', 'name username avatar').sort({ startsAt: 1 });
  const now = Date.now();
  res.json({
    upcoming: items.filter((m) => m.startsAt.getTime() + m.durationMins * 60000 >= now),
    past: items.filter((m) => m.startsAt.getTime() + m.durationMins * 60000 < now).reverse().slice(0, 20),
  });
});

router.post(
  '/:projectId/meetings',
  validate(
    z.object({
      title: z.string().trim().min(2).max(100),
      agenda: z.string().trim().max(1000).default(''),
      startsAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Pick a date and time'),
      durationMins: z.number().int().min(5).max(480).default(30),
      meetUrl: z.string().trim().regex(MEET_RX, 'Paste a Google Meet link like https://meet.google.com/abc-defg-hij'),
    })
  ),
  async (req, res) => {
    const project = await workspace(req);
    const startsAt = new Date(req.body.startsAt);
    if (startsAt.getTime() < Date.now() - 5 * 60000) throw badRequest('Meetings must be in the future');
    const meeting = await Meeting.create({ ...req.body, startsAt, project: project._id, createdBy: req.user._id });
    logActivity(project._id, req.user._id, `scheduled the meeting "${meeting.title}"`);
    for (const id of memberIds(project)) {
      notify(id, {
        actor: req.user._id,
        type: 'meeting',
        title: `New meeting in "${project.title}": ${meeting.title}`,
        body: startsAt.toUTCString(),
        link: `/workspace/${project._id}?tab=meetings`,
      });
    }
    await meeting.populate('createdBy', 'name username avatar');
    res.status(201).json({ meeting });
  }
);

router.delete('/:projectId/meetings/:meetingId', async (req, res) => {
  const project = await workspace(req);
  if (!isObjectId(req.params.meetingId)) throw notFound('Meeting');
  const meeting = await Meeting.findOne({ _id: req.params.meetingId, project: project._id });
  if (!meeting) throw notFound('Meeting');
  if (!meeting.createdBy.equals(req.user._id) && !project.isOwner(req.user._id)) throw forbidden('Only the organiser or owner can cancel it');
  await meeting.deleteOne();
  logActivity(project._id, req.user._id, `cancelled the meeting "${meeting.title}"`);
  res.json({ ok: true });
});

// ---------- activity ----------
router.get('/:projectId/activity', async (req, res) => {
  const project = await workspace(req);
  const items = await Activity.find({ project: project._id }).populate('actor', 'name username avatar').sort({ createdAt: -1 }).limit(60);
  res.json({ items });
});

export default router;
