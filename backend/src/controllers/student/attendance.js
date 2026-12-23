const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Attendance
 * GET /api/student/attendance
 */
async function getStudentAttendance(req, res) {
  try {
    const studentId = await getStudentId(req);

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: studentId
      },
      include: {
        school_class: true
      },
      orderBy: {
        date: 'desc'
      }
    });

    const attendance = attendanceRecords.map(record => ({
      attendance_id: record.record_id,
      date: record.date.toISOString().split('T')[0],
      status: record.status,
      remark: record.remarks,
      class_id: record.school_class.class_id
    }));

    res.json(attendance);
  } catch (error) {
    logError('Error fetching student attendance:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
}


/**
 * Get Student Attendance Summary
 * GET /api/student/attendance/summary
 */
async function getStudentAttendanceSummary(req, res) {
  try {
    const studentId = await getStudentId(req);

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: studentId
      },
      orderBy: {
        date: 'desc'
      }
    });

    const monthlySummary = attendanceRecords.reduce((map, record) => {
      const month = record.date.toISOString().slice(0, 7);
      if (!map[month]) {
        map[month] = { present: 0, absent: 0, late: 0, total: 0 };
      }
      map[month].total += 1;
      if (record.status === 'PRESENT') map[month].present += 1;
      if (record.status === 'ABSENT') map[month].absent += 1;
      if (record.status === 'LATE') map[month].late += 1;
      return map;
    }, {});

    const summary = Object.entries(monthlySummary).map(([month, stats]) => ({
      month,
      ...stats,
      percentage: stats.total ? Math.round((stats.present / stats.total) * 100) : 0
    })).sort((a, b) => b.month.localeCompare(a.month));

    res.json(summary);
  } catch (error) {
    logError('Error fetching student attendance summary:', error);
    res.status(500).json({ error: 'Failed to fetch attendance summary' });
  }
}



/**
 * Check if Teacher has Opened Attendance Marking for Today
 * GET /api/student/attendance/session
 */
async function getStudentAttendanceSession(req, res) {
  try {
    const studentId = await getStudentId(req);
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: {
        current_class: {
          include: {
            class_subjects: {
              include: {
                subject: true,
                teacher: {
                  include: { user: { select: { full_name: true } } }
                }
              }
            }
          }
        }
      }
    });

    if (!student || !student.current_class_id) {
      return res.json({ isOpen: false, message: 'Not enrolled in any class' });
    }

    const todayStr = req.query?.date || new Date().toISOString().split('T')[0];
    const today = new Date(todayStr);

    const session = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: student.current_class_id,
          date: today
        }
      }
    });

    // Check if student has already submitted
    const submission = await prisma.studentAttendanceSubmission.findUnique({
      where: {
        student_id_class_id_date: {
          student_id: studentId,
          class_id: student.current_class_id,
          date: today
        }
      }
    });

    const isLocked = Boolean(session?.is_locked);
    const isOpen = Boolean(session?.allow_student_mark && !isLocked);

    res.json({
      isOpen,
      isLocked,
      hasMarked: Boolean(submission && submission.status === 'PRESENT'),
      markedAt: submission?.marked_at || null,
      status: submission?.status || null,
      class_name: student.current_class?.class_name,
      class_id: student.current_class_id,
      today: today.toISOString().split('T')[0]
    });
  } catch (error) {
    logError('Error fetching student attendance session:', error);
    res.status(500).json({ error: 'Failed to check attendance session' });
  }
}


/**
 * Student Self-Marks Attendance (Present)
 * POST /api/student/attendance/mark
 */
async function markStudentAttendance(req, res) {
  try {
    const studentId = await getStudentId(req);
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: true }
    });

    if (!student || !student.current_class_id) {
      return res.status(400).json({ error: 'Student not assigned to an active class' });
    }

    const todayStr = req.body?.date || req.query?.date || new Date().toISOString().split('T')[0];
    const today = new Date(todayStr);

    const session = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: student.current_class_id,
          date: today
        }
      }
    });

    if (!session || !session.allow_student_mark || session.is_locked) {
      return res.status(403).json({
        error: 'Teacher has not opened attendance marking for your class today, or attendance has already been saved.'
      });
    }

    const submission = await prisma.studentAttendanceSubmission.upsert({
      where: {
        student_id_class_id_date: {
          student_id: studentId,
          class_id: student.current_class_id,
          date: today
        }
      },
      update: {
        status: 'PRESENT',
        marked_at: new Date()
      },
      create: {
        session_id: session.session_id,
        student_id: studentId,
        class_id: student.current_class_id,
        date: today,
        status: 'PRESENT',
        marked_at: new Date()
      }
    });

    // Notify teacher live via socket
    const io = req.app.get('io');
    if (io) {
      io.emit(`attendance_submitted_${student.current_class_id}`, {
        student_id: studentId,
        student_name: student.user.full_name,
        date: today.toISOString().split('T')[0],
        status: 'PRESENT'
      });
    }

    res.json({
      message: 'Your attendance has been marked as Present. Your teacher will approve and save.',
      submission
    });
  } catch (error) {
    logError('Error marking student attendance:', error);
    res.status(500).json({ error: 'Failed to mark attendance' });
  }
}

module.exports = {
  getStudentAttendance,
  getStudentAttendanceSummary,
  getStudentAttendanceSession,
  markStudentAttendance,
};
