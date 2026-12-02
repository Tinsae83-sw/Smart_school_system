const {
  prisma,
  logError,
  assignmentsForStudent,
  getParentId,
  getLatestConductGrade,
  getSchoolInfo
} = require('./shared');
const {
  attendanceRateOf,
  getGradedWork,
  getRecentAttendance,
  summarizeWork
} = require('../../services/studentPerformance');
const { monthlyAverages, roundOrNull } = require('../../utils/scores');

// ============================================
// 1. DASHBOARD & OVERVIEW
// ============================================

exports.getParentDashboard = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    
    // Get all children associated with this parent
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

    const children = await Promise.all(studentParents.map(async (sp) => {
      const student = sp.student;
      
      // Calculate summary data for each child
      const [work, attendanceRecords, conductGrade] = await Promise.all([
        getGradedWork(student.student_id),
        getRecentAttendance(student.student_id),
        getLatestConductGrade(student.student_id)
      ]);

      const assignments = await prisma.assignment.findMany({
        where: assignmentsForStudent(student),
        select: { submissions: { where: { student_id: student.student_id }, select: { submission_id: true } } }
      });

      return {
        student_id: student.student_id,
        full_name: student.user.full_name,
        student_number: student.student_number,
        class_name: student.current_class?.class_name || 'Not assigned',
        school_name,
        summary: {
          average_grade: roundOrNull(summarizeWork(work).average),
          attendance_rate: roundOrNull(attendanceRateOf(attendanceRecords)),
          assignments_submitted: assignments.filter(a => a.submissions.length > 0).length,
          total_assignments: assignments.length,
          conduct_grade: conductGrade
        }
      };
    }));

    // Get announcements (class/role announcements + principal school announcements)
    const [announcements, schoolAnnouncements] = await Promise.all([
      prisma.announcement.findMany({
        where: {
          is_active: true,
          OR: [
            { target_roles: 'ALL' },
            { target_roles: { contains: 'PARENT' } }
          ]
        },
        orderBy: { published_at: 'desc' },
        take: 10
      }),
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
        },
        orderBy: { created_at: 'desc' },
        take: 5
      })
    ]);

    const combinedAnnouncements = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        body: a.message,
        created_at: a.published_at
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        body: a.content,
        created_at: a.publish_date || a.created_at,
        is_urgent: a.is_urgent
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 5);

    res.json({
      children,
      announcements: combinedAnnouncements
    });
  } catch (error) {
    logError('Error in getParentDashboard:', error);
    res.status(500).json({ error: 'Failed to fetch parent dashboard' });
  }
};

