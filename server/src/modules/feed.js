import { Router } from 'express';
import { z } from 'zod';
import User, { PUBLIC_USER } from '../models/User.js';
import Project from '../models/Project.js';
import { Post, Comment, Like, Bookmark, Follow } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { postUpload } from '../middleware/upload.js';
import { saveToGrid, removeFromGrid, streamFromGrid } from '../utils/gridfs.js';
import { badRequest, forbidden, notFound, isObjectId } from '../utils/http.js';
import { notify } from '../utils/events.js';
import { remember } from '../utils/cache.js';

const router = Router();
const PAGE = 10;

const postPopulate = [
  { path: 'author', select: PUBLIC_USER },
  { path: 'project', select: 'title summary status cover techStack sale deletedAt isDraft' },
];

const hashtags = (text = '') => [...new Set((text.match(/#[a-z0-9_]{2,30}/gi) || []).map((t) => t.slice(1).toLowerCase()))].slice(0, 8);

// adds likedByMe / bookmarkedByMe and hides deleted shared projects
async function decorate(posts, user) {
  const ids = posts.map((p) => p._id);
  const [liked, saved] = user
    ? await Promise.all([
        Like.find({ user: user._id, post: { $in: ids } }).distinct('post'),
        Bookmark.find({ user: user._id, post: { $in: ids } }).distinct('post'),
      ])
    : [[], []];
  const likedSet = new Set(liked.map(String));
  const savedSet = new Set(saved.map(String));
  return posts.map((p) => {
    const json = p.toJSON();
    if (json.project && (json.project.deletedAt || json.project.isDraft)) json.project = null;
    return { ...json, likedByMe: likedSet.has(String(p._id)), bookmarkedByMe: savedSet.has(String(p._id)) };
  });
}

// cursor = id of the last post you saw; ObjectIds sort by creation time
router.get('/', optionalAuth, async (req, res) => {
  const { tab = 'for-you', tag, cursor, author } = req.query;
  const filter = { isHidden: false };
  if (cursor && isObjectId(cursor)) filter._id = { $lt: cursor };
  if (tag) filter.tags = String(tag).toLowerCase();

  if (author) {
    const u = await User.findOne({ username: String(author).toLowerCase() }).select('_id');
    if (!u) return res.json({ items: [], nextCursor: null });
    filter.author = u._id;
  } else if (tab === 'following') {
    if (!req.user) return res.json({ items: [], nextCursor: null });
    const ids = await Follow.find({ follower: req.user._id }).distinct('following');
    filter.author = { $in: [...ids, req.user._id] };
  } else if (tab === 'saved') {
    if (!req.user) return res.json({ items: [], nextCursor: null });
    filter._id = { ...filter._id, $in: await Bookmark.find({ user: req.user._id }).distinct('post') };
  }

  const load = () => Post.find(filter).populate(postPopulate).sort({ _id: -1 }).limit(PAGE + 1);
  // the public feed is the same for everyone, likes and bookmarks are added per person below
  const personal = !author && (tab === 'following' || tab === 'saved');
  const posts = await (personal ? load() : remember(`feed:${JSON.stringify(filter)}`, 15 * 1000, load));
  const hasMore = posts.length > PAGE;
  const page = posts.slice(0, PAGE);
  res.json({ items: await decorate(page, req.user), nextCursor: hasMore ? page[page.length - 1]._id : null });
});

router.get('/trending-tags', async (req, res) => {
  const since = new Date(Date.now() - 14 * 864e5);
  const rows = await remember('trending-tags', 30 * 1000, () =>
    Post.aggregate([
      { $match: { isHidden: false, createdAt: { $gte: since } } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', posts: { $sum: 1 }, likes: { $sum: '$likesCount' } } },
      { $sort: { posts: -1, likes: -1 } },
      { $limit: 8 },
    ])
  );
  res.json(rows.map((r) => ({ tag: r._id, posts: r.posts })));
});

router.get('/posts/:id', optionalAuth, async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Post');
  const post = await Post.findOne({ _id: req.params.id, isHidden: false }).populate(postPopulate);
  if (!post) throw notFound('Post');
  const [json] = await decorate([post], req.user);
  res.json({ post: json });
});

// documents attached to a post, as public as the post itself
router.get('/posts/:id/files/:fileId', async (req, res) => {
  const post = await livePost(req.params.id);
  if (!post.files.some((f) => String(f.fileId) === req.params.fileId)) throw notFound('File');
  await streamFromGrid('files', req.params.fileId, res, { download: true });
});

router.post('/posts', requireAuth, postUpload, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const projectId = req.body?.projectId || null;
  const pictures = req.files?.images || [];
  const documents = req.files?.files || [];
  if (!text && !pictures.length && !documents.length && !projectId) throw badRequest('Write something, attach a file or share a project');
  if (pictures.some((f) => f.size > 5 * 1024 * 1024)) throw badRequest('Images must be under 5 MB');
  if (text.length > 2000) throw badRequest('Posts can be up to 2000 characters');

  let project = null;
  if (projectId) {
    if (!isObjectId(projectId)) throw notFound('Project');
    project = await Project.findOne({ _id: projectId, isDraft: false, deletedAt: null }).select('_id');
    if (!project) throw notFound('Project');
  }
  const images = [];
  for (const f of pictures) images.push((await saveToGrid('images', f, { owner: String(req.user._id), use: 'post' })).fileId);

  const files = [];
  for (const f of documents) files.push(await saveToGrid('files', f, { owner: String(req.user._id), use: 'post' }));

  const post = await Post.create({ author: req.user._id, text, images, files, project: project?._id || null, tags: hashtags(text) });
  await post.populate(postPopulate);
  const [json] = await decorate([post], req.user);
  res.status(201).json({ post: json });
});

router.patch('/posts/:id', requireAuth, validate(z.object({ text: z.string().trim().max(2000) })), async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Post');
  const post = await Post.findById(req.params.id);
  if (!post || post.isHidden) throw notFound('Post');
  if (!post.author.equals(req.user._id)) throw forbidden('You can only edit your own posts');
  post.text = req.body.text;
  post.tags = hashtags(req.body.text);
  await post.save();
  await post.populate(postPopulate);
  const [json] = await decorate([post], req.user);
  res.json({ post: json });
});

router.delete('/posts/:id', requireAuth, async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Post');
  const post = await Post.findById(req.params.id);
  if (!post) throw notFound('Post');
  if (!post.author.equals(req.user._id) && req.user.role !== 'admin') throw forbidden();
  for (const img of post.images) await removeFromGrid('images', img);
  for (const f of post.files) await removeFromGrid('files', f.fileId);
  await Promise.all([
    Comment.deleteMany({ post: post._id }),
    Like.deleteMany({ post: post._id }),
    Bookmark.deleteMany({ post: post._id }),
    Post.deleteOne({ _id: post._id }),
  ]);
  res.json({ ok: true });
});

async function livePost(id) {
  if (!isObjectId(id)) throw notFound('Post');
  const post = await Post.findOne({ _id: id, isHidden: false });
  if (!post) throw notFound('Post');
  return post;
}

router.post('/posts/:id/like', requireAuth, async (req, res) => {
  const post = await livePost(req.params.id);
  const created = await Like.updateOne({ post: post._id, user: req.user._id }, { $setOnInsert: { post: post._id, user: req.user._id } }, { upsert: true });
  if (created.upsertedCount) {
    await Post.updateOne({ _id: post._id }, { $inc: { likesCount: 1 } });
    notify(post.author, { actor: req.user._id, type: 'like', title: `${req.user.name} liked your post`, link: `/feed/post/${post._id}` });
  }
  const fresh = await Post.findById(post._id).select('likesCount');
  res.json({ liked: true, likesCount: fresh.likesCount });
});

router.delete('/posts/:id/like', requireAuth, async (req, res) => {
  const post = await livePost(req.params.id);
  const removed = await Like.deleteOne({ post: post._id, user: req.user._id });
  if (removed.deletedCount) await Post.updateOne({ _id: post._id, likesCount: { $gt: 0 } }, { $inc: { likesCount: -1 } });
  const fresh = await Post.findById(post._id).select('likesCount');
  res.json({ liked: false, likesCount: fresh.likesCount });
});

router.post('/posts/:id/bookmark', requireAuth, async (req, res) => {
  const post = await livePost(req.params.id);
  await Bookmark.updateOne({ post: post._id, user: req.user._id }, { $setOnInsert: { post: post._id, user: req.user._id } }, { upsert: true });
  res.json({ bookmarked: true });
});

router.delete('/posts/:id/bookmark', requireAuth, async (req, res) => {
  await Bookmark.deleteOne({ post: req.params.id, user: req.user._id });
  res.json({ bookmarked: false });
});

router.get('/posts/:id/comments', async (req, res) => {
  const post = await livePost(req.params.id);
  const items = await Comment.find({ post: post._id, isHidden: false }).populate('author', PUBLIC_USER).sort({ createdAt: 1 }).limit(200);
  res.json({ items });
});

router.post('/posts/:id/comments', requireAuth, validate(z.object({ text: z.string().trim().min(1, 'Write a comment').max(1000) })), async (req, res) => {
  const post = await livePost(req.params.id);
  const comment = await Comment.create({ post: post._id, author: req.user._id, text: req.body.text });
  await Post.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } });
  notify(post.author, {
    actor: req.user._id,
    type: 'comment',
    title: `${req.user.name} commented on your post`,
    body: req.body.text.slice(0, 120),
    link: `/feed/post/${post._id}`,
  });
  await comment.populate('author', PUBLIC_USER);
  res.status(201).json({ comment });
});

router.delete('/comments/:id', requireAuth, async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Comment');
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw notFound('Comment');
  const post = await Post.findById(comment.post).select('author');
  const allowed = comment.author.equals(req.user._id) || post?.author.equals(req.user._id) || req.user.role === 'admin';
  if (!allowed) throw forbidden();
  await Comment.deleteOne({ _id: comment._id });
  await Post.updateOne({ _id: comment.post, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } });
  res.json({ ok: true });
});

export default router;
