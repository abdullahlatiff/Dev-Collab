import multer from 'multer';
import { badRequest } from '../utils/http.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const FILE_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/x-tar',
  'application/gzip',
  'application/x-gzip',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/octet-stream', // .rar/.7z often come through like this
];

const memory = multer.memoryStorage();

function only(types, label) {
  return (req, file, cb) => {
    if (types.includes(file.mimetype)) cb(null, true);
    else cb(badRequest(`${label}: ${file.originalname} is not an allowed file type`));
  };
}

export const imageUpload = multer({
  storage: memory,
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: only(IMAGE_TYPES, 'Images must be JPG, PNG, WEBP or GIF'),
});

export const fileUpload = multer({
  storage: memory,
  limits: { fileSize: 25 * 1024 * 1024, files: 5 },
  fileFilter: only([...FILE_TYPES, ...IMAGE_TYPES], 'Project files must be zip, tar, pdf, txt or md'),
});