exports.getChildDashboard = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify parent has access to this child
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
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

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied to this child' });
    }

    const student = studentParent.student;

    const [work, attendanceRecords, conductGrade, { school_name }] = await Promise.all([
      getGradedWork(student.student_id),
      getRecentAttendance(student.student_id),
      getLatestConductGrade(student.student_id),
      getSchoolInfo()
    ]);

    // Get assignments
    const assignments = await prisma.assignment.findMany({
      where: assignmentsForStudent(student),
      include: {
        submissions: {
          where: { student_id: student.student_id }
        }
      }
    });

    const submittedAssignments = assignments.filter(a => a.submissions.length > 0).length;
    const pendingAssignments = assignments.filter(a => {
      const dueDate = new Date(a.due_date);
      const now = new Date();
      return dueDate > now && a.submissions.length === 0;
    }).length;

    // Get upcoming exams
    const exams = !student.current_class_id ? [] : await prisma.exam.findMany({
      where: {
        class_subject: {
          class_id: student.current_class_id
        },
        exam_date: {
          gte: new Date()
        },
        status: 'APPROVED'
      }
    });

    // Generate alerts
    const alerts = [];
    const recentAbsences = attendanceRecords.filter(ar => 
      ar.status === 'ABSENT' && 
      new Date(ar.date) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );
    
    if (recentAbsences.length > 0) {
      alerts.push({
        type: 'ABSENCE',
        message: `Recent absence recorded for your child on ${recentAbsences[0].date.toISOString().slice(0, 10)}.`,
        date: recentAbsences[0].date
      });
    }

    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const lowGrade = work
      .filter(item => item.percent !== null && item.percent < 70 && new Date(item.date) > monthAgo)
      .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    if (lowGrade) {
      alerts.push({
        type: 'LOW_GRADE',
        message: `A recent score in ${lowGrade.subject} is below the expected grade range (${Math.round(lowGrade.percent)}%).`,
        subject: lowGrade.subject,
        percent: Math.round(lowGrade.percent),
        date: lowGrade.date
      });
    }

    const upcomingDeadlines = assignments.filter(a => {
      const dueDate = new Date(a.due_date);
      const now = new Date();
      const daysUntilDue = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
      return a.submissions.length === 0 && daysUntilDue <= 3 && daysUntilDue > 0;
    }).sort((a, b) => new Date(a.due_date) - new Date(b.due_date));

    if (upcomingDeadlines.length > 0) {
      alerts.push({
        type: 'DEADLINE',
        message: `Upcoming deadline: ${upcomingDeadlines[0].title}.`,
        title: upcomingDeadlines[0].title,
        date: upcomingDeadlines[0].due_date
      });
    }

    // Get announcements (class/role announcements + principal school announcements)
    const [announcements, schoolAnnouncements] = await Promise.all([
      prisma.announcement.findMany({
        where: {
          is_active: true,
          OR: [
            { target_roles: 'ALL' },
            { target_roles: { contains: 'PARENT' } }
          ]
        },
        orderBy: { published_at: 'desc' },
        take: 5
      }),
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
        },
        orderBy: { created_at: 'desc' },
        take: 3
      })
    ]);

    const combinedAnnouncements = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        body: a.message,
        created_at: a.published_at
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        body: a.content,
        created_at: a.publish_date || a.created_at,
        is_urgent: a.is_urgent
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 3);

    res.json({
      child: {
        student_id: student.student_id,
        full_name: student.user.full_name,
        student_number: student.student_number,
        class_name: student.current_class?.class_name || 'Not assigned',
        school_name
      },
      summary: {
        average_grade: roundOrNull(summarizeWork(work).average),
        attendance_rate: roundOrNull(attendanceRateOf(attendanceRecords)),
        assignments_submitted: submittedAssignments,
        total_assignments: assignments.length,
        conduct_grade: conductGrade,
        pending_assignments: pendingAssignments,
        upcoming_exams: exams.length
      },
      alerts,
      performance_trend: monthlyAverages(work),
      announcements: combinedAnnouncements
    });
  } catch (error) {
    logError('Error in getChildDashboard:', error);
    res.status(500).json({ error: 'Failed to fetch child dashboard' });
  }
};

exports.getQuickStats = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: { student: true }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const [work, attendanceRecords, conductGrade] = await Promise.all([
      getGradedWork(parseInt(childId)),
      getRecentAttendance(parseInt(childId)),
      getLatestConductGrade(parseInt(childId))
    ]);
    const { average } = summarizeWork(work);

    const assignments = await prisma.assignment.findMany({
      where: assignmentsForStudent(studentParent.student),
      include: {
        submissions: {
          where: { student_id: parseInt(childId) }
        }
      }
    });

    const pendingAssignments = assignments.filter(a => {
      const dueDate = new Date(a.due_date);
      const now = new Date();
      return dueDate > now && a.submissions.length === 0;
    }).length;

    const exams = !studentParent.student.current_class_id ? [] : await prisma.exam.findMany({
      where: {
        class_subject: {
          class_id: studentParent.student.current_class_id
        },
        exam_date: {
          gte: new Date()
        },
        status: 'APPROVED'
      }
    });

    res.json({
      current_gpa: average === null ? null : (average / 25).toFixed(2), // Convert to 4.0 scale
      attendance_rate: roundOrNull(attendanceRateOf(attendanceRecords)),
      conduct_grade: conductGrade,
      pending_assignments: pendingAssignments,
      upcoming_exams: exams.length
    });
  } catch (error) {
    logError('Error in getQuickStats:', error);
    res.status(500).json({ error: 'Failed to fetch quick stats' });
  }
};

exports.getActivityFeed = async (req, res) => {
  try {
    const { childId } = req.params;
    const { limit = 10 } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const [work, attendanceRecords] = await Promise.all([
      getGradedWork(parseInt(childId)),
      getRecentAttendance(parseInt(childId))
    ]);

    const activities = [
      ...work.filter(item => item.percent !== null).map(item => ({
        type: 'GRADE_POSTED',
        message: `New grade posted for ${item.title} (${item.subject}): ${Math.round(item.percent)}%`,
        timestamp: item.date
      })),
      ...attendanceRecords.map(record => ({
        type: 'ATTENDANCE_MARKED',
        message: `Attendance marked: ${record.status}`,
        timestamp: record.date
      }))
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    res.json({ activities: activities.slice(0, parseInt(limit)) });
  } catch (error) {
    logError('Error in getActivityFeed:', error);
    res.status(500).json({ error: 'Failed to fetch activity feed' });
  }
};
