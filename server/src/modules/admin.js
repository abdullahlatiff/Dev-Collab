import { Router } from 'express';
import { z } from 'zod';
import User, { PUBLIC_USER } from '../models/User.js';
import Project from '../models/Project.js';
import { Order, Post, Comment, Report, AuditLog } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { badRequest, notFound, escapeRegex, pageParams, paged, isObjectId } from '../utils/http.js';
import { audit, notify } from '../utils/events.js';
import { refundOrder } from './market.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/stats', async (req, res) => {
  const since = new Date(Date.now() - 13 * 864e5);
  since.setHours(0, 0, 0, 0);
  const live = { isDraft: false, deletedAt: null };

  const [users, projects, forSale, orders, revenue, posts, openReports, byStatus, signups, sales] = await Promise.all([
    User.countDocuments(),
    Project.countDocuments(live),
    Project.countDocuments({ ...live, 'sale.mode': { $ne: 'none' } }),
    Order.countDocuments(),
    Order.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, sum: { $sum: '$amount' } } }]),
    Post.countDocuments({ isHidden: false }),
    Report.countDocuments({ status: 'open' }),
    Project.aggregate([{ $match: live }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: since }, status: 'paid' } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 }, amount: { $sum: '$amount' } } },
    ]),
  ]);

  // fill the 14 days so the chart has no gaps
  const days = [];
  for (let i = 0; i < 14; i += 1) {
    const d = new Date(since.getTime() + i * 864e5).toISOString().slice(0, 10);
    days.push({
      date: d,
      signups: signups.find((s) => s._id === d)?.n || 0,
      sales: sales.find((s) => s._id === d)?.n || 0,
      revenue: sales.find((s) => s._id === d)?.amount || 0,
    });
  }

  res.json({
    totals: { users, projects, forSale, orders, revenue: revenue[0]?.sum || 0, posts, openReports },
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
    days,
  });
});

// ---------- users ----------
router.get('/users', async (req, res) => {
  const p = pageParams(req.query, 20);
  const filter = {};
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { email: rx }];
  }
  if (req.query.banned === 'true') filter.isBanned = true;
  const [items, total] = await Promise.all([
    User.find(filter).select(`${PUBLIC_USER} email role isBanned createdAt lastSeenAt`).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    User.countDocuments(filter),
  ]);
  res.json(paged(items, total, p));
});

router.patch(
  '/users/:id',
  validate(z.object({ role: z.enum(['user', 'admin']).optional(), isBanned: z.boolean().optional(), note: z.string().max(300).default('') })),
  async (req, res) => {
    if (!isObjectId(req.params.id)) throw notFound('User');
    if (req.params.id === String(req.user._id)) throw badRequest("You can't change your own role or ban yourself");
    const user = await User.findById(req.params.id);
    if (!user) throw notFound('User');

    if (req.body.role && req.body.role !== user.role) {
      user.role = req.body.role;
      await audit(req.user._id, req.body.role === 'admin' ? 'make_admin' : 'remove_admin', 'user', user._id, req.body.note);
    }
    if (req.body.isBanned !== undefined && req.body.isBanned !== user.isBanned) {
      user.isBanned = req.body.isBanned;
      if (user.isBanned) user.tokenVersion += 1; // kick them out right away
      await audit(req.user._id, user.isBanned ? 'ban_user' : 'unban_user', 'user', user._id, req.body.note);
    }
    await user.save();
    res.json({ user });
  }
);

// ---------- projects ----------
router.get('/projects', async (req, res) => {
  const p = pageParams(req.query, 20);
  const filter = {};
  if (req.query.q) filter.title = new RegExp(escapeRegex(req.query.q), 'i');
  if (req.query.deleted === 'true') filter.deletedAt = { $ne: null };
  const [items, total] = await Promise.all([
    Project.find(filter)
      .select('title status isDraft deletedAt sale owner views salesCount createdAt')
      .populate('owner', 'name username')
      .sort({ createdAt: -1 })
      .skip(p.skip)
      .limit(p.limit),
    Project.countDocuments(filter),
  ]);
  res.json(paged(items, total, p));
});

router.delete('/projects/:id', validate(z.object({ note: z.string().max(300).default('') })), async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Project');
  const project = await Project.findById(req.params.id);
  if (!project) throw notFound('Project');
  project.deletedAt = new Date();
  project.removedByAdmin = true;
  project.sale.mode = 'none';
  await project.save();
  await audit(req.user._id, 'remove_project', 'project', project._id, req.body.note || project.title);
  notify(project.owner, { type: 'moderation', title: `Your project "${project.title}" was removed by an admin`, body: req.body.note });
  res.json({ ok: true });
});

router.post('/projects/:id/restore', async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Project');
  const project = await Project.findByIdAndUpdate(req.params.id, { deletedAt: null, removedByAdmin: false }, { returnDocument: 'after' });
  if (!project) throw notFound('Project');
  await audit(req.user._id, 'restore_project', 'project', project._id, project.title);
  res.json({ project });
});

// ---------- orders ----------
router.get('/orders', async (req, res) => {
  const p = pageParams(req.query, 20);
  const filter = {};
  if (['paid', 'refunded'].includes(req.query.status)) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Order.find(filter).populate('buyer seller', 'name username').sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    Order.countDocuments(filter),
  ]);
  res.json(paged(items, total, p));
});

