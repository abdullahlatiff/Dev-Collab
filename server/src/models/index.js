// smaller models live together here, the big ones (User, Project) have their own files
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const opts = { timestamps: true };

// ---------- network ----------
const followSchema = new mongoose.Schema(
  {
    follower: { type: ObjectId, ref: 'User', required: true },
    following: { type: ObjectId, ref: 'User', required: true },
  },
  opts
);
followSchema.index({ follower: 1, following: 1 }, { unique: true });
followSchema.index({ following: 1 });
export const Follow = mongoose.model('Follow', followSchema);

// ---------- collaboration ----------
const collabRequestSchema = new mongoose.Schema(
  {
    project: { type: ObjectId, ref: 'Project', required: true },
    // "request": a user asks to join. "invite": the owner asks a user to join.
    type: { type: String, enum: ['request', 'invite'], default: 'request' },
    from: { type: ObjectId, ref: 'User', required: true },
    to: { type: ObjectId, ref: 'User', required: true },
    role: { type: String, maxlength: 60, default: '' },
    message: { type: String, maxlength: 600, default: '' },
    status: { type: String, enum: ['pending', 'accepted', 'rejected', 'cancelled'], default: 'pending' },
    respondedAt: Date,
  },
  opts
);
collabRequestSchema.index({ to: 1, status: 1 });
collabRequestSchema.index({ from: 1, status: 1 });
collabRequestSchema.index({ project: 1, status: 1 });
export const CollabRequest = mongoose.model('CollabRequest', collabRequestSchema);

// ---------- marketplace ----------
const orderSchema = new mongoose.Schema(
  {
    buyer: { type: ObjectId, ref: 'User', required: true },
    seller: { type: ObjectId, ref: 'User', required: true },
    project: { type: ObjectId, ref: 'Project', required: true },
    projectTitle: String, // snapshot, the project may change later
    mode: { type: String, enum: ['copy', 'transfer'], required: true },
    amount: { type: Number, required: true },
    paymentRef: String,
    cardLast4: String, // fake card from the simulated checkout
    status: { type: String, enum: ['paid', 'refunded'], default: 'paid' },
    refundedAt: Date,
    refundReason: String,
  },
  opts
);
orderSchema.index({ buyer: 1, createdAt: -1 });
orderSchema.index({ seller: 1, createdAt: -1 });
orderSchema.index({ project: 1, buyer: 1, status: 1 });
export const Order = mongoose.model('Order', orderSchema);

const ownershipSchema = new mongoose.Schema(
  {
    project: { type: ObjectId, ref: 'Project', required: true, index: true },
    from: { type: ObjectId, ref: 'User' },
    to: { type: ObjectId, ref: 'User' },
    order: { type: ObjectId, ref: 'Order' },
    reason: { type: String, enum: ['created', 'sale', 'refund', 'admin'], default: 'sale' },
  },
  opts
);
export const OwnershipHistory = mongoose.model('OwnershipHistory', ownershipSchema);

// ---------- feed ----------
// an uploaded document or chat picture, the bytes live in the "files" bucket
const attachmentSchema = new mongoose.Schema({ fileId: ObjectId, name: String, size: Number, type: String }, { _id: false });

const postSchema = new mongoose.Schema(
  {
    author: { type: ObjectId, ref: 'User', required: true, index: true },
    text: { type: String, maxlength: 2000, default: '' },
    images: { type: [ObjectId], default: [] },
    files: { type: [attachmentSchema], default: [] },
    project: { type: ObjectId, ref: 'Project', default: null }, // "share a project" card
    tags: { type: [String], default: [] },
    likesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    isHidden: { type: Boolean, default: false }, // hidden by an admin
  },
  opts
);
postSchema.index({ createdAt: -1 });
postSchema.index({ tags: 1, createdAt: -1 });
export const Post = mongoose.model('Post', postSchema);

const commentSchema = new mongoose.Schema(
  {
    post: { type: ObjectId, ref: 'Post', required: true, index: true },
    author: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 1000 },
    isHidden: { type: Boolean, default: false },
  },
  opts
);
export const Comment = mongoose.model('Comment', commentSchema);

const likeSchema = new mongoose.Schema(
  {
    post: { type: ObjectId, ref: 'Post', required: true },
    user: { type: ObjectId, ref: 'User', required: true },
  },
  opts
);
likeSchema.index({ post: 1, user: 1 }, { unique: true });
export const Like = mongoose.model('Like', likeSchema);

