import { Router } from 'express';
import { z } from 'zod';
import User, { PUBLIC_USER } from '../models/User.js';
import Project from '../models/Project.js';
import { Follow, Post } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { imageUpload } from '../middleware/upload.js';
import { saveToGrid, removeFromGrid } from '../utils/gridfs.js';
import { notFound, badRequest, escapeRegex, pageParams, paged, isObjectId } from '../utils/http.js';
import { notify } from '../utils/events.js';

const router = Router();

const url = z.union([z.literal(''), z.string().trim().url('Links must be full URLs (https://...)').max(200)]);

const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    kind: z.enum(['developer', 'designer', 'creator']),
    headline: z.string().trim().max(100),
    bio: z.string().trim().max(1000),
    location: z.string().trim().max(60),
    availability: z.enum(['open', 'busy']),
    skills: z.array(z.string().trim().min(1).max(30)).max(25),
    experience: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(80),
          company: z.string().trim().max(80).default(''),
          from: z.string().trim().max(7).default(''),
          to: z.string().trim().max(7).default(''),
          current: z.boolean().default(false),
          description: z.string().trim().max(500).default(''),
        })
      )
      .max(15),
    links: z.object({ github: url, linkedin: url, website: url, twitter: url }).partial(),
  })
  .partial();

// people directory, also used by "new chat" and "invite" pickers
router.get('/', optionalAuth, async (req, res) => {
  const { q = '', kind, skill, available } = req.query;
  const filter = { isBanned: false };
  if (q) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { headline: rx }, { skills: rx }];
  }
  if (['developer', 'designer', 'creator'].includes(kind)) filter.kind = kind;
  if (skill) filter.skills = new RegExp(`^${escapeRegex(skill)}$`, 'i');
  if (available === 'true') filter.availability = 'open';
  if (req.user) filter._id = { $ne: req.user._id };

  const p = pageParams(req.query, 12);
  const [items, total] = await Promise.all([
    User.find(filter).select(`${PUBLIC_USER} followersCount location`).sort({ followersCount: -1, createdAt: -1 }).skip(p.skip).limit(p.limit),
    User.countDocuments(filter),
  ]);
  res.json(paged(items, total, p));
});

// "who to follow": people sharing your skills that you don't follow yet
router.get('/suggested', requireAuth, async (req, res) => {
  const following = await Follow.find({ follower: req.user._id }).distinct('following');
  const exclude = [...following, req.user._id];
  const base = { _id: { $nin: exclude }, isBanned: false };
  let people = [];
  if (req.user.skills.length) {
    people = await User.find({ ...base, skills: { $in: req.user.skills } }).select(PUBLIC_USER).limit(5);
  }
  if (people.length < 5) {
    const more = await User.find({ ...base, _id: { $nin: [...exclude, ...people.map((p) => p._id)] } })
      .select(PUBLIC_USER)
      .sort({ followersCount: -1 })
      .limit(5 - people.length);
    people = people.concat(more);
  }
  res.json(people);
});

router.patch('/me', requireAuth, validate(profileSchema), async (req, res) => {
  const data = { ...req.body };
  if (data.skills) data.skills = [...new Set(data.skills.map((s) => s.trim()))];
  if (data.links) data.links = { ...req.user.toObject().links, ...data.links };
  Object.assign(req.user, data);
  await req.user.save();
  res.json({ user: { ...req.user.toJSON(), completeness: req.user.completeness() } });
});

router.post('/me/avatar', requireAuth, imageUpload.single('avatar'), async (req, res) => {
  if (!req.file) throw badRequest('Choose an image');
  const saved = await saveToGrid('images', req.file, { owner: String(req.user._id), use: 'avatar' });
  await removeFromGrid('images', req.user.avatar);
  req.user.avatar = saved.fileId;
  await req.user.save();
  res.json({ user: { ...req.user.toJSON(), completeness: req.user.completeness() } });
});

