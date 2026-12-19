import mongoose from 'mongoose';
import env from './env.js';

let buckets = {};

export async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri);
  const db = mongoose.connection.db;
  // separate buckets keep avatars / post images away from paid project files
  buckets = {
    images: new mongoose.mongo.GridFSBucket(db, { bucketName: 'images' }),
    files: new mongoose.mongo.GridFSBucket(db, { bucketName: 'files' }),
  };
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export function bucket(name) {
  if (!buckets[name]) throw new Error(`GridFS bucket "${name}" not ready`);
  return buckets[name];
}
