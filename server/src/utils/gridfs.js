import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { bucket } from '../config/db.js';
import { notFound } from './http.js';

export function saveToGrid(bucketName, file, meta = {}) {
  return new Promise((resolve, reject) => {
    const upload = bucket(bucketName).openUploadStream(file.originalname, {
      metadata: { contentType: file.mimetype, ...meta },
    });
    Readable.from(file.buffer)
      .pipe(upload)
      .on('error', reject)
      .on('finish', () =>
        resolve({ fileId: upload.id, name: file.originalname, size: file.size, type: file.mimetype })
      );
  });
}

export async function removeFromGrid(bucketName, id) {
  if (!id) return;
  try {
    await bucket(bucketName).delete(new mongoose.Types.ObjectId(String(id)));
  } catch {
    // already gone, nothing to do
  }
}

export async function streamFromGrid(bucketName, id, res, { download = false } = {}) {
  const _id = new mongoose.Types.ObjectId(String(id));
  const [doc] = await bucket(bucketName).find({ _id }).toArray();
  if (!doc) throw notFound('File');
  res.set('Content-Type', doc.metadata?.contentType || 'application/octet-stream');
  res.set('Content-Length', String(doc.length));
  if (download) {
    res.set('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.filename)}"`);
  } else {
    res.set('Cache-Control', 'public, max-age=604800, immutable');
  }
  await new Promise((resolve, reject) => {
    bucket(bucketName).openDownloadStream(_id).on('error', reject).on('end', resolve).pipe(res);
  });
}
