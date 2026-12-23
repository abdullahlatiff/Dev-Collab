import mongoose from 'mongoose';

const experienceSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, maxlength: 80 },
    company: { type: String, trim: true, maxlength: 80 },
    from: String, // "2024-06" style, easier than real dates for a profile
    to: String,
    current: { type: Boolean, default: false },
    description: { type: String, maxlength: 500 },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    kind: { type: String, enum: ['developer', 'designer', 'creator'], default: 'developer' },

    headline: { type: String, maxlength: 100, default: '' },
    bio: { type: String, maxlength: 1000, default: '' },
    skills: { type: [String], default: [] },
    experience: { type: [experienceSchema], default: [] },
    links: {
      github: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      website: { type: String, default: '' },
      twitter: { type: String, default: '' },
    },
    location: { type: String, maxlength: 60, default: '' },
    availability: { type: String, enum: ['open', 'busy'], default: 'open' },
    avatar: { type: mongoose.Schema.Types.ObjectId, default: null }, // GridFS id in "images"
    cover: { type: mongoose.Schema.Types.ObjectId, default: null }, // profile banner, same bucket

    followersCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },

    tokenVersion: { type: Number, default: 0 },
    isBanned: { type: Boolean, default: false },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

userSchema.index({ skills: 1 });

// how "complete" a profile is, plus what to fill next
userSchema.methods.completeness = function () {
  const checks = [
    ['avatar', !!this.avatar, 'Upload a profile photo'],
    ['headline', !!this.headline, 'Add a one-line headline'],
    ['bio', this.bio?.length >= 40, 'Write a short bio (at least 40 characters)'],
    ['skills', this.skills?.length >= 3, 'List at least 3 skills'],
    ['experience', this.experience?.length > 0, 'Add some experience'],
    ['links', !!(this.links?.github || this.links?.linkedin || this.links?.website), 'Link your GitHub, LinkedIn or site'],
    ['location', !!this.location, 'Add your location'],
  ];
  const done = checks.filter((c) => c[1]).length;
  return {
    percent: Math.round((done / checks.length) * 100),
    tips: checks.filter((c) => !c[1]).map((c) => c[2]),
  };
};

userSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.passwordHash;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  },
});

// what other users get to see in lists, cards etc.
export const PUBLIC_USER = 'name username avatar headline kind availability skills';

export default mongoose.model('User', userSchema);
