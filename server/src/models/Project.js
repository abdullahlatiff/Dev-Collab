import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

export const STATUSES = ['idea', 'in-progress', 'abandoned', 'completed'];
export const CATEGORIES = [
  'Web App',
  'Mobile App',
  'AI / ML',
  'Game',
  'Dev Tool',
  'Design / UI Kit',
  'Data / Analytics',
  'IoT / Hardware',
  'Other',
];

const fileSchema = new mongoose.Schema(
  { fileId: ObjectId, name: String, size: Number, type: String },
  { _id: false }
);

const memberSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['owner', 'collaborator'], default: 'collaborator' },
    title: { type: String, default: '' }, // "Frontend dev", "Designer"...
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, maxlength: 100, default: 'Untitled project' },
    summary: { type: String, trim: true, maxlength: 200, default: '' },
    description: { type: String, maxlength: 20000, default: '' }, // markdown
    category: { type: String, enum: CATEGORIES, default: 'Other' },
    status: { type: String, enum: STATUSES, default: 'idea' },
    techStack: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    rolesNeeded: { type: [String], default: [] },
    repoUrl: { type: String, default: '' },
    demoUrl: { type: String, default: '' },
    progress: { type: Number, min: 0, max: 100, default: 0 },

    cover: { type: ObjectId, default: null },
    images: { type: [fileSchema], default: [] },
    files: { type: [fileSchema], default: [] }, // locked behind ownership / purchase

    openToCollab: { type: Boolean, default: true },
    members: { type: [memberSchema], default: [] },

    sale: {
      mode: { type: String, enum: ['none', 'copy', 'transfer'], default: 'none' },
      price: { type: Number, min: 0, max: 100000, default: 0 },
      keepSeller: { type: Boolean, default: false }, // on transfer, keep old owner as collaborator
    },

    isDraft: { type: Boolean, default: true },
    wizardStep: { type: Number, default: 1 },
    revivalPlan: { type: mongoose.Schema.Types.Mixed, default: null },

    views: { type: Number, default: 0 },
    salesCount: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
    removedByAdmin: { type: Boolean, default: false }, // the owner can't restore these, only an admin can
    purged: { type: Boolean, default: false }, // stub kept only so buyers can still download
  },
  { timestamps: true }
);

projectSchema.index({ isDraft: 1, deletedAt: 1, updatedAt: -1 });
projectSchema.index({ 'members.user': 1 });

projectSchema.methods.isMember = function (userId) {
  return this.members.some((m) => String(m.user?._id || m.user) === String(userId));
};

projectSchema.methods.isOwner = function (userId) {
  return String(this.owner?._id || this.owner) === String(userId);
};

projectSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Project', projectSchema);
