import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Local copies of the public pictures, because fetching them from the database is slow.
// A picture never changes (a new upload gets a new id), so a copy stays valid until it is deleted.
const DIR = fileURLToPath(new URL('../../.cache/images/', import.meta.url));
const MAX_BYTES = 64 * 1024 * 1024;
const memory = new Map(); // id -> { type, data }, oldest first
const pending = new Map();
let bytes = 0;

const fileOf = (id) => path.join(DIR, id);

function dropFromMemory(id) {
  const old = memory.get(id);
  if (!old) return;
  bytes -= old.data.length;
  memory.delete(id);
}

function keepInMemory(id, image) {
  dropFromMemory(id);
  memory.set(id, image);
  bytes += image.data.length;
  while (bytes > MAX_BYTES) dropFromMemory(memory.keys().next().value);
}

// file layout: the content type on the first line, then the picture itself
async function readCopy(id) {
  try {
    const raw = await readFile(fileOf(id));
    const end = raw.indexOf(10);
    return { type: raw.subarray(0, end).toString(), data: raw.subarray(end + 1) };
  } catch {
    return null;
  }
}

async function writeCopy(id, { type, data }) {
  try {
    await mkdir(DIR, { recursive: true });
    const temp = `${fileOf(id)}.${process.pid}.tmp`;
    await writeFile(temp, Buffer.concat([Buffer.from(`${type}\n`), data]));
    await rename(temp, fileOf(id));
  } catch (err) {
    console.warn('picture copy not saved:', err.message); // still works, just slower next time
  }
}

export async function rememberImage(id, image) {
  keepInMemory(id, image);
  await writeCopy(id, image);
}

export async function forgetImage(id) {
  pending.delete(id);
  dropFromMemory(id);
  await rm(fileOf(id), { force: true }).catch(() => {});
}

// download() is only called when there is no local copy
export function getImage(id, download) {
  const hit = memory.get(id);
  if (hit) {
    keepInMemory(id, hit); // most recently used
    return hit;
  }
  if (pending.has(id)) return pending.get(id);

  const job = (async () => {
    const copy = await readCopy(id);
    const image = copy || (await download());
    if (pending.get(id) === job) {
      if (copy) keepInMemory(id, copy);
      else await rememberImage(id, image);
    }
    return image;
  })();
  pending.set(id, job);
  const done = () => pending.get(id) === job && pending.delete(id);
  job.then(done, done);
  return job;
}
