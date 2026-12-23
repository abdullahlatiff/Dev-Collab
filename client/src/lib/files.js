// the same rules the API enforces, checked here first so people don't wait for an upload that will fail
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const DOC_EXT = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.csv', '.txt', '.md', '.zip', '.rar', '.7z', '.tar', '.gz'];
const MB = 1024 * 1024;

export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');
export const DOC_ACCEPT = DOC_EXT.join(',');
export const isImage = (f) => IMAGE_TYPES.includes(f.type);
const isDoc = (f) => DOC_EXT.some((ext) => f.name.toLowerCase().endsWith(ext));

// the reason a file can't be used, or null when it's fine
export function imageProblem(f) {
  if (!isImage(f)) return `${f.name} isn't a JPG, PNG, WEBP or GIF image`;
  if (f.size > 5 * MB) return `${f.name} is over 5 MB`;
  return null;
}
export function attachmentProblem(f) {
  if (!isImage(f) && !isDoc(f)) return `${f.name} can't be attached. Use images, PDF, Office, text or zip files`;
  if (f.size > 10 * MB) return `${f.name} is over 10 MB`;
  return null;
}

// Phone photos are several MB, far more than a page needs. Resize before uploading so pages stay fast.
// Anything that can't be resized (animated GIFs, odd files) is sent as it is.
export async function shrinkImage(file, maxSide = 1600) {
  if (!isImage(file) || file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 300 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
    if (!blob || blob.size >= file.size) return file;
    // browsers that can't write WebP hand back a PNG
    const ext = blob.type === 'image/webp' ? 'webp' : 'png';
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${ext}`, { type: blob.type });
  } catch {
    return file;
  }
}
