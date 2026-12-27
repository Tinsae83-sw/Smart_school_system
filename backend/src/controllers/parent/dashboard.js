const { prisma, logError, getParentId } = require('./shared');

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

    const children = await Promise.all(studentParents.map(async (sp) => {
      const student = sp.student;
      
      // Calculate summary data for each child
      const grades = await prisma.grade.findMany({
        where: {
          submission: {
            student_id: student.student_id
          }
        },
        include: {
          submission: {
            include: {
              assignment: true
            }
          }
        }
      });

      const attendanceRecords = await prisma.attendanceRecord.findMany({
        where: {
          student_id: student.student_id,
          date: {
            gte: new Date(new Date().setMonth(new Date().getMonth() - 3))
          }
        }
      });

      const averageGrade = grades.length > 0 
        ? grades.reduce((sum, g) => sum + parseFloat(g.score), 0) / grades.length 
        : 0;

      const presentDays = attendanceRecords.filter(ar => ar.status === 'PRESENT').length;
      const attendanceRate = attendanceRecords.length > 0 
        ? (presentDays / attendanceRecords.length) * 100 
        : 0;

      const assignments = await prisma.assignment.findMany({
        where: {
          class_subject: {
            class_id: student.current_class_id
          }
        }
      });

      const submissions = await prisma.submission.findMany({
        where: {
          student_id: student.student_id
        }
      });

      return {
        student_id: student.student_id,
        full_name: student.user.full_name,
        student_number: student.student_number,
        class_name: student.current_class?.class_name || 'Not assigned',
        school_name: 'Smart Valley Academy',
        summary: {
          average_grade: Math.round(averageGrade),
          attendance_rate: Math.round(attendanceRate),
          assignments_submitted: submissions.length,
          total_assignments: assignments.length,
          conduct_grade: 'Good'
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

    // Get grades and calculate average
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: student.student_id
        }
      }
    });

    const averageGrade = grades.length > 0 
      ? grades.reduce((sum, g) => sum + parseFloat(g.score), 0) / grades.length 
      : 0;

    // Get attendance
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: student.student_id,
        date: {
          gte: new Date(new Date().setMonth(new Date().getMonth() - 3))
        }
      }
    });

    const presentDays = attendanceRecords.filter(ar => ar.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? (presentDays / attendanceRecords.length) * 100 
      : 0;

    // Get assignments
    const assignments = await prisma.assignment.findMany({
      where: {
        class_subject: {
          class_id: student.current_class_id
        }
      },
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
    const exams = await prisma.exam.findMany({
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
        message: `Recent absence recorded for your child on ${recentAbsences[0].date.toLocaleDateString()}.`
      });
    }

    const lowGrades = grades.filter(g => parseFloat(g.score) < 70);
    if (lowGrades.length > 0) {
      alerts.push({
        type: 'LOW_GRADE',
        message: 'A recent score is below the expected grade range.'
      });
    }

    const upcomingDeadlines = assignments.filter(a => {
      const dueDate = new Date(a.due_date);
      const now = new Date();
      const daysUntilDue = Math.ceil((dueDate - now) / (1000 * 60 * 60 * 24));
      return daysUntilDue <= 3 && daysUntilDue > 0;
    });

    if (upcomingDeadlines.length > 0) {
      alerts.push({
        type: 'DEADLINE',
        message: `Upcoming deadline: ${upcomingDeadlines[0].title}.`
      });
    }

    // Real performance trend computed from the child's graded submissions by month
    const trendByMonth = new Map();
    for (const g of grades) {
      if (!g.graded_at) continue;
      const dt = new Date(g.graded_at);
      const label = dt.toLocaleString('en-US', { month: 'short' });
      const entry = trendByMonth.get(label) || { total: 0, count: 0, sortKey: dt.getFullYear() * 12 + dt.getMonth() };
      entry.total += parseFloat(g.score);
      entry.count += 1;
      trendByMonth.set(label, entry);
    }
    const performanceTrend = [...trendByMonth.entries()]
      .sort((a, b) => a[1].sortKey - b[1].sortKey)
      .map(([month, stats]) => ({
        month,
        score: Math.round(stats.total / stats.count),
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
        school_name: 'Smart Valley Academy'
      },
      summary: {
        average_grade: Math.round(averageGrade),
        attendance_rate: Math.round(attendanceRate),
        assignments_submitted: submittedAssignments,
        total_assignments: assignments.length,
        conduct_grade: 'Good',
        pending_assignments: pendingAssignments,
        upcoming_exams: exams.length
      },
      alerts,
      performance_trend: performanceTrend,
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

    // Calculate quick stats
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(childId)
        }
      }
    });

    const averageGrade = grades.length > 0 
      ? grades.reduce((sum, g) => sum + parseFloat(g.score), 0) / grades.length 
      : 0;

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: parseInt(childId),
        date: {
          gte: new Date(new Date().setMonth(new Date().getMonth() - 3))
        }
      }
    });

    const presentDays = attendanceRecords.filter(ar => ar.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? (presentDays / attendanceRecords.length) * 100 
      : 0;

    const assignments = await prisma.assignment.findMany({
      where: {
        class_subject: {
          class_id: studentParent.student.current_class_id
        }
      },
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

    const exams = await prisma.exam.findMany({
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

    // Real latest conduct record for quick stats
    const latestConduct = await prisma.conductGrade.findFirst({
      where: { student_id: parseInt(childId) },
      orderBy: { created_at: 'desc' },
      select: { grade: true }
    }).catch(() => null);

    res.json({
      current_gpa: averageGrade > 0 ? (averageGrade / 25).toFixed(2) : null,
      attendance_rate: Math.round(attendanceRate),
      conduct_grade: latestConduct?.grade || null,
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

    // Real recent activities from grades and attendance records
    const takeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const [recentGrades, recentAttendance] = await Promise.all([
      prisma.grade.findMany({
        where: { submission: { student_id: parseInt(childId) } },
        orderBy: { graded_at: 'desc' },
        take: takeLimit,
        include: {
          submission: {
            include: {
              assignment: { select: { title: true, max_score: true } }
            }
          }
        }
      }),
      prisma.attendanceRecord.findMany({
        where: { student_id: parseInt(childId) },
        orderBy: { date: 'desc' },
        take: takeLimit,
      }),
    ]);

    const activities = [
      ...recentGrades.map((g) => ({
        type: 'GRADE_POSTED',
        message: `Grade posted for ${g.submission.assignment.title}: ${g.score}/${g.submission.assignment.max_score}`,
        timestamp: g.graded_at ? new Date(g.graded_at).toISOString() : null,
      })),
      ...recentAttendance.map((a) => ({
        type: 'ATTENDANCE_MARKED',
        message: `Attendance marked: ${a.status}`,
        timestamp: a.date ? new Date(a.date).toISOString() : null,
      })),
    ]
      .filter((item) => item.timestamp)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, takeLimit);

    res.json({ activities });
  } catch (error) {
    logError('Error in getActivityFeed:', error);
    res.status(500).json({ error: 'Failed to fetch activity feed' });
  }
};
