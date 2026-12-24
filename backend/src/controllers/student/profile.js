const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');
const { validatePhone } = require('../../middleware/validators');


/**
 * Get Student Profile
 * GET /api/student/profile
 */
async function getStudentProfile(req, res) {
  try {
    const studentId = await getStudentId(req);
    console.log(`[getStudentProfile] Fetching profile for student_id: ${studentId}`);
    console.log(`[getStudentProfile] Request user_id: ${req.user?.user_id}, role: ${req.user?.role}`);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            email: true,
            phone_number: true,
            profile_picture_url: true
          }
        },
        current_class: true
      }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    console.log(`[getStudentProfile] Found student:`, {
      student_id: student.student_id,
      email: student.user.email,
      full_name: student.user.full_name
    });

    res.json({
      student_id: student.student_id,
      full_name: student.user.full_name,
      email: student.user.email,
      phone_number: student.user.phone_number,
      profile_picture_url: student.user.profile_picture_url,
      student_number: student.student_number,
      class: student.current_class?.class_name || null
    });
  } catch (error) {
    logError('Error fetching student profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
}


/**
 * Update Student Profile
 * PUT /api/student/profile
 */
async function updateStudentProfile(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { phone_number } = req.body; // Student full_name cannot be changed via student self-service

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true, user: { select: { phone_number: true } } }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }
    if (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') {
      return res.status(400).json({ error: 'Phone number must be a string.' });
    }
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : undefined;
    if (phone_number !== undefined && cleanPhone !== student.user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const updatedUser = await prisma.user.update({
      where: { user_id: student.user_id },
      data: {
        ...(phone_number !== undefined ? { phone_number: cleanPhone } : {})
      }
    });

    res.json({
      student_id: studentId,
      full_name: updatedUser.full_name,
      email: updatedUser.email,
      phone_number: updatedUser.phone_number,
      profile_picture_url: updatedUser.profile_picture_url
    });
  } catch (error) {
    logError('Error updating student profile:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}


/**
 * Update Profile Picture
 * PUT /api/student/profile/picture
 */
async function updateProfilePicture(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { profile_picture_url } = req.body;

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const updatedUser = await prisma.user.update({
      where: { user_id: student.user_id },
      data: {
        profile_picture_url
      }
    });

    res.json({
      profile_picture_url: updatedUser.profile_picture_url
    });
  } catch (error) {
    logError('Error updating profile picture:', error);
    res.status(500).json({ error: 'Failed to update profile picture' });
  }
}


/**
 * Upload Profile Picture (multipart file)
 * POST /api/student/profile/photo
 */
async function uploadProfilePicture(req, res) {
  try {
    const studentId = await getStudentId(req);

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    if (!req.file.mimetype || !req.file.mimetype.startsWith('image/')) {
      return res.status(400).json({ error: 'Only image files are allowed' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Store a relative /uploads path so resolveFileUrl() can append the auth token
    const fileUrl = `/uploads/photos/${req.file.filename}`;

    const updatedUser = await prisma.user.update({
      where: { user_id: student.user_id },
      data: { profile_picture_url: fileUrl }
    });

    res.json({ profile_picture_url: updatedUser.profile_picture_url });
  } catch (error) {
    logError('Error uploading profile picture:', error);
    res.status(500).json({ error: 'Failed to upload profile picture' });
  }
}


/**
 * Change Password
 * POST /api/student/change-password
 */
async function changePassword(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'Current password and a new password of at least 6 characters are required' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const currentPasswordMatches = await bcrypt.compare(currentPassword, student.user.password_hash);
    if (!currentPasswordMatches) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { user_id: student.user_id },
      data: { password_hash }
    });

    res.json({ success: true });
  } catch (error) {
    logError('Error changing password', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
}

module.exports = {
  getStudentProfile,
  updateStudentProfile,
  updateProfilePicture,
  uploadProfilePicture,
  changePassword,
};
