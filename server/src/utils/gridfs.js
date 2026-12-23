import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { bucket } from '../config/db.js';
import { notFound } from './http.js';
import { forgetImage, getImage, rememberImage } from './imageCache.js';

export function saveToGrid(bucketName, file, meta = {}) {
  return new Promise((resolve, reject) => {
    const upload = bucket(bucketName).openUploadStream(file.originalname, {
      metadata: { contentType: file.mimetype, ...meta },
    });
    Readable.from(file.buffer)
      .pipe(upload)
      .on('error', reject)
      .on('finish', () => {
        if (bucketName === 'images') rememberImage(String(upload.id), { type: file.mimetype, data: file.buffer });
        resolve({ fileId: upload.id, name: file.originalname, size: file.size, type: file.mimetype });
      });
  });
}

export async function removeFromGrid(bucketName, id) {
  if (!id) return;
  if (bucketName === 'images') await forgetImage(String(id));
  try {
    await bucket(bucketName).delete(new mongoose.Types.ObjectId(String(id)));
  } catch {
    // already gone, nothing to do
  }
}

// public pictures come from a local copy after the first time
export async function sendImage(id, res) {
  const _id = new mongoose.Types.ObjectId(String(id));
  const image = await getImage(String(_id), async () => {
    const [doc] = await bucket('images').find({ _id }).toArray();
    if (!doc) throw notFound('Image');
    const parts = [];
    for await (const part of bucket('images').openDownloadStream(_id)) parts.push(part);
    return { type: doc.metadata?.contentType || 'application/octet-stream', data: Buffer.concat(parts) };
  });
  res.set('Content-Type', image.type);
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  res.end(image.data);
}

export async function streamFromGrid(bucketName, id, res, { download = false, isPrivate = false } = {}) {
  const _id = new mongoose.Types.ObjectId(String(id));
  const [doc] = await bucket(bucketName).find({ _id }).toArray();
  if (!doc) throw notFound('File');
  res.set('Content-Type', doc.metadata?.contentType || 'application/octet-stream');
  res.set('Content-Length', String(doc.length));
  if (download) {
    res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(doc.filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  } else {
    res.set('Cache-Control', isPrivate ? 'private, max-age=3600' : 'public, max-age=604800, immutable');
  }
  await new Promise((resolve, reject) => {
    bucket(bucketName).openDownloadStream(_id).on('error', reject).on('end', resolve).pipe(res);
  });
}
