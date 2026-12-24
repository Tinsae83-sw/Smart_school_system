const { prisma, logError, getTeacherId } = require('./shared');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone } = require('../../middleware/validators');


/**
 * Get Teacher Profile
 * GET /api/teacher/profile
 */
async function getTeacherProfile(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            first_name: true,
            middle_name: true,
            last_name: true,
            email: true,
            phone_number: true,
            profile_picture_url: true,
            preferred_language: true
          }
        },
        teacher_settings: true
      }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    // Map fields to match frontend expectations
    const profileData = {
      ...teacher,
      full_name: teacher.user?.full_name,
      first_name: teacher.user?.first_name,
      middle_name: teacher.user?.middle_name,
      last_name: teacher.user?.last_name,
      email: teacher.user?.email,
      phone_number: teacher.user?.phone_number,
      profile_picture_url: teacher.user?.profile_picture_url,
      qualification: teacher.degree_level,
      joined_date: teacher.hire_date
    };

    res.json(profileData);
  } catch (error) {
    logError('Error fetching teacher profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
}


/**
 * Update Teacher Profile
 * PUT /api/teacher/profile
 */
async function updateTeacherProfile(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { full_name, first_name, middle_name, last_name, phone_number, email, qualification, profile_picture_url } = req.body;

    // Get teacher's user_id
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }
    if (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') {
      return res.status(400).json({ error: 'Phone number must be a string.' });
    }
    const currentUser = await prisma.user.findUnique({ where: { user_id: teacher.user_id } });
    if (!currentUser) return res.status(404).json({ error: 'Teacher account not found' });
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : currentUser.phone_number;
    if (phone_number !== undefined && cleanPhone !== currentUser.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    // Update user profile
    let updatedUser;
    try {
      updatedUser = await prisma.user.update({
        where: { user_id: teacher.user_id },
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          ...(phone_number !== undefined && { phone_number: cleanPhone }),
          ...(email !== undefined && { email }),
          ...(profile_picture_url !== undefined && { profile_picture_url })
        }
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        return res.status(409).json({ error: 'That email or phone number is already in use by another account' });
      }
      throw err;
    }

    // Update teacher qualification if provided
    if (qualification !== undefined) {
      await prisma.teacher.update({
        where: { teacher_id: teacherId },
        data: { degree_level: qualification }
      });
    }

    // Return updated profile
    const updatedProfile = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            first_name: true,
            middle_name: true,
            last_name: true,
            email: true,
            phone_number: true,
            profile_picture_url: true,
            preferred_language: true
          }
        },
        teacher_settings: true
      }
    });

    res.json(updatedProfile);
  } catch (error) {
    logError('Error updating teacher profile:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}


/**
 * Upload Profile Picture
 * POST /api/teacher/upload-profile-picture
 */
async function uploadProfilePicture(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Construct the file URL
    const fileUrl = `${req.protocol}://${req.get('host')}/uploads/materials/${req.file.filename}`;

    // Update user's profile picture URL
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    await prisma.user.update({
      where: { user_id: teacher.user_id },
      data: { profile_picture_url: fileUrl }
    });

    res.json({ url: fileUrl });
  } catch (error) {
    logError('Error uploading profile picture:', error);
    res.status(500).json({ error: 'Failed to upload profile picture' });
  }
}


/**
 * Get Teacher Dashboard
 * GET /api/teacher/dashboard
 */
async function getTeacherDashboard(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    // Get teacher's classes
    let classSubjects = [];
    try {
      classSubjects = await prisma.classSubject.findMany({
        where: { teacher_id: teacherId },
        include: {
          school_class: true,
          subject: true
        }
      });
    } catch (e) {
      console.warn('Could not fetch class subjects:', e.message);
    }

    const classIds = classSubjects.map(cs => cs.class_id);

    // Get total students in teacher's classes
    let totalStudents = 0;
    if (classIds.length > 0) {
      try {
        totalStudents = await prisma.student.count({
          where: { current_class_id: { in: classIds } }
        });
      } catch (e) {
        console.warn('Could not count students:', e.message);
      }
    }

    // Get pending assignments to grade
    let pendingSubmissions = 0;
    try {
      pendingSubmissions = await prisma.submission.count({
        where: {
          assignment: {
            class_subject: { teacher_id: teacherId }
          },
          grade: null
        }
      });
    } catch (e) {
      console.warn('Could not count pending submissions:', e.message);
    }

    // Get today's attendance rate
    let attendanceRate = 0;
    try {
      const today = new Date().toISOString().split('T')[0];
      const todayAttendance = await prisma.attendanceRecord.groupBy({
        by: ['status'],
        where: {
          date: new Date(today),
          school_class: { class_id: { in: classIds } }
        },
        _count: true
      });

      const totalAttendance = todayAttendance.reduce((sum, item) => sum + item._count, 0);
      const presentCount = todayAttendance.find(item => item.status === 'PRESENT')?._count || 0;
      attendanceRate = totalAttendance > 0 ? ((presentCount / totalAttendance) * 100).toFixed(1) : 0;
    } catch (e) {
      console.warn('Could not fetch attendance:', e.message);
    }

    // Get recent activity
    let recentSubmissions = [];
    try {
      recentSubmissions = await prisma.submission.findMany({
        where: {
          assignment: {
            class_subject: { teacher_id: teacherId }
          }
        },
        include: {
          student: {
            include: { user: true }
          },
          assignment: true
        },
        orderBy: { submitted_at: 'desc' },
        take: 5
      });
    } catch (e) {
      console.warn('Could not fetch recent submissions:', e.message);
    }

    // Get upcoming deadlines
    let upcomingAssignments = [];
    try {
      upcomingAssignments = await prisma.assignment.findMany({
        where: {
          class_subject: { teacher_id: teacherId },
          due_date: { gte: new Date() }
        },
        include: {
          class_subject: {
            include: { school_class: true, subject: true }
          }
        },
        orderBy: { due_date: 'asc' },
        take: 5
      });
    } catch (e) {
      console.warn('Could not fetch upcoming assignments:', e.message);
    }

    // Get today's schedule
    let todaySchedule = [];
    try {
      const dayOfWeek = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
      const schedules = await prisma.classSchedule.findMany({
        where: {
          teacher_id: teacherId,
          day_of_week: dayOfWeek
        },
        include: {
          school_class: true,
          subject: true
        },
        orderBy: { period: 'asc' }
      });
      const formatTime = (t) => new Date(t).toISOString().substring(11, 16);
      todaySchedule = schedules.map((s) => ({
        schedule_id: s.schedule_id,
        subject: s.subject?.subject_name,
        class: s.school_class?.class_name,
        room: s.room_number,
        period: s.period,
        time: `${formatTime(s.start_time)} - ${formatTime(s.end_time)}`
      }));
    } catch (e) {
      console.warn('Could not fetch today schedule:', e.message);
    }

    res.json({
      stats: {
        totalClasses: classSubjects.length,
        totalStudents,
        pendingTasks: {
          ungradedSubmissions: pendingSubmissions
        },
        attendanceRate: parseFloat(attendanceRate)
      },
      todaySchedule,
      recentActivity: recentSubmissions.map((s) => ({
        type: 'submission',
        description: `${s.student?.user?.full_name || 'A student'} submitted "${s.assignment?.title || 'an assignment'}"`,
        timestamp: s.submitted_at
      })),
      upcomingDeadlines: upcomingAssignments
    });
  } catch (error) {
    logError('Error fetching teacher dashboard:', error);
    // Return empty dashboard data instead of error
    res.json({
      stats: {
        totalClasses: 0,
        totalStudents: 0,
        pendingTasks: {
          ungradedSubmissions: 0
        },
        attendanceRate: 0
      },
      todaySchedule: [],
      recentActivity: [],
      upcomingDeadlines: []
    });
  }
}


