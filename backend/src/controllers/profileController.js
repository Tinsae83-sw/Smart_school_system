const fs = require('fs');
const path = require('path');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { writeAuditLog } = require('../utils/auditLog');
const { validateSplitName, normalizeNamePart, buildFullName } = require('../middleware/validators');

const PHOTOS_DIR = path.join(__dirname, '../../uploads/photos');
const PHOTO_URL_PREFIX = '/uploads/photos/';
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const PROFILE_FIELDS = {
  user_id: true,
  full_name: true,
  first_name: true,
  middle_name: true,
  last_name: true,
  email: true,
  phone_number: true,
  role: true,
  is_active: true,
  created_at: true,
  last_login: true,
  profile_picture_url: true
};

const removeFile = (filePath) => fs.promises.unlink(filePath).catch(() => {});

/**
 * Delete a replaced profile photo. Only files this controller created for the
 * same user are removed, because the stored URL can also point elsewhere.
 */
async function removeOwnPhoto(userId, photoUrl) {
  if (!photoUrl || !photoUrl.startsWith(PHOTO_URL_PREFIX)) return;
  const fileName = path.basename(photoUrl);
  if (!fileName.startsWith(`profile-${userId}-`)) return;
  await removeFile(path.join(PHOTOS_DIR, fileName));
}

/**
 * GET /api/auth/profile
 */
async function getProfile(req, res) {
  try {
    const profile = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: PROFILE_FIELDS
    });
    res.json({ success: true, data: profile });
  } catch (error) {
    logError('Get profile error:', error);
    res.status(500).json({ error: 'Unable to load your profile.' });
  }
}

/**
 * PUT /api/auth/profile
 * Email and role are managed by administrators, so they are not editable here.
 */
async function updateProfile(req, res) {
  try {
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Contact the system administrator to change this information.' });
    }
    const { first_name, middle_name, last_name, phone_number } = req.body;
    if (!validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'First, middle, and last name are required and may contain letters only.' });
    }
    const existing = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: {
        full_name: true,
        first_name: true,
        middle_name: true,
        last_name: true,
        phone_number: true,
      },
    });
    const nextData = {
      full_name: buildFullName({ first_name, middle_name, last_name }),
      first_name: normalizeNamePart(first_name),
      middle_name: normalizeNamePart(middle_name),
      last_name: normalizeNamePart(last_name),
      ...(phone_number !== undefined && { phone_number: phone_number || null }),
    };
    const profile = await prisma.user.update({
      where: { user_id: req.user.user_id },
      data: nextData,
      select: PROFILE_FIELDS,
    });
    const oldValues = {};
    const newValues = {};
    for (const [key, value] of Object.entries(nextData)) {
      const prev = existing ? existing[key] : null;
      if (prev !== value) {
        oldValues[key] = prev;
        newValues[key] = value;
      }
    }
    if (Object.keys(newValues).length > 0) {
      await writeAuditLog({
        req,
        action: 'USER_UPDATED',
        targetType: 'USER',
        targetId: req.user.user_id,
        details: {
          actor_id: req.user.user_id,
          target_id: req.user.user_id,
          fields: Object.keys(newValues),
          old_values: oldValues,
          new_values: newValues,
        },
      });
    }
    res.json({ success: true, data: profile });
  } catch (error) {
    logError('Update profile error:', error);
    res.status(500).json({ error: 'Unable to update your profile.' });
  }
}

/**
 * POST /api/auth/profile/photo
 */
async function uploadPhoto(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'A photo file is required.' });
  }

  const userId = req.user.user_id;
  const ext = path.extname(req.file.originalname).toLowerCase();
  let savedPath = req.file.path;

  try {
    if (!PHOTO_EXTENSIONS.includes(ext) || !PHOTO_MIME_TYPES.includes(req.file.mimetype)) {
      await removeFile(savedPath);
      return res.status(400).json({ error: 'Only JPG, PNG, and WEBP images are allowed.' });
    }
    if (req.file.size > MAX_PHOTO_SIZE) {
      await removeFile(savedPath);
      return res.status(400).json({ error: 'Photo must be 5 MB or smaller.' });
    }

    const fileName = `profile-${userId}-${Date.now()}${ext}`;
    const targetPath = path.join(PHOTOS_DIR, fileName);
    await fs.promises.rename(savedPath, targetPath);
    savedPath = targetPath;

    const previous = await prisma.user.findUnique({
      where: { user_id: userId },
      select: { profile_picture_url: true }
    });
    const profile = await prisma.user.update({
      where: { user_id: userId },
      data: { profile_picture_url: `${PHOTO_URL_PREFIX}${fileName}` },
      select: PROFILE_FIELDS
    });
    await removeOwnPhoto(userId, previous?.profile_picture_url);

    res.json({ success: true, data: profile });
  } catch (error) {
    await removeFile(savedPath);
    logError('Upload profile photo error:', error);
    res.status(500).json({ error: 'Unable to upload your photo.' });
  }
}

/**
 * DELETE /api/auth/profile/photo
 */
async function deletePhoto(req, res) {
  try {
    const userId = req.user.user_id;
    const previous = await prisma.user.findUnique({
      where: { user_id: userId },
      select: { profile_picture_url: true }
    });
    const profile = await prisma.user.update({
      where: { user_id: userId },
      data: { profile_picture_url: null },
      select: PROFILE_FIELDS
    });
    await removeOwnPhoto(userId, previous?.profile_picture_url);

    res.json({ success: true, data: profile });
  } catch (error) {
    logError('Delete profile photo error:', error);
    res.status(500).json({ error: 'Unable to remove your photo.' });
  }
}

module.exports = { getProfile, updateProfile, uploadPhoto, deletePhoto };
