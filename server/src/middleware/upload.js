import multer from 'multer';
import path from 'node:path';
import { badRequest } from '../utils/http.js';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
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

// what people can attach to posts and chats, checked by extension because browsers disagree on the types
const ATTACHMENT_EXT = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.csv', '.txt', '.md', '.zip', '.rar', '.7z', '.tar', '.gz'];
const MB = 1024 * 1024;

const memory = multer.memoryStorage();

function only(types, label) {
  return (req, file, cb) => {
    if (types.includes(file.mimetype)) cb(null, true);
    else cb(badRequest(`${label}: ${file.originalname} is not an allowed file type`));
  };
}

export const imageUpload = multer({
  storage: memory,
  defParamCharset: 'utf8', // keeps non-English file names readable
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: only(IMAGE_TYPES, 'Images must be JPG, PNG, WEBP or GIF'),
});

export const fileUpload = multer({
  storage: memory,
  defParamCharset: 'utf8',
  limits: { fileSize: 25 * 1024 * 1024, files: 5 },
  fileFilter: only([...FILE_TYPES, ...IMAGE_TYPES], 'Project files must be zip, tar, pdf, txt or md'),
});

function attachment(req, file, cb) {
  const image = IMAGE_TYPES.includes(file.mimetype);
  // "images" only takes pictures, "files" takes pictures and documents
  if (image || (file.fieldname === 'files' && ATTACHMENT_EXT.includes(path.extname(file.originalname).toLowerCase()))) cb(null, true);
  else cb(badRequest(`${file.originalname} can't be attached. Use images, PDF, Office, text or zip files.`));
}

const attachments = multer({ storage: memory, defParamCharset: 'utf8', limits: { fileSize: 10 * MB, files: 7 }, fileFilter: attachment });

// posts keep pictures and documents apart
export const postUpload = attachments.fields([
  { name: 'images', maxCount: 4 },
  { name: 'files', maxCount: 3 },
]);
export const chatUpload = attachments.array('files', 4);