// ============================================================
// SETTINGS
// ============================================================

/**
 * Get Teacher Settings
 * GET /api/teacher/settings
 */
async function getTeacherSettings(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    let settings = await prisma.teacherSettings.findUnique({
      where: { teacher_id: teacherId }
    });

    if (!settings) {
      // Create default settings
      settings = await prisma.teacherSettings.create({
        data: {
          teacher_id: teacherId
        }
      });
    }

    res.json(settings);
  } catch (error) {
    logError('Error fetching teacher settings:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
}


/**
 * Update Teacher Settings
 * PUT /api/teacher/settings
 */
async function updateTeacherSettings(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const {
      grading_rubric,
      assignment_defaults,
      notification_preferences,
      teaching_preferences,
      timezone,
      language,
      theme
    } = req.body;

    const settings = await prisma.teacherSettings.upsert({
      where: { teacher_id: teacherId },
      update: {
        grading_rubric,
        assignment_defaults,
        notification_preferences,
        teaching_preferences,
        timezone,
        language,
        theme
      },
      create: {
        teacher_id: teacherId,
        grading_rubric,
        assignment_defaults,
        notification_preferences,
        teaching_preferences,
        timezone,
        language,
        theme
      }
    });

    res.json(settings);
  } catch (error) {
    logError('Error updating teacher settings:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}


/**
 * Change Password
 * POST /api/teacher/change-password
 */
async function changePassword(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { current_password, new_password } = req.body;

    if (!current_password || typeof current_password !== 'string') {
      return res.status(400).json({ error: 'Current password is required' });
    }
    if (!new_password || typeof new_password !== 'string' || new_password.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    if (current_password === new_password) {
      return res.status(400).json({ error: 'New password must be different from the current password' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: true }
    });

    if (!teacher?.user) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const bcrypt = require('bcrypt');
    const isValid = await bcrypt.compare(current_password, teacher.user.password_hash);

    if (!isValid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(new_password, 10);

    await prisma.user.update({
      where: { user_id: teacher.user_id },
      data: { password_hash: hashedPassword }
    });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    logError('Error changing password', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
}


// ============================================================
// ACTIVITY LOG
// ============================================================

/**
 * Get Teacher Activity Log
 * GET /api/teacher/activity-log
 */
async function getActivityLog(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    // Get teacher record to get user_id
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      select: { user_id: true }
    });

    // Get audit logs using user_id
    const auditLogs = await prisma.auditLog.findMany({
      where: { user_id: teacher?.user_id },
      orderBy: { timestamp: 'desc' },
      take: 50
    });

    // Get recent attendance records
    const attendanceLogs = await prisma.attendanceRecord.findMany({
      where: { recorded_by: teacherId },
      orderBy: { created_at: 'desc' },
      take: 20,
      include: {
        student: { include: { user: true } },
        school_class: true
      }
    });

    // Get recent assignments created
    const assignmentLogs = await prisma.assignment.findMany({
      where: {
        class_subject: {
          teacher_id: teacherId
        }
      },
      orderBy: { created_at: 'desc' },
      take: 20,
      include: {
        class_subject: {
          include: { subject: true }
        }
      }
    });

    // Get recent grade submissions
    const gradeLogs = await prisma.studentMark.findMany({
      where: {
        class_subject: {
          teacher_id: teacherId
        }
      },
      orderBy: { graded_at: 'desc' },
      take: 20,
      include: {
        student: { include: { user: true } },
        class_subject: { include: { subject: true } }
      }
    });

    // Get recent exam grades
    const examLogs = await prisma.examResult.findMany({
      where: {
        exam: {
          class_subject: {
            teacher_id: teacherId
          }
        }
      },
      orderBy: { graded_at: 'desc' },
      take: 20,
      include: {
        student: { include: { user: true } },
        exam: { include: { class_subject: { include: { subject: true } } } }
      }
    });

    // Combine and format all activities
    const activities = [];

    // Format audit logs
    auditLogs.forEach(log => {
      activities.push({
        id: `audit-${log.log_id}`,
        type: 'system',
        description: log.action,
        timestamp: log.timestamp
      });
    });

    // Format attendance logs
    attendanceLogs.forEach(record => {
      activities.push({
        id: `attendance-${record.record_id}`,
        type: 'attendance',
        description: `Marked ${record.student.user?.full_name} as ${record.status} for ${record.school_class?.class_name}`,
        timestamp: record.created_at
      });
    });

    // Format assignment logs
    assignmentLogs.forEach(assignment => {
      activities.push({
        id: `assignment-${assignment.assignment_id}`,
        type: 'assignment',
        description: `Created assignment: ${assignment.title} for ${assignment.class_subject.subject?.subject_name}`,
        timestamp: assignment.created_at
      });
    });

    // Format grade logs
    gradeLogs.forEach(grade => {
      activities.push({
        id: `grade-${grade.mark_id}`,
        type: 'grade',
        description: `Graded ${grade.student.user?.full_name}: ${grade.type} - ${grade.score} (${grade.letter_grade})`,
        timestamp: grade.graded_at
      });
    });

    // Format exam logs
    examLogs.forEach(examResult => {
      activities.push({
        id: `exam-${examResult.result_id}`,
        type: 'exam',
        description: `Graded ${examResult.student.user?.full_name} exam: ${examResult.score} (${examResult.letter_grade})`,
        timestamp: examResult.graded_at
      });
    });

    // Sort by timestamp descending
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.json(activities.slice(0, 100));
  } catch (error) {
    logError('Error fetching activity log:', error);
    res.status(500).json({ error: 'Failed to fetch activity log' });
  }
}

module.exports = {
  getTeacherProfile,
  updateTeacherProfile,
  uploadProfilePicture,
  getTeacherDashboard,
  getTeacherSettings,
  updateTeacherSettings,
  changePassword,
  getActivityLog,
};