router.post('/orders/:id/refund', validate(z.object({ reason: z.string().trim().max(300).default('Refunded by admin') })), async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Order');
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  await refundOrder(order, { actor: req.user._id, reason: req.body.reason, byAdmin: true });
  res.json({ order });
});

// ---------- posts ----------
router.patch('/posts/:id', validate(z.object({ isHidden: z.boolean(), note: z.string().max(300).default('') })), async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Post');
  const post = await Post.findByIdAndUpdate(req.params.id, { isHidden: req.body.isHidden }, { returnDocument: 'after' });
  if (!post) throw notFound('Post');
  await audit(req.user._id, req.body.isHidden ? 'hide_post' : 'unhide_post', 'post', post._id, req.body.note);
  res.json({ post });
});

// ---------- reports ----------
async function describeTarget(r) {
  const id = r.targetId;
  if (r.targetType === 'user') {
    const u = await User.findById(id).select('name username isBanned');
    return u ? { label: `${u.name} (@${u.username})`, link: `/u/${u.username}`, state: u.isBanned ? 'banned' : 'active' } : null;
  }
  if (r.targetType === 'project') {
    const p = await Project.findById(id).select('title deletedAt');
    return p ? { label: p.title, link: `/projects/${p._id}`, state: p.deletedAt ? 'removed' : 'live' } : null;
  }
  if (r.targetType === 'post') {
    const p = await Post.findById(id).select('text isHidden');
    return p ? { label: p.text.slice(0, 80) || '(post without text)', link: `/feed/post/${p._id}`, state: p.isHidden ? 'hidden' : 'visible' } : null;
  }
  const c = await Comment.findById(id).select('text post isHidden');
  return c ? { label: c.text.slice(0, 80), link: `/feed/post/${c.post}`, state: c.isHidden ? 'hidden' : 'visible' } : null;
}

router.get('/reports', async (req, res) => {
  const p = pageParams(req.query, 20);
  const filter = { status: ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open' };
  const [rows, total] = await Promise.all([
    Report.find(filter).populate('reporter', 'name username').populate('resolvedBy', 'name').sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    Report.countDocuments(filter),
  ]);
  const items = await Promise.all(rows.map(async (r) => ({ ...r.toJSON(), target: await describeTarget(r) })));
  res.json(paged(items, total, p));
});

router.patch(
  '/reports/:id',
  validate(
    z.object({
      status: z.enum(['resolved', 'dismissed']),
      action: z.enum(['none', 'hide', 'ban', 'remove']).default('none'),
      resolution: z.string().trim().max(300).default(''),
    })
  ),
  async (req, res) => {
    if (!isObjectId(req.params.id)) throw notFound('Report');
    const report = await Report.findById(req.params.id);
    if (!report) throw notFound('Report');
    const { action, status, resolution } = req.body;
    const t = report.targetId;

    if (action === 'hide') {
      if (report.targetType === 'post') await Post.updateOne({ _id: t }, { isHidden: true });
      else if (report.targetType === 'comment') {
        const c = await Comment.findByIdAndUpdate(t, { isHidden: true });
        if (c && !c.isHidden) await Post.updateOne({ _id: c.post, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } });
      } else throw badRequest('Only posts and comments can be hidden');
    } else if (action === 'remove') {
      if (report.targetType !== 'project') throw badRequest('Only projects can be removed this way');
      await Project.updateOne({ _id: t }, { deletedAt: new Date(), removedByAdmin: true, 'sale.mode': 'none' });
    } else if (action === 'ban') {
      let userId = t;
      if (report.targetType === 'project') userId = (await Project.findById(t).select('owner'))?.owner;
      if (report.targetType === 'post') userId = (await Post.findById(t).select('author'))?.author;
      if (report.targetType === 'comment') userId = (await Comment.findById(t).select('author'))?.author;
      if (!userId || String(userId) === String(req.user._id)) throw badRequest('Cannot ban this user');
      await User.updateOne({ _id: userId }, { isBanned: true, $inc: { tokenVersion: 1 } });
      await audit(req.user._id, 'ban_user', 'user', userId, `From report ${report._id}`);
    }

    report.status = status;
    report.resolution = resolution || action;
    report.resolvedBy = req.user._id;
    await report.save();
    // close other open reports about the same thing too
    await Report.updateMany({ targetId: t, status: 'open' }, { status, resolution: report.resolution, resolvedBy: req.user._id });
    await audit(req.user._id, `report_${status}`, report.targetType, t, `${action}${resolution ? `: ${resolution}` : ''}`);
    notify(report.reporter, { type: 'moderation', title: `Your report was ${status}`, body: status === 'resolved' ? 'Thanks for helping keep Dev-Collab clean.' : '' });
    res.json({ report });
  }
);

router.get('/audit', async (req, res) => {
  const p = pageParams(req.query, 30);
  const [items, total] = await Promise.all([
    AuditLog.find().populate('admin', 'name username').sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    AuditLog.countDocuments(),
  ]);
  res.json(paged(items, total, p));
});

export default router;