router.delete('/me/avatar', requireAuth, async (req, res) => {
  await removeFromGrid('images', req.user.avatar);
  req.user.avatar = null;
  await req.user.save();
  res.json({ user: { ...req.user.toJSON(), completeness: req.user.completeness() } });
});

router.post('/me/cover', requireAuth, imageUpload.single('cover'), async (req, res) => {
  if (!req.file) throw badRequest('Choose an image');
  const saved = await saveToGrid('images', req.file, { owner: String(req.user._id), use: 'profile-cover' });
  await removeFromGrid('images', req.user.cover);
  req.user.cover = saved.fileId;
  await req.user.save();
  res.json({ user: { ...req.user.toJSON(), completeness: req.user.completeness() } });
});

router.delete('/me/cover', requireAuth, async (req, res) => {
  await removeFromGrid('images', req.user.cover);
  req.user.cover = null;
  await req.user.save();
  res.json({ user: { ...req.user.toJSON(), completeness: req.user.completeness() } });
});

router.get('/:username', optionalAuth, async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase(), isBanned: false });
  if (!user) throw notFound('User');

  const isMe = req.user && String(req.user._id) === String(user._id);
  const [projects, isFollowing, postsCount] = await Promise.all([
    Project.find({
      deletedAt: null,
      isDraft: false,
      $or: [{ owner: user._id }, { 'members.user': user._id }],
    })
      .select('title summary status category techStack cover sale openToCollab owner updatedAt progress')
      .sort({ updatedAt: -1 })
      .limit(24),
    req.user && !isMe ? Follow.exists({ follower: req.user._id, following: user._id }) : null,
    Post.countDocuments({ author: user._id, isHidden: false }),
  ]);

  const json = user.toJSON();
  delete json.email; // private
  res.json({
    user: json,
    projects,
    postsCount,
    isMe,
    isFollowing: !!isFollowing,
    ...(isMe ? { completeness: user.completeness() } : {}),
  });
});

router.post('/:id/follow', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!isObjectId(id)) throw notFound('User');
  if (String(id) === String(req.user._id)) throw badRequest("You can't follow yourself");
  const target = await User.findById(id);
  if (!target || target.isBanned) throw notFound('User');

  const exists = await Follow.exists({ follower: req.user._id, following: id });
  if (!exists) {
    await Follow.create({ follower: req.user._id, following: id });
    await User.updateOne({ _id: id }, { $inc: { followersCount: 1 } });
    await User.updateOne({ _id: req.user._id }, { $inc: { followingCount: 1 } });
    notify(id, {
      actor: req.user._id,
      type: 'follow',
      title: `${req.user.name} started following you`,
      link: `/u/${req.user.username}`,
    });
  }
  res.json({ following: true });
});

router.delete('/:id/follow', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!isObjectId(id)) throw notFound('User');
  const removed = await Follow.findOneAndDelete({ follower: req.user._id, following: id });
  if (removed) {
    await User.updateOne({ _id: id }, { $inc: { followersCount: -1 } });
    await User.updateOne({ _id: req.user._id }, { $inc: { followingCount: -1 } });
  }
  res.json({ following: false });
});

async function followList(req, res, which) {
  if (!isObjectId(req.params.id)) throw notFound('User');
  const p = pageParams(req.query, 20);
  const filter = which === 'followers' ? { following: req.params.id } : { follower: req.params.id };
  const field = which === 'followers' ? 'follower' : 'following';
  const [rows, total] = await Promise.all([
    Follow.find(filter).populate(field, PUBLIC_USER).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit),
    Follow.countDocuments(filter),
  ]);
  res.json(paged(rows.map((r) => r[field]).filter(Boolean), total, p));
}

router.get('/:id/followers', (req, res) => followList(req, res, 'followers'));
router.get('/:id/following', (req, res) => followList(req, res, 'following'));

export default router;
