const fs = require('fs');
const fsp = require('fs/promises');

/**
 * Upload hardening helpers.
 *
 * Multer's fileFilter only sees the client-declared mimetype, which is
 * trivially spoofable. These helpers add:
 *  1. A file-extension allowlist enforced alongside the mimetype check.
 *  2. Magic-byte (file signature) verification after multer has written the
 *     file to disk. Files whose content does not match a known signature for
 *     their declared type are deleted and the request rejected.
 */

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.ppt', '.pptx',
  '.jpg', '.jpeg', '.png', '.gif', '.webp',
  '.xls', '.xlsx', '.zip',
  '.txt', '.csv',
  '.mp4', '.mpeg', '.mpg', '.mov', '.qt'
]);

const OLE_SIGNATURE = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
const PK_SIGNATURE = Buffer.from([0x50, 0x4B, 0x03, 0x04]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const JPEG_SIGNATURE = Buffer.from([0xFF, 0xD8, 0xFF]);
const GIF_SIGNATURE = Buffer.from('GIF8', 'ascii');
const RIFF_SIGNATURE = Buffer.from('RIFF', 'ascii');
const WEBP_SIGNATURE = Buffer.from('WEBP', 'ascii');
const PDF_SIGNATURE = Buffer.from('%PDF', 'ascii');
const FTYP_BOX = Buffer.from('ftyp', 'ascii');
const MPEG_VIDEO_START_CODES = [Buffer.from([0x00, 0x00, 0x01, 0xBA]), Buffer.from([0x00, 0x00, 0x01, 0xB3])];

function hasPrefix(head, signature, offset = 0) {
  return head.length >= offset + signature.length && head.subarray(offset, offset + signature.length).equals(signature);
}

/**
 * Returns true when the file content plausibly matches the declared mimetype.
 * Returns true for mimetypes that have no reliable signature (plain text).
 */
function matchesSignature(head, mimetype) {
  switch (mimetype) {
    case 'application/pdf':
      return hasPrefix(head, PDF_SIGNATURE);
    case 'image/png':
      return hasPrefix(head, PNG_SIGNATURE);
    case 'image/jpeg':
      return hasPrefix(head, JPEG_SIGNATURE);
    case 'image/gif':
      return hasPrefix(head, GIF_SIGNATURE);
    case 'image/webp':
      return hasPrefix(head, RIFF_SIGNATURE) && hasPrefix(head, WEBP_SIGNATURE, 8);
    case 'application/zip':
    case 'application/x-zip-compressed':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return hasPrefix(head, PK_SIGNATURE);
    case 'application/msword':
    case 'application/vnd.ms-powerpoint':
    case 'application/vnd.ms-excel':
      return hasPrefix(head, OLE_SIGNATURE);
    case 'video/mp4':
    case 'video/quicktime':
      return hasPrefix(head, FTYP_BOX, 4);
    case 'video/mpeg':
      return MPEG_VIDEO_START_CODES.some((sig) => hasPrefix(head, sig));
    case 'text/plain':
    case 'text/csv':
    default:
      // No reliable magic bytes for these types; mimetype + extension checks apply.
      return true;
  }
}

async function readHead(filePath, bytes = 16) {
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function collectFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  else if (req.files && typeof req.files === 'object') {
    for (const list of Object.values(req.files)) {
      if (Array.isArray(list)) files.push(...list);
      else if (list) files.push(list);
    }
  }
  return files;
}

async function deleteFileQuietly(filePath) {
  try {
    await fsp.unlink(filePath);
  } catch {
    // best effort cleanup
  }
}

/**
 * Verifies the magic bytes of every uploaded file in req.file/req.files.
 * Throws an Error with status 400 and deletes offending files on mismatch.
 */
async function validateUploadedFiles(req) {
  const files = collectFiles(req);
  for (const file of files) {
    if (!file.path || !fs.existsSync(file.path)) continue;
    const head = await readHead(file.path);
    if (!matchesSignature(head, file.mimetype)) {
      await deleteFileQuietly(file.path);
      const error = new Error(
        `File content does not match its declared type (${file.mimetype}). Upload rejected.`
      );
      error.status = 400;
      throw error;
    }
  }
}

function isAllowedExtension(filename) {
  const ext = require('path').extname(filename || '').toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

/**
 * Wraps a multer instance so every upload method additionally runs
 * magic-byte validation after multer writes the file(s) to disk.
 */
function wrapMulter(multerInstance) {
  const wrap = (middleware) => (req, res, next) => {
    middleware(req, res, async (err) => {
      if (err) return next(err);
      // A request that is refused after its upload must not leave the file
      // behind, where it could still be opened through /uploads.
      res.once('finish', () => {
        if (res.statusCode < 400 || res.statusCode >= 500) return;
        for (const file of collectFiles(req)) if (file.path) deleteFileQuietly(file.path);
      });
      try {
        const { getSetting } = require('./systemSettings');
        const limit = (await getSetting('upload_limit_bytes')).bytes;
        const files = [];
        if (req.file) files.push(req.file);
        if (Array.isArray(req.files)) files.push(...req.files);
        else if (req.files && typeof req.files === 'object') {
          for (const values of Object.values(req.files)) files.push(...(Array.isArray(values) ? values : [values]));
        }
        if (files.some((file) => Number(file?.size || 0) > limit)) {
          const error = new Error(`File upload exceeds the configured ${limit} byte limit.`);
          error.status = 413;
          throw error;
        }
        await validateUploadedFiles(req);
        next();
      } catch (validationError) {
        next(validationError);
      }
    });
  };

  return {
    single: (field) => wrap(multerInstance.single(field)),
    array: (field, maxCount) => wrap(multerInstance.array(field, maxCount)),
    fields: (fields) => wrap(multerInstance.fields(fields)),
    any: () => wrap(multerInstance.any()),
    none: () => wrap(multerInstance.none())
  };
}

module.exports = {
  ALLOWED_EXTENSIONS,
  isAllowedExtension,
  matchesSignature,
  validateUploadedFiles,
  wrapMulter
};
