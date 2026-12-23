import { Router } from 'express';
import { z } from 'zod';
import User, { PUBLIC_USER } from '../models/User.js';
import { Conversation, Message, Notification } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { chatUpload, IMAGE_TYPES } from '../middleware/upload.js';
import { saveToGrid, streamFromGrid } from '../utils/gridfs.js';
import { badRequest, forbidden, notFound, isObjectId } from '../utils/http.js';
import { notify } from '../utils/events.js';

// Chat works over plain REST. The client polls GET .../messages?after=<lastId> every few seconds,
// so there is no socket server to keep alive (works on Render's free tier).
const router = Router();
router.use(requireAuth);

const MAX_GROUP = 25;

async function myConversation(id, user) {
  if (!isObjectId(id)) throw notFound('Conversation');
  const convo = await Conversation.findById(id);
  if (!convo) throw notFound('Conversation');
  if (!convo.members.some((m) => m.user.equals(user._id))) throw forbidden('You are not in this conversation');
  return convo;
}

async function unreadFor(convo, userId) {
  const me = convo.members.find((m) => m.user.equals(userId));
  return Message.countDocuments({
    conversation: convo._id,
    createdAt: { $gt: me?.lastReadAt || new Date(0) },
    sender: { $ne: userId },
  });
}

router.get('/conversations', async (req, res) => {
  const convos = await Conversation.find({ 'members.user': req.user._id })
    .populate('members.user', PUBLIC_USER)
    .populate('project', 'title cover')
    .sort({ updatedAt: -1 })
    .limit(100);
  const items = await Promise.all(
    convos.map(async (c) => {
      const json = c.toJSON();
      json.unread = await unreadFor(c, req.user._id);
      if (c.type === 'direct') json.other = c.members.find((m) => m.user && !m.user._id.equals(req.user._id))?.user || null;
      return json;
    })
  );
  res.json({ items });
});

router.get('/unread', async (req, res) => {
  const convos = await Conversation.find({ 'members.user': req.user._id }).select('members');
  let total = 0;
  for (const c of convos) total += await unreadFor(c, req.user._id);
  res.json({ unread: total });
});

router.post('/conversations/direct', validate(z.object({ userId: z.string() })), async (req, res) => {
  const { userId } = req.body;
  if (!isObjectId(userId)) throw notFound('User');
  if (userId === String(req.user._id)) throw badRequest("You can't message yourself");
  const other = await User.findById(userId).select('_id isBanned');
  if (!other || other.isBanned) throw notFound('User');

  const directKey = [String(req.user._id), userId].sort().join(':');
  let convo = await Conversation.findOne({ directKey });
  if (!convo) {
    convo = await Conversation.create({
      type: 'direct',
      directKey,
      createdBy: req.user._id,
      members: [{ user: req.user._id }, { user: userId }],
    });
  } else if (!convo.members.some((m) => m.user.equals(req.user._id))) {
    convo.members.push({ user: req.user._id });
    await convo.save();
  }
  res.json({ conversation: convo });
});

router.post(
  '/conversations/group',
  validate(z.object({ title: z.string().trim().min(2).max(80), memberIds: z.array(z.string()).min(1).max(MAX_GROUP - 1) })),
  async (req, res) => {
    const ids = [...new Set(req.body.memberIds.filter(isObjectId))].filter((id) => id !== String(req.user._id));
    const found = await User.find({ _id: { $in: ids }, isBanned: false }).select('_id');
    if (!found.length) throw badRequest('Add at least one valid member');
    const convo = await Conversation.create({
      type: 'group',
      title: req.body.title,
      createdBy: req.user._id,
      members: [{ user: req.user._id }, ...found.map((u) => ({ user: u._id }))],
    });
    await Message.create({ conversation: convo._id, sender: null, text: `${req.user.name} created the group "${convo.title}"` });
    for (const u of found) {
      notify(u._id, { actor: req.user._id, type: 'group_added', title: `${req.user.name} added you to "${convo.title}"`, link: `/messages/${convo._id}` });
    }
    res.status(201).json({ conversation: convo });
  }
);

router.patch(
  '/conversations/:id',
  validate(z.object({ title: z.string().trim().min(2).max(80).optional(), addMembers: z.array(z.string()).max(MAX_GROUP).optional(), removeMember: z.string().optional() })),
  async (req, res) => {
    const convo = await myConversation(req.params.id, req.user);
    if (convo.type !== 'group') throw badRequest('Only group chats can be edited here');
    if (!convo.createdBy.equals(req.user._id)) throw forbidden('Only the group creator can change the group');

    const notes = [];
    if (req.body.title && req.body.title !== convo.title) {
      convo.title = req.body.title;
      notes.push(`renamed the group to "${convo.title}"`);
    }
    if (req.body.addMembers?.length) {
      const users = await User.find({ _id: { $in: req.body.addMembers.filter(isObjectId) }, isBanned: false }).select('name');
      for (const u of users) {
        if (convo.members.length >= MAX_GROUP) break;
        if (!convo.members.some((m) => m.user.equals(u._id))) {
          convo.members.push({ user: u._id });
          notes.push(`added ${u.name}`);
        }
      }
    }
    if (req.body.removeMember && req.body.removeMember !== String(req.user._id)) {
      const u = await User.findById(req.body.removeMember).select('name');
      convo.members = convo.members.filter((m) => String(m.user) !== req.body.removeMember);
      if (u) notes.push(`removed ${u.name}`);
    }
    await convo.save();
    for (const n of notes) await Message.create({ conversation: convo._id, sender: null, text: `${req.user.name} ${n}` });
    await convo.populate('members.user', PUBLIC_USER);
    res.json({ conversation: convo });
  }
);

