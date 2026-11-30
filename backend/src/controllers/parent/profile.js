const { prisma, logError, getParentId, getSchoolInfo } = require('./shared');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone } = require('../../middleware/validators');

// ============================================
// 13. PARENT PROFILE & SETTINGS
// ============================================

exports.getParentProfile = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: {
        user: true
      }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent profile not found' });
    }

    // Return direct object for frontend
    res.json({
      user_id: parent.user_id,
      full_name: parent.user.full_name,
      first_name: parent.user.first_name,
      middle_name: parent.user.middle_name,
      last_name: parent.user.last_name,
      email: parent.user.email,
      phone_number: parent.user.phone_number,
      address: parent.address,
      relationship: parent.relationship,
      preferred_language: parent.preferred_language || 'English',
      profile_picture_url: parent.user.profile_picture_url
    });
  } catch (error) {
    logError('Error in getParentProfile:', error);
    res.status(500).json({ error: 'Failed to fetch parent profile' });
  }
};

exports.updateParentProfile = async (req, res) => {
  try {
    const { full_name, first_name, middle_name, last_name, phone_number, address, preferred_language, relationship } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    if (!parent) return res.status(404).json({ error: 'Parent profile not found' });
    if (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') {
      return res.status(400).json({ error: 'Phone number must be a string.' });
    }
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : parent.user.phone_number;
    if (phone_number !== undefined && cleanPhone !== parent.user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { user_id: parent.user_id },
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          phone_number: cleanPhone
        }
      }),
      prisma.parent.update({
        where: { parent_id: parentId },
        data: {
          address,
          preferred_language,
          relationship
        }
      })
    ]);

    res.json({
      status: 'UPDATED',
      updated_at: new Date()
    });
  } catch (error) {
    logError('Error in updateParentProfile:', error);
    res.status(500).json({ error: 'Failed to update parent profile' });
  }
};

exports.getNotificationPreferences = async (req, res) => {
  try {
    // Mock notification preferences
    const preferences = {
      email: {
        grades: true,
        attendance: true,
        conduct: true,
        assignments: true,
        announcements: true
      },
      sms: {
        grades: false,
        attendance: true,
        conduct: false,
        assignments: false,
        announcements: true
      },
      in_app: {
        grades: true,
        attendance: true,
        conduct: true,
        assignments: true,
        announcements: true
      }
    };

    res.json({ preferences });
  } catch (error) {
    logError('Error in getNotificationPreferences:', error);
    res.status(500).json({ error: 'Failed to fetch notification preferences' });
  }
};

exports.updateNotificationPreferences = async (req, res) => {
  try {
    const { email, sms, in_app } = req.body;

    // In a real implementation, store these preferences in the database
    // For now, just return success
    res.json({
      status: 'UPDATED',
      updated_at: new Date()
    });
  } catch (error) {
    logError('Error in updateNotificationPreferences:', error);
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const parentId = await getParentId(req);

    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });

    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    // Verify current password (in production, use bcrypt compare)
    if (parent.user.password !== currentPassword) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    // Update password (in production, use bcrypt hash)
    await prisma.user.update({
      where: { user_id: parent.user_id },
      data: {
        password: newPassword
      }
    });

    res.json({
      status: 'SUCCESS',
      message: 'Password changed successfully'
    });
  } catch (error) {
    logError('Error in changePassword:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
};

exports.getAssociatedChildren = async (req, res) => {
  try {
    const parentId = await getParentId(req);

    const studentParents = await prisma.studentParent.findMany({
      where: {
        parent_id: parentId,
        student: {
          admission_application: { status: 'ACTIVE' }
        }
      },
      include: {
        student: {
          include: {
            current_class: true,
            user: true
          }
        }
      }
    });

    const { school_name } = await getSchoolInfo();

    res.json({
      children: studentParents.map(sp => ({
        student_id: sp.student_id,
        full_name: sp.student.user?.full_name || 'Unknown',
        student_number: sp.student.student_number,
        class_name: sp.student.current_class?.class_name || 'Not assigned',
        school_name,
        relationship: sp.relationship,
        linked_at: sp.linked_at
      }))
    });
  } catch (error) {
    logError('Error in getAssociatedChildren:', error);
    res.status(500).json({ error: 'Failed to fetch associated children' });
  }
};

exports.requestChildAssociation = async (req, res) => {
  try {
    const { student_number, relationship, reason } = req.body;

    // Find student by student number
    const student = await prisma.student.findFirst({
      where: { student_number }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const parentId = await getParentId(req);
    const existingLink = await prisma.studentParent.findFirst({
      where: { parent_id: parentId, student_id: student.student_id },
    });
    if (existingLink) return res.status(409).json({ error: 'A guardianship link already exists for this student.' });

    const existingRequest = await prisma.parentChildAssociationRequest.findUnique({
      where: { parent_id_student_id: { parent_id: parentId, student_id: student.student_id } },
    });
    if (existingRequest?.status === 'PENDING') {
      return res.status(409).json({ error: 'A pending association request already exists.' });
    }

    const request = existingRequest
      ? await prisma.parentChildAssociationRequest.update({
          where: { request_id: existingRequest.request_id },
          data: { relationship, reason, status: 'PENDING', requested_at: new Date(), reviewed_by: null, reviewed_at: null, rejection_reason: null },
        })
      : await prisma.parentChildAssociationRequest.create({
      data: {
          parent_id: parentId,
          student_id: student.student_id,
          relationship,
          reason,
          status: 'PENDING',
        },
      });

    res.json({
      request_id: request.request_id,
      status: request.status,
      submitted_at: request.requested_at,
    });
  } catch (error) {
    logError('Error in requestChildAssociation:', error);
    res.status(500).json({ error: 'Failed to request child association' });
  }
};

exports.getLoginHistory = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const userId = parent.user_id;

    const sessions = await prisma.userSession.findMany({
      where: { user_id: userId },
      orderBy: { login_time: 'desc' },
      take: 10
    });

    res.json({
      login_history: sessions.map(s => ({
        login_time: s.login_time,
        ip_address: s.ip_address,
        user_agent: s.user_agent,
        location: 'Addis Ababa, Ethiopia' // Mock location
      }))
    });
  } catch (error) {
    logError('Error in getLoginHistory:', error);
    res.status(500).json({ error: 'Failed to fetch login history' });
  }
};

exports.requestAccountDeactivation = async (req, res) => {
  try {
    const { reason } = req.body;

    // Create deactivation request
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const message = await prisma.message.create({
      data: {
        sender_id: parent.user_id,
        receiver_id: 1,
        content: `[ACCOUNT DEACTIVATION REQUEST] Reason: ${reason}`
      }
    });

    res.json({
      request_id: message.message_id,
      status: 'PENDING',
      submitted_at: message.timestamp
    });
  } catch (error) {
    logError('Error in requestAccountDeactivation:', error);
    res.status(500).json({ error: 'Failed to request account deactivation' });
  }
};