const bookmarkSchema = new mongoose.Schema(
  {
    post: { type: ObjectId, ref: 'Post', required: true },
    user: { type: ObjectId, ref: 'User', required: true },
  },
  opts
);
bookmarkSchema.index({ user: 1, post: 1 }, { unique: true });
export const Bookmark = mongoose.model('Bookmark', bookmarkSchema);

// ---------- messaging ----------
const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['direct', 'group', 'project'], required: true },
    title: { type: String, maxlength: 80, default: '' },
    project: { type: ObjectId, ref: 'Project', default: null },
    members: [
      {
        _id: false,
        user: { type: ObjectId, ref: 'User', required: true },
        lastReadAt: { type: Date, default: Date.now },
      },
    ],
    directKey: { type: String, default: undefined }, // "idA:idB" sorted, keeps one DM per pair
    createdBy: { type: ObjectId, ref: 'User' },
    lastMessage: { text: String, sender: ObjectId, at: Date },
  },
  opts
);
conversationSchema.index({ 'members.user': 1, updatedAt: -1 });
conversationSchema.index({ directKey: 1 }, { unique: true, sparse: true });
conversationSchema.index({ project: 1 }, { sparse: true });
export const Conversation = mongoose.model('Conversation', conversationSchema);

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: ObjectId, ref: 'Conversation', required: true },
    sender: { type: ObjectId, ref: 'User', default: null }, // null = system message
    text: { type: String, default: '', maxlength: 4000 }, // can be empty when there are files
    files: { type: [attachmentSchema], default: [] },
  },
  opts
);
messageSchema.index({ conversation: 1, _id: 1 });
export const Message = mongoose.model('Message', messageSchema);

const notificationSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    actor: { type: ObjectId, ref: 'User', default: null },
    type: { type: String, required: true }, // collab_request, message, sale, purchase, follow, like ...
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' },
    read: { type: Boolean, default: false },
  },
  opts
);
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
export const Notification = mongoose.model('Notification', notificationSchema);

// ---------- workspace ----------
export const TASK_STATUSES = ['todo', 'in-progress', 'review', 'done'];
const taskSchema = new mongoose.Schema(
  {
    project: { type: ObjectId, ref: 'Project', required: true },
    title: { type: String, required: true, maxlength: 140 },
    description: { type: String, maxlength: 3000, default: '' },
    status: { type: String, enum: TASK_STATUSES, default: 'todo' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    label: { type: String, maxlength: 30, default: '' },
    assignee: { type: ObjectId, ref: 'User', default: null },
    dueDate: { type: Date, default: null },
    order: { type: Number, default: 0 },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  opts
);
taskSchema.index({ project: 1, status: 1, order: 1 });
export const Task = mongoose.model('Task', taskSchema);

const meetingSchema = new mongoose.Schema(
  {
    project: { type: ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, maxlength: 100 },
    agenda: { type: String, maxlength: 1000, default: '' },
    startsAt: { type: Date, required: true },
    durationMins: { type: Number, min: 5, max: 480, default: 30 },
    meetUrl: { type: String, required: true },
    createdBy: { type: ObjectId, ref: 'User' },
  },
  opts
);
export const Meeting = mongoose.model('Meeting', meetingSchema);

const activitySchema = new mongoose.Schema(
  {
    project: { type: ObjectId, ref: 'Project', required: true },
    actor: { type: ObjectId, ref: 'User' },
    text: { type: String, required: true }, // "moved 'Login page' to Review"
  },
  opts
);
activitySchema.index({ project: 1, createdAt: -1 });
export const Activity = mongoose.model('Activity', activitySchema);

// ---------- moderation ----------
const reportSchema = new mongoose.Schema(
  {
    reporter: { type: ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: ['user', 'project', 'post', 'comment'], required: true },
    targetId: { type: ObjectId, required: true },
    reason: {
      type: String,
      enum: ['spam', 'abuse', 'scam', 'copyright', 'inappropriate', 'other'],
      required: true,
    },
    details: { type: String, maxlength: 1000, default: '' },
    status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' },
    resolvedBy: { type: ObjectId, ref: 'User' },
    resolution: String,
  },
  opts
);
reportSchema.index({ status: 1, createdAt: -1 });
export const Report = mongoose.model('Report', reportSchema);

const auditSchema = new mongoose.Schema(
  {
    admin: { type: ObjectId, ref: 'User', required: true },
    action: { type: String, required: true }, // ban_user, delete_project, refund_order ...
    targetType: String,
    targetId: ObjectId,
    details: { type: String, default: '' },
  },
  opts
);
auditSchema.index({ createdAt: -1 });
export const AuditLog = mongoose.model('AuditLog', auditSchema);
