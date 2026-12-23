import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import User from '../models/User.js';
import Project from '../models/Project.js';
import {
  Follow, Post, Comment, Like, Bookmark, Notification, Conversation, CollabRequest, OwnershipHistory,
} from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { badRequest, unauthorized, conflict } from '../utils/http.js';
import { removeFromGrid } from '../utils/gridfs.js';

const router = Router();

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long') // bcrypt only uses the first 72 bytes
  .regex(/[A-Za-z]/, 'Password needs at least one letter')
  .regex(/\d/, 'Password needs at least one number');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, 'Username: 3-20 letters, numbers or _'),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password,
  kind: z.enum(['developer', 'designer', 'creator']).default('developer'),
});

const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(3, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().default(false),
});

// 5 failed attempts per 15 minutes per IP. Successful logins don't count.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many failed logins. Try again in 15 minutes.' },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many accounts created from this network, try later.' },
});

function sendMe(res, user) {
  res.json({ user: { ...user.toJSON(), completeness: user.completeness() } });
}

router.post('/register', registerLimiter, validate(registerSchema), async (req, res) => {
  const { name, username, email, password: pw, kind } = req.body;
  if (await User.exists({ email })) throw conflict('An account with this email already exists');
  if (await User.exists({ username })) throw conflict('That username is taken');

  const user = await User.create({ name, username, email, kind, passwordHash: await bcrypt.hash(pw, 12) });
  setAuthCookie(res, signToken(user._id, user.tokenVersion), true);
  res.status(201);
  sendMe(res, user);
});

router.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  const { login, password: pw, remember } = req.body;
  const user = await User.findOne(login.includes('@') ? { email: login } : { username: login }).select('+passwordHash');
  // same message for wrong email and wrong password, so emails can't be probed
  if (!user || !(await bcrypt.compare(pw, user.passwordHash))) throw unauthorized('Wrong email/username or password');
  if (user.isBanned) throw unauthorized('This account has been suspended');

  user.lastSeenAt = new Date();
  await user.save();
  setAuthCookie(res, signToken(user._id, user.tokenVersion), remember);
  sendMe(res, user);
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => sendMe(res, req.user));

router.patch(
  '/password',
  requireAuth,
  validate(z.object({ currentPassword: z.string().min(1), newPassword: password })),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash)))
      throw badRequest('Current password is wrong');
    if (req.body.currentPassword === req.body.newPassword) throw badRequest('New password must be different');

    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    user.tokenVersion += 1; // logs out every other device
    await user.save();
    setAuthCookie(res, signToken(user._id, user.tokenVersion), true);
    res.json({ ok: true, message: 'Password changed. Other devices were logged out.' });
  }
);

router.delete(
  '/account',
  requireAuth,
  validate(z.object({ password: z.string().min(1), confirm: z.literal('DELETE', { message: 'Type DELETE to confirm' }) })),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(req.body.password, user.passwordHash))) throw badRequest('Password is wrong');
    if (user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) === 1)
      throw badRequest('You are the only admin. Make someone else admin first.');

    const uid = user._id;
    // owned projects go to trash (buyers' order records stay), memberships are removed
    await Project.updateMany({ owner: uid, deletedAt: null }, { deletedAt: new Date(), 'sale.mode': 'none' });
    await Project.updateMany({ 'members.user': uid }, { $pull: { members: { user: uid } } });
    await CollabRequest.updateMany({ $or: [{ from: uid }, { to: uid }], status: 'pending' }, { status: 'cancelled' });

    // social stuff
    const follows = await Follow.find({ $or: [{ follower: uid }, { following: uid }] });
    for (const f of follows) {
      if (String(f.follower) === String(uid)) await User.updateOne({ _id: f.following }, { $inc: { followersCount: -1 } });
      else await User.updateOne({ _id: f.follower }, { $inc: { followingCount: -1 } });
    }
    await Follow.deleteMany({ $or: [{ follower: uid }, { following: uid }] });

    const posts = await Post.find({ author: uid }, '_id images files');
    for (const p of posts) {
      for (const img of p.images) await removeFromGrid('images', img);
      for (const f of p.files) await removeFromGrid('files', f.fileId);
    }
    const postIds = posts.map((p) => p._id);
    await Promise.all([
      Comment.deleteMany({ $or: [{ author: uid }, { post: { $in: postIds } }] }),
      Like.deleteMany({ $or: [{ user: uid }, { post: { $in: postIds } }] }),
      Bookmark.deleteMany({ $or: [{ user: uid }, { post: { $in: postIds } }] }),
      Post.deleteMany({ author: uid }),
      Notification.deleteMany({ $or: [{ user: uid }, { actor: uid }] }),
      Conversation.updateMany({ 'members.user': uid }, { $pull: { members: { user: uid } } }),
      OwnershipHistory.updateMany({ to: uid }, { $unset: { to: 1 } }),
    ]);
    await removeFromGrid('images', user.avatar);
    await removeFromGrid('images', user.cover);
    await User.deleteOne({ _id: uid });

    clearAuthCookie(res);
    res.json({ ok: true });
  }
);

export default router;
