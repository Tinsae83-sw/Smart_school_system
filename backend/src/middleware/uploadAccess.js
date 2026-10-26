const prisma = require('../config/prisma');
const { getUploaderId } = require('../utils/uploadNames');
const { logError } = require('../utils/safeLog');

// Folders whose files any signed-in user may open.
const SHARED_FOLDERS = new Set(['materials', 'photos', 'policies', 'assignments']);

/**
 * A message attachment may be opened by the person who sent it and the people
 * they sent it to. The sender is fixed by the file itself, so quoting someone
 * else's file URL in a new message does not give access to the file.
 */
async function canOpenMessageFile(userId, filename) {
  const attachment = `/uploads/messages/${filename}`;
  let ownerId = getUploaderId(filename);
  if (!ownerId) {
    // Older files have no uploader in their name: the first sender owns them.
    const firstMessage = await prisma.message.findFirst({
      where: { attachment },
      orderBy: { message_id: 'asc' },
      select: { sender_id: true },
    });
    ownerId = firstMessage?.sender_id;
  }
  if (!ownerId) return false;
  if (ownerId === userId) return true;

  const received = await prisma.message.findFirst({
    where: { attachment, sender_id: ownerId, receiver_id: userId },
    select: { message_id: true },
  });
  return Boolean(received);
}

const PRIVATE_FOLDER_RULES = {
  messages: canOpenMessageFile,
};

/**
 * Decides whether the signed-in user may open the requested file. Must run
 * after authenticateUpload and before the static file handler. Unknown folders
 * are refused, so a new folder stays private until it is listed here.
 */
async function authorizeUploadAccess(req, res, next) {
  try {
    let segments;
    try {
      segments = decodeURIComponent(req.path).split('/').slice(1);
    } catch {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    const [folder, filename] = segments;
    if (SHARED_FOLDERS.has(folder)) return next();

    const canOpen = Object.hasOwn(PRIVATE_FOLDER_RULES, folder) ? PRIVATE_FOLDER_RULES[folder] : null;
    if (!canOpen || segments.length !== 2 || !filename || filename.includes('\\')) {
      return res.status(404).json({ error: 'File not found' });
    }
    if (!(await canOpen(req.user.user_id, filename))) {
      return res.status(403).json({ error: 'You do not have access to this file' });
    }

    res.setHeader('Cache-Control', 'private, no-cache');
    next();
  } catch (error) {
    logError('Upload access check error:', error);
    res.status(500).json({ error: 'Could not check access to this file' });
  }
}

module.exports = { authorizeUploadAccess };
