import { Router } from 'express';
import { z } from 'zod';
import { Notification, CollabRequest, Conversation, Message, Report } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { notFound, pageParams, paged, isObjectId } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const p = pageParams(req.query, 20);
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.read = false;
  const [items, total] = await Promise.all([
    Notification.find(filter).populate('actor', 'name username avatar').sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    Notification.countDocuments(filter),
  ]);
  res.json(paged(items, total, p));
});

// one cheap call the navbar polls every ~15s for all the little red badges
router.get('/badges', async (req, res) => {
  const me = req.user._id;
  const countUnreadChats = async () => {
    const convos = await Conversation.find({ 'members.user': me }).select('members');
    const unread = await Promise.all(
      convos.map((c) => {
        const mine = c.members.find((m) => m.user.equals(me));
        return Message.exists({ conversation: c._id, sender: { $ne: me }, createdAt: { $gt: mine?.lastReadAt || new Date(0) } });
      })
    );
    return unread.filter(Boolean).length;
  };
  const [messages, notifications, requests, reports] = await Promise.all([
    countUnreadChats(),
    Notification.countDocuments({ user: me, read: false }),
    CollabRequest.countDocuments({ to: me, status: 'pending' }),
    req.user.role === 'admin' ? Report.countDocuments({ status: 'open' }) : 0,
  ]);
  res.json({ notifications, requests, messages, reports });
});

router.patch('/:id/read', async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Notification');
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  res.json({ ok: true });
});

router.post('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Notification');
  await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ ok: true });
});

// anyone can report a user / project / post / comment; admins see it in the dashboard
export const reportsRouter = Router();
reportsRouter.post(
  '/',
  requireAuth,
  validate(
    z.object({
      targetType: z.enum(['user', 'project', 'post', 'comment']),
      targetId: z.string().refine(isObjectId, 'Invalid target'),
      reason: z.enum(['spam', 'abuse', 'scam', 'copyright', 'inappropriate', 'other']),
      details: z.string().trim().max(1000).default(''),
    })
  ),
  async (req, res) => {
    const dupe = await Report.exists({ reporter: req.user._id, targetId: req.body.targetId, status: 'open' });
    if (!dupe) await Report.create({ ...req.body, reporter: req.user._id });
    res.status(201).json({ ok: true, message: 'Thanks, an admin will review this.' });
  }
);

export default router;
