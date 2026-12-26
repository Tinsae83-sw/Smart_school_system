const path = require('path');

// Files in these folders belong to specific people. Everything else under
// /uploads (materials, photos, policies) is shared with all signed-in users.
const PRIVATE_UPLOAD_FOLDERS = ['messages', 'assignments'];

// u<userId>-<timestamp>-<random>-<original name>. The timestamp directly after
// the id keeps older files such as "u5-notes-<timestamp>-<random>.pdf" from matching.
const PRIVATE_NAME_PATTERN = /^u(\d+)-\d{13}-\d+-/;

/**
 * Name to store an uploaded file under. When uploaderId is given, the name
 * records who uploaded the file so access can be checked later.
 */
function buildStoredName(originalName, uploaderId) {
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
  const ext = path.extname(originalName);
  const name = originalName.replace(ext, '').replace(/\s+/g, '_');
  return uploaderId
    ? `u${uploaderId}-${uniqueSuffix}-${name}${ext}`
    : `${name}-${uniqueSuffix}${ext}`;
}

/** User id recorded in a private file name, or null for files stored before ids were recorded. */
function getUploaderId(filename) {
  const match = PRIVATE_NAME_PATTERN.exec(filename);
  return match ? Number(match[1]) : null;
}

module.exports = { PRIVATE_UPLOAD_FOLDERS, buildStoredName, getUploaderId };
