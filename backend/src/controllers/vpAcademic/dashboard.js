const { prisma, logError, buildNormalizedTerms, getVPAcademicId } = require('./shared');


// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get Analytics Overview
 * GET /api/vp-academic/analytics
 */
async function getAnalyticsOverview(req, res) {
  try {
    const { academic_year, term } = req.query;

    // Get current academic year if not provided
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const yearToUse = academic_year || currentYear?.year_name || '2024-2025';

    // Student enrollment by grade
    const students = await prisma.student.findMany({
      include: {
        current_class: true
      }
    });

    const enrollmentByGrade = {};
    students.forEach(student => {
      const className = student.current_class?.class_name || 'Unassigned';
      const grade = className.match(/\d+/)?.[0] || 'Unknown';
      if (!enrollmentByGrade[grade]) {
        enrollmentByGrade[grade] = 0;
      }
      enrollmentByGrade[grade]++;
    });

    // Attendance statistics
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        date: {
          gte: new Date(new Date().getFullYear(), 0, 1)
        }
      }
    });

    const attendanceStats = {
      total_records: attendanceRecords.length,
      present: attendanceRecords.filter(r => r.status === 'PRESENT').length,
      absent: attendanceRecords.filter(r => r.status === 'ABSENT').length,
      late: attendanceRecords.filter(r => r.status === 'LATE').length,
      attendance_rate: attendanceRecords.length > 0
        ? ((attendanceRecords.filter(r => r.status === 'PRESENT').length / attendanceRecords.length) * 100).toFixed(1)
        : 0
    };

    // Grade distribution
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true,
                    school_class: true
                  }
                }
              }
            }
          }
        }
      }
    });

    const gradeDistribution = {
      A: grades.filter(g => Number(g.score) >= 90).length,
      B: grades.filter(g => Number(g.score) >= 80 && Number(g.score) < 90).length,
      C: grades.filter(g => Number(g.score) >= 70 && Number(g.score) < 80).length,
      D: grades.filter(g => Number(g.score) >= 60 && Number(g.score) < 70).length,
      F: grades.filter(g => Number(g.score) < 60).length,
      average_score: grades.length > 0
        ? (grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length).toFixed(2)
        : 0
    };

    // Subject performance
    const subjectPerformance = {};
    grades.forEach(grade => {
      const subjectName = grade.submission.assignment.class_subject.subject.subject_name;
      if (!subjectPerformance[subjectName]) {
        subjectPerformance[subjectName] = { total: 0, count: 0 };
      }
      subjectPerformance[subjectName].total += Number(grade.score);
      subjectPerformance[subjectName].count += 1;
    });

    const averageBySubject = {};
    Object.keys(subjectPerformance).forEach(subject => {
      averageBySubject[subject] = (
        subjectPerformance[subject].total / subjectPerformance[subject].count
      ).toFixed(2);
    });

    // Teacher workload
    const teacherWorkloads = await prisma.classSubject.groupBy({
      by: ['teacher_id'],
      _count: {
        teacher_id: true
      },
      orderBy: {
        _count: {
          teacher_id: 'desc'
        }
      }
    });

    // Exam statistics
    const exams = await prisma.exam.findMany({
      where: {
        exam_type: { in: ['MIDTERM', 'FINAL', 'NATIONAL'] }
      },
      include: {
        exam_results: true
      }
    });

    const examStats = {
      total_exams: exams.length,
      completed_exams: exams.filter(e => e.status === 'COMPLETED').length,
      average_exam_score: exams.reduce((sum, exam) => {
        const examAvg = exam.exam_results.length > 0
          ? exam.exam_results.reduce((s, r) => s + Number(r.score), 0) / exam.exam_results.length
          : 0;
        return sum + examAvg;
      }, 0) / (exams.length || 1)
    };

    // At-risk students (low attendance or low grades)
    const atRiskStudents = [];
    students.forEach(student => {
      const studentAttendance = attendanceRecords.filter(r => r.student_id === student.student_id);
      const attendanceRate = studentAttendance.length > 0
        ? (studentAttendance.filter(r => r.status === 'PRESENT').length / studentAttendance.length) * 100
        : 100;

      const studentGrades = grades.filter(g =>
        g.submission.assignment.class_subject.school_class.class_id === student.current_class_id
      );
      const avgGrade = studentGrades.length > 0
        ? studentGrades.reduce((sum, g) => sum + Number(g.score), 0) / studentGrades.length
        : 100;

      if (attendanceRate < 75 || avgGrade < 60) {
        atRiskStudents.push({
          student_id: student.student_id,
          name: student.user?.full_name || 'Unknown',
          class: student.current_class?.class_name || 'Unassigned',
          attendance_rate: attendanceRate.toFixed(1),
          average_grade: avgGrade.toFixed(2),
          risk_factor: attendanceRate < 75 ? 'LOW_ATTENDANCE' : 'LOW_GRADES'
        });
      }
    });

    return res.json({
      academic_year: yearToUse,
      term: term || '1',
      enrollment_by_grade: enrollmentByGrade,
      attendance_statistics: attendanceStats,
      grade_distribution: gradeDistribution,
      subject_performance: averageBySubject,
      teacher_workload: teacherWorkloads,
      exam_statistics: examStats,
      at_risk_students: atRiskStudents.slice(0, 20), // Limit to top 20
      summary: {
        total_students: students.length,
        total_teachers: await prisma.teacher.count(),
        total_subjects: await prisma.subject.count(),
        overall_attendance_rate: parseFloat(attendanceStats.attendance_rate),
        overall_average_grade: parseFloat(gradeDistribution.average_score)
      }
    });
  } catch (error) {
    logError('Get analytics overview error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Academic Dashboard Data
 * GET /api/vp-academic/dashboard
 */
async function getAcademicDashboard(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Total students
    const totalStudents = await prisma.student.count();

    // Total teachers
    const totalTeachers = await prisma.teacher.count();

    // Today's attendance
    const today = new Date().toISOString().split('T')[0];
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: { date: new Date(today) }
    });
    const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? ((presentCount / attendanceRecords.length) * 100).toFixed(1) 
      : 0;

    // Pass rate (national exams)
    const nationalExamResults = await prisma.examResult.findMany({
      where: {
        exam: {
          exam_type: { in: ['NATIONAL', 'EGSECE', 'ESSLCE'] }
        }
      }
    });
    const passCount = nationalExamResults.filter(r => {
      const score = Number(r.score);
      return score >= 50;
    }).length;
    const passRate = nationalExamResults.length > 0 
      ? ((passCount / nationalExamResults.length) * 100).toFixed(1)
      : 0;

    // Average grade per subject
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    const subjectAverages = {};
    grades.forEach(grade => {
      const subjectName = grade.submission.assignment.class_subject.subject.subject_name;
      if (!subjectAverages[subjectName]) {
        subjectAverages[subjectName] = { total: 0, count: 0 };
      }
      subjectAverages[subjectName].total += Number(grade.score);
      subjectAverages[subjectName].count += 1;
    });

    const averageGradesBySubject = {};
    Object.keys(subjectAverages).forEach(subject => {
      averageGradesBySubject[subject] = (
        subjectAverages[subject].total / subjectAverages[subject].count
      ).toFixed(2);
    });

    // Teacher workload
    const teacherWorkloads = await prisma.classSubject.groupBy({
      by: ['teacher_id'],
      _count: {
        teacher_id: true
      }
    });

    // Pending lesson plan approvals
    const pendingLessonPlans = await prisma.lessonPlan.count({
      where: { status: 'PENDING' }
    });

    return res.json({
      total_students: totalStudents,
      total_teachers: totalTeachers,
      attendance_rate: parseFloat(attendanceRate),
      pass_rate: parseFloat(passRate),
      average_grades_by_subject: averageGradesBySubject,
      teacher_workload: teacherWorkloads,
      pending_lesson_plans: pendingLessonPlans,
      academic_year: currentYear?.year_name || '2024-2025'
    });
  } catch (error) {
    logError('Dashboard error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Quick Stats Cards
 * GET /api/vp-academic/quick-stats
 */
async function getQuickStats(req, res) {
  try {
    const totalStudents = await prisma.student.count();
    const totalTeachers = await prisma.teacher.count();
    
    const nationalExamResults = await prisma.examResult.findMany({
      where: {
        exam: {
          exam_type: { in: ['NATIONAL', 'EGSECE', 'ESSLCE'] }
        }
      }
    });
    const passCount = nationalExamResults.filter(r => Number(r.score) >= 50).length;
    const passRate = nationalExamResults.length > 0 
      ? ((passCount / nationalExamResults.length) * 100).toFixed(1)
      : 0;

    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    const subjectAverages = {};
    grades.forEach(grade => {
      const subjectName = grade.submission.assignment.class_subject.subject.subject_name;
      if (!subjectAverages[subjectName]) {
        subjectAverages[subjectName] = { total: 0, count: 0 };
      }
      subjectAverages[subjectName].total += Number(grade.score);
      subjectAverages[subjectName].count += 1;
    });

    const averageGradesBySubject = {};
    Object.keys(subjectAverages).forEach(subject => {
      averageGradesBySubject[subject] = (
        subjectAverages[subject].total / subjectAverages[subject].count
      ).toFixed(2);
    });

    const ratio = totalTeachers > 0 ? (totalStudents / totalTeachers).toFixed(1) : 0;

    return res.json({
      total_students: totalStudents,
      total_teachers: totalTeachers,
      pass_rate: parseFloat(passRate),
      average_grade_by_subject: averageGradesBySubject,
      teacher_student_ratio: parseFloat(ratio)
    });
  } catch (error) {
    logError('Quick stats error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Academic Calendar
 * GET /api/vp-academic/academic-calendar
 */
async function getAcademicCalendar(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    if (!currentYear) {
      const terms = buildNormalizedTerms(null);
      return res.json({
        year_id: 0,
        year_name: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
        start_date: terms[0].start_date,
        end_date: terms[1].end_date,
        is_current: true,
        terms,
        breaks: ''
      });
    }

    return res.json({
      ...currentYear,
      terms: buildNormalizedTerms(currentYear)
    });
  } catch (error) {
    logError('Academic calendar error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Recent Academic Activity
 * GET /api/vp-academic/recent-activity
 */
async function getRecentActivity(req, res) {
  try {
    const limit = parseInt(req.query.limit) || 10;

    const recentLessonPlans = await prisma.lessonPlan.findMany({
      take: limit,
      orderBy: { submitted_at: 'desc' },
      include: {
        teacher: {
          include: {
            user: true
          }
        },
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    const recentExams = await prisma.exam.findMany({
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        },
        creator: true
      }
    });

    const recentAssignments = await prisma.assignment.findMany({
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    return res.json({
      lesson_plans: recentLessonPlans,
      exams: recentExams,
      assignments: recentAssignments
    });
  } catch (error) {
    logError('Recent activity error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get VP Academic Notifications
 * GET /api/vp-academic/notifications
 */
async function getNotifications(req, res) {
  try {
    const userId = await getVPAcademicId(req);
    
    const notifications = await prisma.notification.findMany({
      where: { user_id: userId },
      orderBy: { sent_at: 'desc' },
      take: 20
    });

    const pendingLessonPlans = await prisma.lessonPlan.count({
      where: { status: 'PENDING' }
    });

    const examConflicts = await prisma.exam.findMany({
      where: {
        status: 'PENDING_APPROVAL'
      }
    });

    const teacherUserIds = (
      await prisma.teacher.findMany({ select: { user_id: true } })
    ).map((t) => t.user_id);

    const teacherLeaveRequests = teacherUserIds.length
      ? await prisma.staffLeaveRequest.findMany({
          where: {
            status: 'PENDING',
            user_id: { in: teacherUserIds }
          }
        })
      : [];

    return res.json({
      notifications,
      pending_lesson_plans: pendingLessonPlans,
      exam_conflicts: examConflicts.length,
      teacher_leave_requests: teacherLeaveRequests.length
    });
  } catch (error) {
    logError('Notifications error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAnalyticsOverview,
  getAcademicDashboard,
  getQuickStats,
  getAcademicCalendar,
  getRecentActivity,
  getNotifications,
};