router.post('/conversations/:id/leave', async (req, res) => {
  const convo = await myConversation(req.params.id, req.user);
  if (convo.type === 'project') throw badRequest('Leave the project team to leave its chat');
  convo.members = convo.members.filter((m) => !m.user.equals(req.user._id));
  if (convo.type === 'group' && convo.createdBy.equals(req.user._id) && convo.members.length) {
    convo.createdBy = convo.members[0].user; // hand the group to someone else
  }
  await convo.save();
  if (convo.type === 'group') await Message.create({ conversation: convo._id, sender: null, text: `${req.user.name} left the group` });
  res.json({ ok: true });
});

router.get('/conversations/:id', async (req, res) => {
  const convo = await myConversation(req.params.id, req.user);
  await convo.populate([{ path: 'members.user', select: `${PUBLIC_USER} lastSeenAt` }, { path: 'project', select: 'title cover' }]);
  res.json({ conversation: convo });
});

// ?after=<id> for polling new messages, ?before=<id> for loading older ones
router.get('/conversations/:id/messages', async (req, res) => {
  const convo = await myConversation(req.params.id, req.user);
  const filter = { conversation: convo._id };
  const { after, before } = req.query;
  let sort = { _id: -1 };
  if (after && isObjectId(after)) {
    filter._id = { $gt: after };
    sort = { _id: 1 };
  } else if (before && isObjectId(before)) {
    filter._id = { $lt: before };
  }
  let items = await Message.find(filter).populate('sender', 'name username avatar').sort(sort).limit(50);
  if (sort._id === -1) items = items.reverse();

  // mark as read + update "last seen"
  await Conversation.updateOne({ _id: convo._id, 'members.user': req.user._id }, { $set: { 'members.$.lastReadAt': new Date() } });
  await User.updateOne({ _id: req.user._id }, { lastSeenAt: new Date() });

  // the other members' read marks, for "seen" ticks
  const readMarks = convo.members.filter((m) => !m.user.equals(req.user._id)).map((m) => ({ user: m.user, lastReadAt: m.lastReadAt }));
  res.json({ items, readMarks, hasMore: !after && items.length === 50 });
});

// shared files are only for people in the chat. Pictures open in the page, ?download=1 saves them
router.get('/conversations/:id/files/:fileId', async (req, res) => {
  const convo = await myConversation(req.params.id, req.user);
  if (!isObjectId(req.params.fileId)) throw notFound('File');
  const message = await Message.findOne({ conversation: convo._id, 'files.fileId': req.params.fileId }).select('files');
  const file = message?.files.find((f) => String(f.fileId) === req.params.fileId);
  if (!file) throw notFound('File');
  const download = !!req.query.download || !IMAGE_TYPES.includes(file.type);
  await streamFromGrid('files', file.fileId, res, { download, isPrivate: true });
});

// plain JSON for text, multipart when there are files
router.post('/conversations/:id/messages', chatUpload, async (req, res) => {
  const convo = await myConversation(req.params.id, req.user);
  const text = String(req.body?.text ?? '').trim();
  if (!text && !req.files?.length) throw badRequest('Write a message or attach a file');
  if (text.length > 4000) throw badRequest('Messages can be up to 4000 characters');

  const files = [];
  for (const f of req.files || []) files.push(await saveToGrid('files', f, { conversation: String(convo._id) }));
  const message = await Message.create({ conversation: convo._id, sender: req.user._id, text, files });
  const preview = text || (files.length > 1 ? `Sent ${files.length} files` : `Sent ${files[0].name}`);
  convo.lastMessage = { text: preview.slice(0, 120), sender: req.user._id, at: message.createdAt };
  const me = convo.members.find((m) => m.user.equals(req.user._id));
  if (me) me.lastReadAt = new Date();
  await convo.save();

  // one "new message" notification per chat until it is read, not one per message
  const link = `/messages/${convo._id}`;
  for (const m of convo.members) {
    if (m.user.equals(req.user._id)) continue;
    const already = await Notification.exists({ user: m.user, link, read: false });
    if (!already) {
      notify(m.user, {
        actor: req.user._id,
        type: 'message',
        title: convo.type === 'direct' ? `New message from ${req.user.name}` : `New message in ${convo.title}`,
        body: preview.slice(0, 100),
        link,
      });
    }
  }

  await message.populate('sender', 'name username avatar');
  res.status(201).json({ message });
});

export default router;
