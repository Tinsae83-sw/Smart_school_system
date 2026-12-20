const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { sendCredentialsEmail, isEmailConfigured } = require('../config/mailer');
const { generateEmployeeId } = require('../utils/employeeId');
const { logError } = require('../utils/safeLog');
const { notifyAudience } = require('../utils/schoolCommunications');
const {
  ALLOWED_GENDERS,
  generateStrongPassword,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  normalizeTrimmedString,
  validateStaffBase,
  validateEmail,
  validatePassword,
} = require('../utils/principalValidators');

/**
 * Normalize the active AcademicYear record into 2 explicit terms matching Principal settings.
 */
function buildNormalizedTerms(yearRow) {
  const startIso = yearRow?.start_date ? yearRow.start_date.toISOString().split('T')[0] : `${new Date().getFullYear()}-09-01`;
  const endIso = yearRow?.end_date ? yearRow.end_date.toISOString().split('T')[0] : `${new Date().getFullYear() + 1}-06-30`;
  const rawTerms = Array.isArray(yearRow?.terms)
    ? yearRow.terms
    : (typeof yearRow?.terms === 'string' ? (() => { try { return JSON.parse(yearRow.terms); } catch { return []; } })() : []);

  const defaultMidEnd = `${new Date(startIso).getFullYear() + 1}-01-20`;
  const defaultTerm2Start = `${new Date(startIso).getFullYear() + 1}-02-02`;
  const t1 = rawTerms.find((t) => Number(t?.term_number) === 1) || rawTerms[0] || {};
  const t2 = rawTerms.find((t) => Number(t?.term_number) === 2) || rawTerms[1] || {};

  return [
    {
      term_number: 1,
      name: t1.name || 'Term 1 (Semester 1)',
      start_date: (t1.start_date || startIso).split('T')[0],
      end_date: (t1.end_date || defaultMidEnd).split('T')[0],
      exam_start_date: (t1.exam_start_date || t1.end_date || defaultMidEnd).split('T')[0],
      exam_end_date: (t1.exam_end_date || t1.end_date || defaultMidEnd).split('T')[0],
      break_periods: t1.break_periods || '',
    },
    {
      term_number: 2,
      name: t2.name || 'Term 2 (Semester 2)',
      start_date: (t2.start_date || defaultTerm2Start).split('T')[0],
      end_date: (t2.end_date || endIso).split('T')[0],
      exam_start_date: (t2.exam_start_date || t2.end_date || endIso).split('T')[0],
      exam_end_date: (t2.exam_end_date || t2.end_date || endIso).split('T')[0],
      break_periods: t2.break_periods || '',
    },
  ];
}

function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function minutesToHHMM(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * VP ACADEMIC CONTROLLER
 * Comprehensive controller for VP Academic operations
 * Focus: Curriculum, timetable, teachers, students, examinations, academic monitoring
 */

// Helper function to get VP academic ID (with or without authentication)
async function getVPAcademicId(req) {
  // If authenticated, use the authenticated VP academic ID
  if (req.user_id) {
    return req.user_id;
  }
  
  // For development without authentication, use the first VP academic in the database
  const vpAcademic = await prisma.vPAcademic.findFirst({
    where: { user: { role: 'VP_ACADEMIC' } },
    include: { user: true }
  });
  
  if (!vpAcademic) {
    throw new Error('No VP academic found in database');
  }
  
  return vpAcademic.user_id;
}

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

// ==================== CURRICULUM MANAGEMENT ====================

/**
 * Get National Curriculum
 * GET /api/vp-academic/curriculum
 */
async function getCurriculum(req, res) {
  try {
    const curriculumMaps = await prisma.curriculumMap.findMany({
      include: {
        subject: true,
        creator: true
      }
    });

    return res.json(curriculumMaps);
  } catch (error) {
    logError('Get curriculum error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create/Update Subject Offering
 * POST /api/vp-academic/curriculum/subjects
 */
async function manageSubjectOffering(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    if (!subjectId) {
      return res.status(400).json({ error: 'Valid subject_id is required.' });
    }
    const { grade_levels, credit_hour, subject_name } = req.body;
    const updateData = {};
    if (Array.isArray(grade_levels)) {
      const validGrades = grade_levels.map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 12);
      if (validGrades.length !== grade_levels.length) {
        return res.status(400).json({ error: 'Grade levels must be integers between 1 and 12.' });
      }
      updateData.grade_levels = validGrades;
    }
    if (credit_hour !== undefined) {
      const ch = parsePositiveInt(credit_hour);
      if (!ch || ch > 20) {
        return res.status(400).json({ error: 'Credit hour must be between 1 and 20.' });
      }
      updateData.credit_hour = ch;
    }
    if (subject_name !== undefined) {
      const clean = normalizeTrimmedString(subject_name);
      if (!clean || clean.length < 2) {
        return res.status(400).json({ error: 'Subject name must be at least 2 characters.' });
      }
      updateData.subject_name = clean;
    }

    const subject = await prisma.subject.update({
      where: { subject_id: subjectId },
      data: updateData
    });

    return res.json(subject);
  } catch (error) {
    logError('Manage subject offering error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Set Curriculum Objectives
 * POST /api/vp-academic/curriculum/objectives
 */
async function setCurriculumObjectives(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    const gradeLevel = parsePositiveInt(req.body?.grade_level);
    const term = normalizeTrimmedString(req.body?.term) || 'Term 1';
    const objectives = Array.isArray(req.body?.objectives)
      ? req.body.objectives.map(String).map(s => s.trim()).filter(Boolean)
      : (Array.isArray(req.body?.learning_objectives) ? req.body.learning_objectives.map(String).filter(Boolean) : []);
    const standards = Array.isArray(req.body?.outcomes)
      ? req.body.outcomes.map(String).map(s => s.trim()).filter(Boolean)
      : (Array.isArray(req.body?.alignment_standards) ? req.body.alignment_standards.map(String).filter(Boolean) : []);
    const topics = req.body?.topics || [];

    if (!subjectId || !gradeLevel || gradeLevel < 1 || gradeLevel > 12) {
      return res.status(400).json({ error: 'Valid subject_id and grade_level (1-12) are required.' });
    }
    if (objectives.length === 0) {
      return res.status(400).json({ error: 'At least one learning objective is required.' });
    }

    const vpId = await getVPAcademicId(req);
    const curriculumMap = await prisma.curriculumMap.upsert({
      where: {
        subject_id_grade_level_term: {
          subject_id: subjectId,
          grade_level: gradeLevel,
          term
        }
      },
      update: {
        topics,
        learning_objectives: objectives,
        alignment_standards: standards
      },
      create: {
        subject_id: subjectId,
        grade_level: gradeLevel,
        term,
        topics,
        learning_objectives: objectives,
        alignment_standards: standards,
        created_by: vpId
      }
    });

    return res.json(curriculumMap);
  } catch (error) {
    logError('Set curriculum objectives error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Map Subject to Department
 * PUT /api/vp-academic/curriculum/map-department
 */
async function mapSubjectToDepartment(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    const cleanDepartment = normalizeTrimmedString(req.body?.department);
    if (!subjectId || !cleanDepartment) {
      return res.status(400).json({ error: 'Valid subject_id and department name are required.' });
    }

    const updated = await prisma.subject.update({
      where: { subject_id: subjectId },
      data: { department: cleanDepartment }
    });

    return res.json(updated);
  } catch (error) {
    logError('Map subject to department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Curriculum Compliance
 * GET /api/vp-academic/curriculum/compliance
 */
async function getCurriculumCompliance(req, res) {
  try {
    const subjects = await prisma.subject.findMany();
    const curriculumMaps = await prisma.curriculumMap.findMany();

    const compliance = {
      total_subjects: subjects.length,
      mapped_subjects: curriculumMaps.length,
      compliance_rate: subjects.length > 0 
        ? ((curriculumMaps.length / subjects.length) * 100).toFixed(1)
        : 0,
      missing_mappings: subjects.length - curriculumMaps.length
    };

    return res.json(compliance);
  } catch (error) {
    logError('Curriculum compliance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Export Curriculum Guide
 * GET /api/vp-academic/curriculum/export
 */
async function exportCurriculumGuide(req, res) {
  try {
    const curriculumMaps = await prisma.curriculumMap.findMany({
      include: {
        subject: true
      }
    });

    return res.json({
      message: 'Curriculum guide export',
      data: curriculumMaps,
      format: req.query.format || 'json'
    });
  } catch (error) {
    logError('Export curriculum guide error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== SEMESTER EVENTS MANAGEMENT ====================

/**
 * Get All Semester Events
 * GET /api/vp-academic/semester-events
 */
async function getSemesterEvents(req, res) {
  try {
    const events = await prisma.semesterEvent.findMany({
      orderBy: { event_date: 'asc' }
    }).catch(() => []);

    const currentYear = await prisma.academicYear.findFirst({ where: { is_current: true } });
    const terms = buildNormalizedTerms(currentYear);

    const enriched = events.map((ev) => {
      const evIso = ev.event_date ? new Date(ev.event_date).toISOString().split('T')[0] : '';
      let termNumber = 1;
      const desc = ev.description || '';
      if (desc.startsWith('[Term 2]')) termNumber = 2;
      else if (desc.startsWith('[Term 1]')) termNumber = 1;
      else if (evIso && terms[1]?.start_date && evIso >= terms[1].start_date) termNumber = 2;

      return {
        ...ev,
        term_number: termNumber,
        term_name: terms[termNumber - 1]?.name || `Term ${termNumber}`,
      };
    });

    return res.json(enriched);
  } catch (error) {
    logError('Get semester events error:', error);
    return res.json([]);
  }
}

/**
 * Create Semester Event (linked to Principal's 2-Term Academic Calendar)
 * POST /api/vp-academic/semester-events
 */
async function createSemesterEvent(req, res) {
  try {
    const {
      event_type,
      title,
      description,
      event_date,
      start_time,
      end_time,
      class_name,
      subject_name,
      location,
      term_number
    } = req.body;

    const cleanTitle = normalizeTrimmedString(title);
    const cleanType = normalizeTrimmedString(event_type);
    const parsedDate = parseValidDate(event_date);
    const startMin = parseTimeToMinutes(start_time);
    const endMin = parseTimeToMinutes(end_time);

    if (!cleanTitle || cleanTitle.length < 2 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Event title must be between 2 and 200 characters.' });
    }
    if (!cleanType) {
      return res.status(400).json({ error: 'Event type is required.' });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'A valid event_date is required.' });
    }
    if (startMin === null || endMin === null) {
      return res.status(400).json({ error: 'Valid start_time and end_time (HH:MM) are required.' });
    }
    if (endMin <= startMin) {
      return res.status(400).json({ error: 'Event end time must be after start time.' });
    }

    let cleanDesc = normalizeTrimmedString(description);
    const chosenTermNum = term_number !== undefined && term_number !== null && term_number !== ''
      ? Number(term_number)
      : null;

    if (chosenTermNum !== null) {
      if (![1, 2].includes(chosenTermNum)) {
        return res.status(400).json({ error: 'Term must be Term 1 or Term 2.' });
      }
      const currentYear = await prisma.academicYear.findFirst({ where: { is_current: true } });
      if (currentYear) {
        const terms = buildNormalizedTerms(currentYear);
        const term = terms[chosenTermNum - 1];
        const evStr = parsedDate.toISOString().split('T')[0];
        if (term?.start_date && term?.end_date && (evStr < term.start_date || evStr > term.end_date)) {
          return res.status(400).json({
            error: `Event date (${evStr}) must fall within Principal's ${term.name} dates (${term.start_date} to ${term.end_date}).`
          });
        }
      }
      const tag = `[Term ${chosenTermNum}]`;
      if (!cleanDesc.startsWith('[Term ')) {
        cleanDesc = cleanDesc ? `${tag} ${cleanDesc}` : tag;
      }
    }

    const event = await prisma.semesterEvent.create({
      data: {
        event_type: cleanType,
        title: cleanTitle,
        description: cleanDesc || null,
        event_date: parsedDate,
        start_time: start_time.trim(),
        end_time: end_time.trim(),
        class_name: normalizeTrimmedString(class_name) || null,
        subject_name: normalizeTrimmedString(subject_name) || null,
        location: normalizeTrimmedString(location) || null,
        is_active: true
      }
    });

    return res.status(201).json({
      ...event,
      term_number: chosenTermNum || 1,
    });
  } catch (error) {
    logError('Create semester event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Semester Event
 * DELETE /api/vp-academic/semester-events/:id
 */
async function deleteSemesterEvent(req, res) {
  try {
    const eventId = parsePositiveInt(req.params.id);
    if (!eventId) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    await prisma.semesterEvent.delete({
      where: { event_id: eventId }
    });

    return res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    logError('Delete semester event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== TIMETABLE & SCHEDULING MANAGEMENT ====================

/**
 * Create Master Timetable
 * POST /api/vp-academic/timetable/master
 */
async function createMasterTimetable(req, res) {
  try {
    const { academic_year, schedules } = req.body;

    const createdSchedules = await prisma.classSchedule.createMany({
      data: schedules
    });

    return res.json({
      message: 'Master timetable created',
      count: createdSchedules.count
    });
  } catch (error) {
    logError('Create master timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Teachers to Classes / Create Class Schedule
 * PUT /api/vp-academic/timetable/assign-teacher
 */
async function assignTeacherToClass(req, res) {
  try {
    const { class_id, subject_id, teacher_id, day_of_week, period, room_number, start_time, end_time } = req.body;

    // If class_subject_id is provided, update existing class_subject
    if (req.body.class_subject_id) {
      const classSubject = await prisma.classSubject.update({
        where: { class_subject_id: req.body.class_subject_id },
        data: { teacher_id }
      });
      return res.json(classSubject);
    }

    // Otherwise, create a new class schedule entry
    const schedule = await prisma.classSchedule.create({
      data: {
        class_id: parseInt(class_id),
        subject_id: parseInt(subject_id),
        teacher_id: parseInt(teacher_id),
        day_of_week,
        period: parseInt(period),
        room_number,
        start_time,
        end_time
      },
      include: {
        school_class: true,
        subject: true,
        teacher: {
          include: {
            user: true
          }
        }
      }
    });

    return res.status(201).json(schedule);
  } catch (error) {
    logError('Assign teacher to class error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Manage Classrooms
 * PUT /api/vp-academic/timetable/assign-classroom
 */
async function assignClassroom(req, res) {
  try {
    const { schedule_id, room_number } = req.body;

    const schedule = await prisma.classSchedule.update({
      where: { schedule_id },
      data: { room_number }
    });

    return res.json(schedule);
  } catch (error) {
    logError('Assign classroom error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Timetable Conflicts
 * GET /api/vp-academic/timetable/conflicts
 */
async function getTimetableConflicts(req, res) {
  try {
    const teacherConflicts = await prisma.classSchedule.groupBy({
      by: ['teacher_id', 'day_of_week', 'period'],
      having: {
        teacher_id: {
          _count: {
            gt: 1
          }
        }
      }
    });

    const classroomConflicts = await prisma.classSchedule.groupBy({
      by: ['room_number', 'day_of_week', 'period'],
      where: {
        room_number: {
          not: null
        }
      },
      having: {
        room_number: {
          _count: {
            gt: 1
          }
        }
      }
    });

    return res.json({
      teacher_conflicts: teacherConflicts,
      classroom_conflicts: classroomConflicts
    });
  } catch (error) {
    logError('Get timetable conflicts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Generate Individual Timetables
 * GET /api/vp-academic/timetable/individual/:type/:id
 */
async function getIndividualTimetable(req, res) {
  try {
    const { type, id } = req.params;

    let schedules;
    if (type === 'teacher') {
      schedules = await prisma.classSchedule.findMany({
        where: { teacher_id: parseInt(id) },
        include: {
          school_class: true,
          subject: true
        }
      });
    } else if (type === 'class') {
      const classId = id === 'all' ? undefined : Number.parseInt(id, 10);
      if (classId !== undefined && (!Number.isInteger(classId) || classId <= 0)) {
        return res.status(400).json({ error: 'Invalid class ID' });
      }

      schedules = await prisma.classSchedule.findMany({
        ...(classId === undefined ? {} : { where: { class_id: classId } }),
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    }

    return res.json(schedules);
  } catch (error) {
    logError('Get individual timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Edit Timetable
 * PUT /api/vp-academic/timetable/:id
 */
async function editTimetable(req, res) {
  try {
    const { id } = req.params;
    const { day_of_week, period, subject_id, teacher_id, room_number, start_time, end_time } = req.body;

    const schedule = await prisma.classSchedule.update({
      where: { schedule_id: parseInt(id) },
      data: {
        day_of_week,
        period,
        subject_id,
        teacher_id,
        room_number,
        start_time,
        end_time
      }
    });

    return res.json(schedule);
  } catch (error) {
    logError('Edit timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Substitute Teacher Assignments
 * GET /api/vp-academic/timetable/substitutes
 */
async function getSubstituteAssignments(req, res) {
  try {
    const teacherUserIds = (
      await prisma.teacher.findMany({ select: { user_id: true } })
    ).map((t) => t.user_id);

    const leaveRequests = teacherUserIds.length
      ? await prisma.staffLeaveRequest.findMany({
          where: {
            status: 'APPROVED',
            user_id: { in: teacherUserIds },
            start_date: { lte: new Date() },
            end_date: { gte: new Date() }
          },
          include: {
            staff: {
              include: {
                user: true
              }
            }
          }
        })
      : [];

    const userIds = [...new Set(leaveRequests.map((l) => l.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map((u) => [u.user_id, u]));

    const teacherLeave = leaveRequests.map((l) => ({
      ...l,
      user: userMap.get(l.user_id) || l.staff?.user || null,
      original_teacher: {
        user: userMap.get(l.user_id) || l.staff?.user || null
      },
      date: l.start_date,
      status: l.leave_type
    }));

    return res.json(teacherLeave);
  } catch (error) {
    logError('Get substitute assignments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Export Timetable
 * GET /api/vp-academic/timetable/export
 */
async function exportTimetable(req, res) {
  try {
    const { class_id, teacher_id, format } = req.query;

    let schedules;
    if (class_id) {
      schedules = await prisma.classSchedule.findMany({
        where: { class_id: parseInt(class_id) },
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    } else if (teacher_id) {
      schedules = await prisma.classSchedule.findMany({
        where: { teacher_id: parseInt(teacher_id) },
        include: {
          school_class: true,
          subject: true
        }
      });
    } else {
      schedules = await prisma.classSchedule.findMany({
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    }

    return res.json({
      message: 'Timetable export',
      data: schedules,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== TEACHER MANAGEMENT ====================

/**
 * Register New Teacher
 * POST /api/vp-academic/teachers/register
 */
async function registerTeacher(req, res) {
  try {
    const {
      full_name,
      email,
      phone_number,
      password,
      department,
      degree_level,
      gender,
      age,
      experience_years,
      grade_levels,
      subjects
    } = req.body;

    const baseErrors = validateStaffBase({ full_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const cleanName = normalizeTrimmedString(full_name);
    const cleanEmail = normalizeTrimmedString(email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(phone_number) || null;
    const cleanDept = normalizeTrimmedString(department) || null;

    const validDegrees = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    const cleanDegree = normalizeTrimmedString(degree_level).toUpperCase() || null;
    if (cleanDegree && !validDegrees.includes(cleanDegree)) {
      return res.status(400).json({ error: `Invalid degree_level. Allowed: ${validDegrees.join(', ')}.` });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    let parsedAge = null;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const a = parsePositiveInt(age);
      if (!a || a <= 20 || a > 100) {
        return res.status(400).json({ error: 'Teacher age must be greater than 20 (between 21 and 100).' });
      }
      parsedAge = a;
    }

    let parsedExp = 0;
    if (experience_years !== undefined && experience_years !== null && experience_years !== '') {
      const e = parseNonNegativeInt(experience_years);
      if (e === null || e > 60) {
        return res.status(400).json({ error: 'Experience years must be between 0 and 60.' });
      }
      parsedExp = e;
    }

    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);
    const generatedEmployeeId = await generateEmployeeId('TEACHER', new Date());

    const { user, teacher } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role: 'TEACHER',
          is_active: true,
          must_change_password: true
        }
      });

      const createdTeacher = await tx.teacher.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: generatedEmployeeId,
          department: cleanDept,
          degree_level: cleanDegree,
          gender: cleanGender,
          age: parsedAge,
          experience_years: parsedExp,
          grade_levels: Array.isArray(grade_levels) ? grade_levels.map(Number).filter(n => n >= 1 && n <= 12) : [],
          subjects: Array.isArray(subjects) ? subjects.map(String).filter(Boolean) : [],
          hire_date: new Date()
        }
      });

      return { user: createdUser, teacher: createdTeacher };
    });

    let emailSent = false;
    let emailError = null;
    if (isEmailConfigured()) {
      try {
        await sendCredentialsEmail(user.email, user.full_name, plainPassword, 'TEACHER', teacher.employee_id);
        emailSent = true;
      } catch (err) {
        emailError = err.message;
        logError('Failed to send teacher credentials email', err);
      }
    }

    return res.status(201).json({
      message: 'Teacher registered successfully',
      employee_id: teacher.employee_id,
      email_sent: emailSent,
      email_error: emailError,
      teacher: {
        ...teacher,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          is_active: user.is_active
        }
      }
    });
  } catch (error) {
    logError('Register teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Register Teaching Assistant
 * POST /api/vp-academic/teachers/register-ta
 */
async function registerTeachingAssistant(req, res) {
  try {
    const {
      full_name,
      email,
      phone_number,
      password,
      department,
      employee_id
    } = req.body;

    const user = await prisma.user.create({
      data: {
        full_name,
        email,
        phone_number,
        password_hash: password,
        role: 'TEACHER',
        is_active: true
      }
    });

    const teacher = await prisma.teacher.create({
      data: {
        user_id: user.user_id,
        employee_id,
        department,
        degree_level: 'DIPLOMA',
        hire_date: new Date()
      }
    });

    return res.json({
      message: 'Teaching Assistant registered successfully',
      teacher
    });
  } catch (error) {
    logError('Register TA error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View All Teachers
 * GET /api/vp-academic/teachers
 */
async function getAllTeachers(req, res) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    const teachers = await prisma.teacher.findMany({
      skip,
      take: limit,
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            email: true,
            phone_number: true,
            is_active: true
          }
        },
        homeroom_classes: {
          select: {
            class_id: true,
            class_name: true,
            academic_year: true
          }
        },
        class_subjects: {
          select: {
            class_subject_id: true,
            class_id: true,
            subject_id: true,
            credit_hour: true,
            subject: {
              select: {
                subject_id: true,
                subject_name: true,
                subject_code: true
              }
            },
            school_class: {
              select: {
                class_id: true,
                class_name: true
              }
            }
          }
        }
      }
    });

    const total = await prisma.teacher.count();

    return res.json({
      teachers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logError('Get all teachers error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Edit Teacher Details
 * PUT /api/vp-academic/teachers/:id
 */
async function editTeacher(req, res) {
  try {
    const teacherId = parsePositiveInt(req.params.id);
    if (!teacherId) {
      return res.status(400).json({ error: 'Invalid teacher ID.' });
    }
    const {
      full_name,
      email,
      phone_number,
      department,
      degree_level,
      gender,
      age,
      experience_years,
      grade_levels,
      subjects
    } = req.body;

    const existingTeacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: true }
    });
    if (!existingTeacher) {
      return res.status(404).json({ error: 'Teacher not found.' });
    }

    const baseErrors = validateStaffBase({ full_name, email, phone_number, isCreate: false });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail && cleanEmail !== existingTeacher.user.email) {
      const taken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (taken) {
        return res.status(409).json({ error: 'Email already registered.' });
      }
    }

    const cleanGender = gender !== undefined ? (normalizeTrimmedString(gender).toUpperCase() || null) : undefined;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    let parsedAge;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const a = parsePositiveInt(age);
      if (!a || a <= 20 || a > 100) {
        return res.status(400).json({ error: 'Teacher age must be greater than 20 (between 21 and 100).' });
      }
      parsedAge = a;
    }

    let parsedExp;
    if (experience_years !== undefined && experience_years !== null && experience_years !== '') {
      const e = parseNonNegativeInt(experience_years);
      if (e === null || e > 60) {
        return res.status(400).json({ error: 'Experience years must be between 0 and 60.' });
      }
      parsedExp = e;
    }

    const userUpdate = {};
    if (full_name !== undefined) userUpdate.full_name = normalizeTrimmedString(full_name);
    if (cleanEmail !== undefined) userUpdate.email = cleanEmail;
    if (phone_number !== undefined) userUpdate.phone_number = normalizeTrimmedString(phone_number) || null;

    if (Object.keys(userUpdate).length > 0) {
      await prisma.user.update({
        where: { user_id: existingTeacher.user_id },
        data: userUpdate
      });
    }

    const teacher = await prisma.teacher.update({
      where: { teacher_id: teacherId },
      data: {
        ...(department !== undefined && { department: normalizeTrimmedString(department) || null }),
        ...(degree_level !== undefined && { degree_level: normalizeTrimmedString(degree_level).toUpperCase() || null }),
        ...(cleanGender !== undefined && { gender: cleanGender }),
        ...(parsedAge !== undefined && { age: parsedAge }),
        ...(parsedExp !== undefined && { experience_years: parsedExp }),
        ...(Array.isArray(grade_levels) && { grade_levels: grade_levels.map(Number).filter(n => n >= 1 && n <= 12) }),
        ...(Array.isArray(subjects) && { subjects: subjects.map(String).filter(Boolean) }),
      },
      include: { user: { select: { user_id: true, full_name: true, email: true, phone_number: true, is_active: true } } }
    });

    return res.json(teacher);
  } catch (error) {
    logError('Edit teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Teacher to Department
 * PUT /api/vp-academic/teachers/:id/department
 */
async function assignTeacherToDepartment(req, res) {
  try {
    const { id } = req.params;
    const { department } = req.body;

    const teacher = await prisma.teacher.update({
      where: { teacher_id: parseInt(id) },
      data: { department }
    });

    return res.json(teacher);
  } catch (error) {
    logError('Assign teacher to department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Teacher to Classes (Homeroom)
 * PUT /api/vp-academic/teachers/:id/homeroom
 */
async function assignTeacherToHomeroom(req, res) {
  try {
    const teacherId = parsePositiveInt(req.params.id);
    const classId = parsePositiveInt(req.body.class_id);
    if (!teacherId || !classId) {
      return res.status(400).json({ error: 'Valid teacher id and class_id are required' });
    }

    const schoolClass = await prisma.schoolClass.update({
      where: { class_id: classId },
      data: { homeroom_teacher_id: teacherId }
    });

    return res.json(schoolClass);
  } catch (error) {
    logError('Assign homeroom error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Teacher to Subjects
 * PUT /api/vp-academic/teachers/:id/subjects
 */
async function assignTeacherToSubjects(req, res) {
  try {
    const { id } = req.params;
    const { class_subject_ids } = req.body;

    const updates = class_subject_ids.map(class_subject_id =>
      prisma.classSubject.update({
        where: { class_subject_id },
        data: { teacher_id: parseInt(id) }
      })
    );

    await prisma.$transaction(updates);

    return res.json({ message: 'Teacher assigned to subjects successfully' });
  } catch (error) {
    logError('Assign teacher to subjects error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Remove/Transfer Teacher
 * DELETE /api/vp-academic/teachers/:id
 */
async function removeTeacher(req, res) {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    await prisma.user.update({
      where: { user_id: parseInt(id) },
      data: { is_active: false }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Teacher removed: ${reason}`,
        details: { teacher_id: id, reason }
      }
    });

    return res.json({ message: 'Teacher removed successfully' });
  } catch (error) {
    logError('Remove teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Teacher Workload
 * GET /api/vp-academic/teachers/:id/workload
 */
async function getTeacherWorkload(req, res) {
  try {
    const { id } = req.params;

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: parseInt(id) },
      include: {
        school_class: true,
        subject: true
      }
    });

    const schedules = await prisma.classSchedule.findMany({
      where: { teacher_id: parseInt(id) }
    });

    return res.json({
      class_subjects: classSubjects,
      total_periods: schedules.length,
      weekly_periods: schedules.length
    });
  } catch (error) {
    logError('Get teacher workload error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Teacher Performance
 * GET /api/vp-academic/teachers/:id/performance
 */
async function getTeacherPerformance(req, res) {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'Invalid teacher ID' });
    }

    const teacherId = parseInt(id);

    // Check if teacher exists
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId }
    });

    const classSubjectIds = classSubjects.map(cs => cs.class_subject_id);

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject_id: { in: classSubjectIds }
          }
        }
      }
    });

    const averageScore = grades.length > 0
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length
      : 0;

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: { recorded_by: teacherId }
    });

    const peerEvaluations = await prisma.peerEvaluation.findMany({
      where: { evaluatee_id: teacherId },
      include: {
        evaluator: {
          include: {
            user: true
          }
        }
      }
    });

    return res.json({
      teacher_id: teacherId,
      teacher_name: teacher.user?.full_name || 'Unknown',
      average_grade: parseFloat(averageScore.toFixed(2)),
      total_grades_recorded: grades.length,
      attendance_records_count: attendanceRecords.length,
      peer_evaluations: peerEvaluations,
      overall_peer_score: peerEvaluations.length > 0
        ? parseFloat((peerEvaluations.reduce((sum, e) => sum + Number(e.overall_score), 0) / peerEvaluations.length).toFixed(2))
        : 0
    });
  } catch (error) {
    logError('Get teacher performance error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

/**
 * Get All Teachers Performance
 * GET /api/vp-academic/teachers/performance
 */
async function getAllTeachersPerformance(req, res) {
  try {
    const teachers = await prisma.teacher.findMany({
      include: {
        user: true,
        class_subjects: {
          include: {
            subject: true
          }
        }
      }
    });

    const performanceData = await Promise.all(
      teachers.map(async (teacher) => {
        const classSubjectIds = teacher.class_subjects.map(cs => cs.class_subject_id);

        const grades = await prisma.grade.findMany({
          where: {
            submission: {
              assignment: {
                class_subject_id: { in: classSubjectIds }
              }
            }
          }
        });

        const averageScore = grades.length > 0
          ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length
          : 0;

        const passCount = grades.filter(g => Number(g.score) >= 60).length;
        const passRate = grades.length > 0 ? (passCount / grades.length) * 100 : 0;

        const totalStudents = grades.length;

        return {
          teacher_id: teacher.teacher_id,
          teacher_name: teacher.user?.full_name || 'Unknown',
          department: teacher.department || 'Unassigned',
          average_student_grade: parseFloat(averageScore.toFixed(2)),
          pass_rate: parseFloat(passRate.toFixed(2)),
          total_students: totalStudents,
          subjects_taught: teacher.class_subjects.length
        };
      })
    );

    return res.json(performanceData);
  } catch (error) {
    logError('Get all teachers performance error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

// ==================== STUDENT MANAGEMENT ====================

/**
 * Register New Student
 * POST /api/vp-academic/students/register
 */
async function registerStudent(req, res) {
  try {
    const {
      // Personal Information
      first_name,
      middle_name,
      last_name,
      date_of_birth,
      gender,
      nationality,
      religion,
      home_address,
      
      // Contact Information
      email,
      phone_number,
      emergency_contact_name,
      emergency_contact_phone,
      
      // Academic Information
      grade_level,
      department_id,
      admission_date,
      
      // Guardian/Parent Information
      guardian_name,
      relationship,
      guardian_phone,
      guardian_email,
      guardian_password,
      
      // System Settings
      username,
      password,
      send_credentials,
      terms_agreed,
      
      // Legacy fields for compatibility
      full_name,
      student_number,
      current_class_id
    } = req.body;

    // Validate terms agreement
    if (!terms_agreed) {
      return res.status(400).json({ error: 'Terms and conditions must be agreed to' });
    }

    const cleanFirstName = normalizeTrimmedString(first_name) || normalizeTrimmedString(full_name)?.split(' ')[0] || '';
    const cleanLastName = normalizeTrimmedString(last_name) || normalizeTrimmedString(full_name)?.split(' ').slice(1).join(' ') || '';
    const cleanMiddleName = normalizeTrimmedString(middle_name);
    const cleanEmail = normalizeTrimmedString(email)?.toLowerCase();
    const cleanGender = gender ? normalizeTrimmedString(gender).toUpperCase() : null;

    if (!cleanFirstName || cleanFirstName.length < 2) {
      return res.status(400).json({ error: 'Valid student first name (at least 2 characters) is required' });
    }
    if (!cleanLastName || cleanLastName.length < 2) {
      return res.status(400).json({ error: 'Valid student last name (at least 2 characters) is required' });
    }
    if (!cleanEmail || !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Valid student email address is required' });
    }
    const existingStudentEmail = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingStudentEmail) {
      return res.status(400).json({ error: 'A user with this email already exists' });
    }
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Gender must be MALE or FEMALE' });
    }
    if (guardian_email && !validateEmail(normalizeTrimmedString(guardian_email))) {
      return res.status(400).json({ error: 'Guardian email format is invalid' });
    }
    if (grade_level !== undefined && grade_level !== null && grade_level !== '') {
      const parsedGrade = parsePositiveInt(grade_level);
      if (!parsedGrade || parsedGrade < 1 || parsedGrade > 12) {
        return res.status(400).json({ error: 'Grade level must be between 1 and 12' });
      }
    }

    // Validate age (minimum 12 years)
    if (date_of_birth) {
      const birthDate = parseValidDate(date_of_birth);
      if (!birthDate) {
        return res.status(400).json({ error: 'Valid date of birth is required' });
      }
      const minAgeDate = new Date();
      minAgeDate.setFullYear(minAgeDate.getFullYear() - 12);
      if (birthDate > minAgeDate) {
        return res.status(400).json({ error: 'Student must be at least 12 years old' });
      }
    }

    // Auto-assign student to class based on grade level (max 40 per section)
    let assignedClassId = null;
    if (grade_level) {
      // Find all classes for this grade level
      const gradeClasses = await prisma.schoolClass.findMany({
        where: {
          class_name: {
            contains: grade_level.toString()
          }
        },
        include: {
          _count: {
            select: { students: true }
          }
        }
      });

      // Find a class with less than 40 students
      const availableClass = gradeClasses.find(cls => cls._count.students < 40);

      if (availableClass) {
        assignedClassId = availableClass.class_id;
      } else {
        // Create a new section for this grade
        const nextSectionLetter = String.fromCharCode(65 + gradeClasses.length); // A, B, C...
        const newClassName = `Grade ${grade_level}${nextSectionLetter}`;
        
        // Find a teacher for this grade
        const teacher = await prisma.teacher.findFirst({
          where: {
            grade_levels: {
              has: parseInt(grade_level)
            }
          },
          include: {
            user: true
          }
        });

        const newClass = await prisma.schoolClass.create({
          data: {
            class_name: newClassName,
            academic_year: new Date().getFullYear().toString(),
            homeroom_teacher_id: teacher?.teacher_id || null
          }
        });

        assignedClassId = newClass.class_id;
      }
    }

    // Generate username if not provided
    const generatedUsername = username || `${cleanFirstName.toLowerCase()}.${cleanLastName.toLowerCase()}`;
    
    // Generate password if not provided
    const defaultPassword = password || 'Student123!';
    const password_hash = await bcrypt.hash(defaultPassword, 10);

    // Combine name parts for full_name
    const fullName = [cleanFirstName, cleanMiddleName, cleanLastName].filter(Boolean).join(' ');

    // Create user
    const user = await prisma.user.create({
      data: {
        full_name: fullName,
        email: cleanEmail,
        phone_number: normalizeTrimmedString(phone_number) || null,
        password_hash,
        role: 'STUDENT',
        is_active: true
      }
    });

    // Create student record
    const student = await prisma.student.create({
      data: {
        user_id: user.user_id,
        student_number: normalizeTrimmedString(student_number) || `STU${Date.now()}`,
        enrollment_date: admission_date ? new Date(admission_date) : new Date(),
        current_class_id: assignedClassId,
        department_id: department_id ? parsePositiveInt(department_id) : null,
        grade_level: grade_level ? parsePositiveInt(grade_level) : null,
        date_of_birth: date_of_birth ? parseValidDate(date_of_birth) : null,
        gender: cleanGender,
        nationality: normalizeTrimmedString(nationality) || null,
        religion: normalizeTrimmedString(religion) || null,
        home_address: normalizeTrimmedString(home_address) || null,
        emergency_contact_name: normalizeTrimmedString(emergency_contact_name) || null,
        emergency_contact_phone: normalizeTrimmedString(emergency_contact_phone) || null
      }
    });

    // Create parent/guardian record if provided
    if (guardian_name && guardian_email) {
      // Check if parent already exists by email
      const existingParentUser = await prisma.user.findFirst({
        where: {
          email: guardian_email.toLowerCase(),
          role: 'PARENT'
        }
      });

      let parent;

      if (existingParentUser) {
        // Parent exists, get their parent record
        parent = await prisma.parent.findFirst({
          where: { user_id: existingParentUser.user_id }
        });

        // Update parent information if needed
        if (parent) {
          await prisma.parent.update({
            where: { parent_id: parent.parent_id },
            data: {
              relationship,
              address: home_address
            }
          });
        }
      } else {
        // Create new parent user account
        const parentUsername = `${guardian_name.toLowerCase().replace(/\s/g, '.')}@parent`;
        const parentPassword = guardian_password || 'Parent123!';
        const parentPasswordHash = await bcrypt.hash(parentPassword, 10);

        const parentUser = await prisma.user.create({
          data: {
            full_name: guardian_name,
            email: guardian_email.toLowerCase(),
            phone_number: guardian_phone,
            password_hash: parentPasswordHash,
            role: 'PARENT',
            is_active: true
          }
        });

        // Create parent record
        parent = await prisma.parent.create({
          data: {
            user_id: parentUser.user_id,
            relationship,
            address: home_address
          }
        });
      }

      // Link parent to student using StudentParent junction table
      // Check if relationship already exists
      const existingRelationship = await prisma.studentParent.findFirst({
        where: {
          student_id: student.student_id,
          parent_id: parent.parent_id
        }
      });

      if (!existingRelationship) {
        await prisma.studentParent.create({
          data: {
            student_id: student.student_id,
            parent_id: parent.parent_id,
            relationship
          }
        });
      }
    }

    return res.json({
      message: 'Student registered successfully',
      student,
      username: generatedUsername,
      password: defaultPassword
    });
  } catch (error) {
    logError('Register student error:', error);
    
    // Handle specific Prisma errors
    if (error.code === 'P2002') {
      // Unique constraint violation
      if (error.meta?.modelName === 'User') {
        return res.status(409).json({ 
          error: 'Email already exists. Please use a different email address.' 
        });
      }
    }
    
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

/**
 * Get Parent-Student Relationships
 * GET /api/vp-academic/parent-student-relationships
 */
async function getParentStudentRelationships(req, res) {
  try {
    // Get all parents with their students
    const parents = await prisma.parent.findMany({
      include: {
        user: true,
        student_parents: {
          include: {
            student: {
              include: {
                user: true,
                current_class: true
              }
            }
          }
        }
      }
    });

    // Transform the data to show parent with all their students
    const relationships = parents.map(parent => ({
      parent_id: parent.parent_id,
      parent_name: parent.user.full_name,
      parent_email: parent.user.email,
      parent_phone: parent.user.phone_number,
      relationship: parent.relationship,
      address: parent.address,
      students: parent.student_parents.map(sp => ({
        student_id: sp.student.student_id,
        student_name: sp.student.user.full_name,
        student_email: sp.student.user.email,
        student_number: sp.student.student_number,
        grade: sp.student.current_class?.class_name || 'Not assigned',
        relationship_to_parent: sp.relationship,
        linked_at: sp.linked_at
      }))
    }));

    return res.json(relationships);
  } catch (error) {
    logError('Get parent-student relationships error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Bulk Import Students
 * POST /api/vp-academic/students/bulk-import
 */
async function bulkImportStudents(req, res) {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'Provide at least one student record to import' });
    }

    const createdStudents = [];
    const errors = [];
    for (let idx = 0; idx < students.length; idx++) {
      const studentData = students[idx] || {};
      const cleanName = normalizeTrimmedString(studentData.full_name);
      const cleanEmail = normalizeTrimmedString(studentData.email)?.toLowerCase();
      const cleanGender = studentData.gender ? normalizeTrimmedString(studentData.gender).toUpperCase() : null;

      if (!cleanName || cleanName.length < 3 || !cleanEmail || !validateEmail(cleanEmail)) {
        errors.push(`Row ${idx + 1}: valid full_name and email are required`);
        continue;
      }
      if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
        errors.push(`Row ${idx + 1}: gender must be MALE or FEMALE`);
        continue;
      }
      const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (existing) {
        errors.push(`Row ${idx + 1}: email ${cleanEmail} already exists`);
        continue;
      }

      const rawPassword = studentData.password || generateStrongPassword();
      const passwordHash = await bcrypt.hash(rawPassword, 10);

      const user = await prisma.user.create({
        data: {
          full_name: cleanName,
          email: cleanEmail,
          phone_number: normalizeTrimmedString(studentData.phone_number) || null,
          password_hash: passwordHash,
          role: 'STUDENT',
          is_active: true
        }
      });

      const student = await prisma.student.create({
        data: {
          user_id: user.user_id,
          student_number: normalizeTrimmedString(studentData.student_number) || `STU${Date.now()}${idx}`,
          enrollment_date: new Date(),
          current_class_id: studentData.class_id ? parsePositiveInt(studentData.class_id) : null,
          grade_level: studentData.grade_level ? parsePositiveInt(studentData.grade_level) : null,
          date_of_birth: studentData.date_of_birth ? parseValidDate(studentData.date_of_birth) : null,
          gender: cleanGender
        }
      });

      createdStudents.push(student);
    }

    if (createdStudents.length === 0 && errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    return res.json({
      message: 'Bulk import completed',
      count: createdStudents.length,
      students: createdStudents,
      errors
    });
  } catch (error) {
    logError('Bulk import students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Student to Class
 * PUT /api/vp-academic/students/:id/class
 */
async function assignStudentToClass(req, res) {
  try {
    const { id } = req.params;
    const { class_id } = req.body;

    const student = await prisma.student.update({
      where: { student_id: parseInt(id) },
      data: { current_class_id: parseInt(class_id) }
    });

    return res.json(student);
  } catch (error) {
    logError('Assign student to class error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Available Grade Levels and Departments
 * GET /api/vp-academic/students/academic-options
 */
async function getAcademicOptions(req, res) {
  try {
    // Fetch all classes to extract grade levels
    const classes = await prisma.schoolClass.findMany({
      select: {
        class_name: true,
        academic_year: true
      },
      orderBy: {
        class_name: 'asc'
      }
    });

    // Fetch all departments
    const departments = await prisma.department.findMany({
      where: { is_active: true },
      select: {
        department_id: true,
        name: true,
        code: true
      },
      orderBy: {
        name: 'asc'
      }
    });

    // Extract unique grade levels (e.g., "Grade 9", "Grade 10")
    const gradeLevels = new Set();

    classes.forEach(cls => {
      const className = cls.class_name;
      // Extract grade level (e.g., "Grade 9" from "Grade 9A")
      const gradeMatch = className.match(/Grade\s+(\d+)/i);
      if (gradeMatch) {
        gradeLevels.add(gradeMatch[1]);
      }
    });

    // Convert to sorted arrays
    const sortedGradeLevels = Array.from(gradeLevels).sort((a, b) => parseInt(a) - parseInt(b));

    return res.json({
      grade_levels: sortedGradeLevels,
      departments: departments,
      classes: classes
    });
  } catch (error) {
    logError('Get academic options error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View All Students
 * GET /api/vp-academic/students
 */
async function getAllStudents(req, res) {
  try {
    const { grade_level } = req.query;

    // Build where clause for grade level filtering
    const whereClause = {};
    if (grade_level) {
      // Filter by grade level extracted from class_name (e.g., "Grade 9", "9A", "Grade 10")
      whereClause.current_class = {
        class_name: {
          contains: grade_level.toString(),
          mode: 'insensitive'
        }
      };
    }

    const students = await prisma.student.findMany({
      where: whereClause,
      include: {
        user: true,
        current_class: true,
        student_parents: {
          include: {
            parent: {
              include: {
                user: true
              }
            }
          }
        }
      },
      orderBy: {
        user: {
          full_name: 'asc'
        }
      }
    });

    // Group students by class
    const groupedStudents = students.reduce((acc, student) => {
      const className = student.current_class?.class_name || 'Unassigned';
      if (!acc[className]) {
        acc[className] = [];
      }
      acc[className].push(student);
      return acc;
    }, {});

    return res.json({
      grouped: groupedStudents,
      all: students
    });
  } catch (error) {
    logError('Get all students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Edit Student Details
 * PUT /api/vp-academic/students/:id
 */
async function editStudent(req, res) {
  try {
    const studentId = parsePositiveInt(req.params.id);
    if (!studentId) {
      return res.status(400).json({ error: 'Valid student id is required' });
    }

    const existing = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: true }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const { full_name, email, phone_number, class_id, gender } = req.body;
    const cleanName = full_name !== undefined ? normalizeTrimmedString(full_name) : existing.user.full_name;
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email)?.toLowerCase() : existing.user.email;
    const cleanGender = gender !== undefined ? (gender ? normalizeTrimmedString(gender).toUpperCase() : null) : existing.gender;

    if (!cleanName || cleanName.length < 3) {
      return res.status(400).json({ error: 'Full name must be at least 3 characters' });
    }
    if (!cleanEmail || !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    if (cleanEmail !== existing.user.email) {
      const dup = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (dup && dup.user_id !== existing.user_id) {
        return res.status(400).json({ error: 'Another user already uses this email address' });
      }
    }
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Gender must be MALE or FEMALE' });
    }

    await prisma.user.update({
      where: { user_id: existing.user_id },
      data: {
        full_name: cleanName,
        email: cleanEmail,
        phone_number: phone_number !== undefined ? (normalizeTrimmedString(phone_number) || null) : existing.user.phone_number
      }
    });

    const parsedClassId = class_id === undefined ? existing.current_class_id : (class_id ? parsePositiveInt(class_id) : null);
    const student = await prisma.student.update({
      where: { student_id: studentId },
      data: {
        current_class_id: parsedClassId,
        gender: cleanGender
      }
    });

    return res.json(student);
  } catch (error) {
    logError('Edit student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Promote Students
 * POST /api/vp-academic/students/promote
 */
async function promoteStudents(req, res) {
  try {
    const { from_grade, to_grade, academic_year } = req.body;
    const fromGradeNum = parsePositiveInt(from_grade);
    const toGradeNum = parsePositiveInt(to_grade);
    if (!fromGradeNum || !toGradeNum || fromGradeNum > 12 || toGradeNum > 12) {
      return res.status(400).json({ error: 'Valid from_grade and to_grade (1-12) are required' });
    }
    if (fromGradeNum === toGradeNum) {
      return res.status(400).json({ error: 'Source and target grade levels must be different' });
    }

    const students = await prisma.student.findMany({
      where: {
        current_class: {
          class_name: { contains: from_grade.toString() }
        }
      },
      include: {
        current_class: true
      }
    });

    const targetClasses = await prisma.schoolClass.findMany({
      where: {
        class_name: { contains: to_grade.toString() },
        academic_year
      }
    });

    const promoted = [];
    for (const student of students) {
      const targetClass = targetClasses.find(c => 
        c.class_name.replace(/\d+/, to_grade.toString()) === 
        student.current_class.class_name.replace(/\d+/, to_grade.toString())
      );

      if (targetClass) {
        const updated = await prisma.student.update({
          where: { student_id: student.student_id },
          data: { current_class_id: targetClass.class_id }
        });
        promoted.push(updated);
      }
    }

    return res.json({
      message: 'Students promoted successfully',
      count: promoted.length,
      students: promoted
    });
  } catch (error) {
    logError('Promote students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Transfer Student
 * PUT /api/vp-academic/students/:id/transfer
 */
async function transferStudent(req, res) {
  try {
    const { id } = req.params;
    const { new_class_id, reason, transfer_date } = req.body;

    const student = await prisma.student.update({
      where: { student_id: parseInt(id) },
      data: { current_class_id: parseInt(new_class_id) }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Student transferred: ${reason}`,
        details: { student_id: id, new_class_id, reason, transfer_date }
      }
    });

    return res.json(student);
  } catch (error) {
    logError('Transfer student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Archive Student
 * PUT /api/vp-academic/students/:id/archive
 */
async function archiveStudent(req, res) {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    await prisma.user.update({
      where: { user_id: parseInt(id) },
      data: { is_active: false }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Student archived: ${reason}`,
        details: { student_id: id, reason }
      }
    });

    return res.json({ message: 'Student archived successfully' });
  } catch (error) {
    logError('Archive student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Student
 * DELETE /api/vp-academic/students/:id
 */
async function deleteStudent(req, res) {
  try {
    const { id } = req.params;

    // Get all parent IDs associated with this student before deletion
    const studentParents = await prisma.studentParent.findMany({
      where: { student_id: parseInt(id) },
      select: { parent_id: true }
    });

    const parentIds = studentParents.map(sp => sp.parent_id);

    // Delete student (this will cascade delete StudentParent relationships)
    await prisma.student.delete({
      where: { student_id: parseInt(id) }
    });

    // Delete parent records if they have no other students linked
    for (const parentId of parentIds) {
      const remainingStudentParents = await prisma.studentParent.findMany({
        where: { parent_id: parentId }
      });

      if (remainingStudentParents.length === 0) {
        // Parent has no other students, delete the parent record
        const parent = await prisma.parent.findUnique({
          where: { parent_id: parentId },
          select: { user_id: true }
        });

        if (parent) {
          // Delete parent (this will cascade delete Parent record and User via onDelete: Cascade)
          await prisma.parent.delete({
            where: { parent_id: parentId }
          });
        }
      }
    }

    return res.json({ message: 'Student and associated parents deleted successfully' });
  } catch (error) {
    logError('Delete student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Student Academic History
 * GET /api/vp-academic/students/:id/history
 */
async function getStudentHistory(req, res) {
  try {
    const { id } = req.params;

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(id)
        }
      },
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

    const attendance = await prisma.attendanceRecord.findMany({
      where: { student_id: parseInt(id) },
      orderBy: { date: 'desc' }
    });

    const transcripts = await prisma.transcript.findMany({
      where: { student_id: parseInt(id) }
    });

    return res.json({
      grades,
      attendance,
      transcripts
    });
  } catch (error) {
    logError('Get student history error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== EXAMINATION & ASSESSMENT MANAGEMENT ====================

/**
 * Get All Exams
 * GET /api/vp-academic/exams
 */
async function getAllExams(req, res) {
  try {
    const exams = await prisma.exam.findMany({
      include: {
        class_subject: {
          include: {
            school_class: {
              select: {
                class_name: true,
                class_id: true
              }
            },
            subject: {
              select: {
                subject_name: true,
                subject_code: true
              }
            }
          }
        },
        creator: {
          select: {
            full_name: true
          }
        },
        exam_results: true,
        exam_invigilators: {
          include: {
            teacher: {
              include: {
                user: {
                  select: {
                    full_name: true
                  }
                }
              }
            }
          }
        }
      },
      orderBy: { exam_date: 'desc' }
    });

    // Process exams with enhanced data
    const processedExams = exams.map(exam => {
      const className = exam.class_subject.school_class.class_name;
      const gradeLevel = className.match(/\d+/)?.[0] || 'Unknown';

      // Calculate exam statistics
      const totalStudents = exam.exam_results.length;
      const averageScore = totalStudents > 0
        ? exam.exam_results.reduce((sum, r) => sum + Number(r.score), 0) / totalStudents
        : 0;
      const passRate = totalStudents > 0
        ? (exam.exam_results.filter(r => Number(r.score) >= 50).length / totalStudents) * 100
        : 0;

      return {
        exam_id: exam.exam_id,
        title: exam.title,
        subject: exam.class_subject.subject.subject_name,
        subject_code: exam.class_subject.subject.subject_code,
        subject_department: exam.class_subject.subject.department,
        class: className,
        class_id: exam.class_subject.school_class.class_id,
        grade_level: gradeLevel,
        exam_type: exam.exam_type,
        exam_date: exam.exam_date,
        exam_time: exam.exam_time,
        duration_minutes: exam.duration_minutes,
        total_marks: Number(exam.total_marks),
        status: exam.status,
        room: exam.room,
        coordinator: exam.coordinator,
        created_by: exam.creator?.full_name || 'Unknown',
        created_at: exam.created_at,
        approved_at: exam.approved_at,
        invigilators: exam.exam_invigilators.map(inv => inv.teacher.user.full_name),
        statistics: {
          total_students: totalStudents,
          average_score: parseFloat(averageScore.toFixed(2)),
          pass_rate: parseFloat(passRate.toFixed(1))
        }
      };
    });

    // Organize exams by class level for table display
    const examsByClassLevel = {};
    processedExams.forEach(exam => {
      if (!examsByClassLevel[exam.grade_level]) {
        examsByClassLevel[exam.grade_level] = {
          grade_level: exam.grade_level,
          total_exams: 0,
          completed_exams: 0,
          pending_exams: 0,
          exams: []
        };
      }

      examsByClassLevel[exam.grade_level].exams.push(exam);
      examsByClassLevel[exam.grade_level].total_exams++;
      
      if (exam.status === 'COMPLETED') {
        examsByClassLevel[exam.grade_level].completed_exams++;
      } else if (exam.status === 'PENDING' || exam.status === 'DRAFT' || exam.status === 'PENDING_APPROVAL') {
        examsByClassLevel[exam.grade_level].pending_exams++;
      }
    });

    // Convert to array and sort by grade level
    const classLevelsArray = Object.values(examsByClassLevel).sort((a, b) => {
      const gradeA = parseInt(a.grade_level) || 0;
      const gradeB = parseInt(b.grade_level) || 0;
      return gradeA - gradeB;
    });

    return res.json({
      // Primary response - exams as array for backward compatibility
      exams: processedExams,
      
      // Additional structure for table display by class level
      class_levels: classLevelsArray,
      total_exams: processedExams.length
    });
  } catch (error) {
    logError('Get all exams error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

/**
 * Check if two time windows [startMinA, startMinA + durA) and [startMinB, startMinB + durB) overlap.
 */
function examTimesOverlap(startA, durA, startB, durB) {
  if (startA === null || startB === null) return true;
  return startA < startB + durB && startB < startA + durA;
}

function getExamTimeMinutes(examTime) {
  if (!examTime) return 9 * 60;
  const d = new Date(examTime);
  if (Number.isNaN(d.getTime())) return 9 * 60;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Detect class, room, or invigilator overlap on the same exam date.
 */
async function checkExamConflicts({ classId, className, parsedDate, startMin, duration, cleanRoom, invigilatorIds, excludeExamId = null }) {
  const sameDayExams = await prisma.exam.findMany({
    where: {
      exam_date: parsedDate,
      ...(excludeExamId ? { exam_id: { not: excludeExamId } } : {})
    },
    include: { class_subject: { include: { school_class: true, subject: true } }, exam_invigilators: true }
  });

  for (const existing of sameDayExams) {
    const exStartMin = getExamTimeMinutes(existing.exam_time);
    if (!examTimesOverlap(startMin, duration, exStartMin, existing.duration_minutes)) continue;

    if (classId && existing.class_subject.class_id === classId) {
      return `Schedule conflict: ${className || existing.class_subject.school_class.class_name} already has "${existing.title}" at an overlapping time on ${parsedDate.toISOString().split('T')[0]}.`;
    }
    if (cleanRoom && existing.room && existing.room.toLowerCase() === cleanRoom.toLowerCase()) {
      return `Room conflict: "${cleanRoom}" is already booked for "${existing.title}" at an overlapping time.`;
    }
    if (Array.isArray(invigilatorIds) && invigilatorIds.length > 0) {
      const normalizedIds = invigilatorIds.map(Number);
      const conflictTeacher = existing.exam_invigilators.find((inv) =>
        normalizedIds.includes(inv.teacher_id)
      );
      if (conflictTeacher) {
        return `Invigilator conflict: selected teacher is already assigned to "${existing.title}" at an overlapping time.`;
      }
    }
  }
  return null;
}

/**
 * Create Examination Schedule (Manual) with conflict checking
 * POST /api/vp-academic/exams
 */
async function createExamSchedule(req, res) {
  try {
    const {
      class_subject_id,
      title,
      exam_type,
      exam_date,
      exam_time,
      duration_minutes,
      total_marks,
      room,
      coordinator,
      invigilator_ids
    } = req.body;

    const classSubjectId = parsePositiveInt(class_subject_id);
    const cleanTitle = normalizeTrimmedString(title);
    const cleanType = normalizeTrimmedString(exam_type).toUpperCase();
    const parsedDate = parseValidDate(exam_date);
    const duration = parsePositiveInt(duration_minutes);
    const marks = Number(total_marks);
    const cleanRoom = normalizeTrimmedString(room) || null;
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];

    if (!classSubjectId) {
      return res.status(400).json({ error: 'Valid class_subject_id is required.' });
    }
    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Exam title must be between 3 and 200 characters.' });
    }
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'Valid exam_date is required.' });
    }
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }

    const classSubject = await prisma.classSubject.findUnique({
      where: { class_subject_id: classSubjectId },
      include: { school_class: true, subject: true }
    });
    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject assignment not found.' });
    }

    let examTimeDate = null;
    let newStartMin = 9 * 60;
    if (exam_time) {
      const parsedMin = parseTimeToMinutes(exam_time);
      if (parsedMin === null) {
        return res.status(400).json({ error: 'Exam time must be in HH:MM format.' });
      }
      newStartMin = parsedMin;
      const d = new Date();
      d.setHours(Math.floor(parsedMin / 60), parsedMin % 60, 0, 0);
      examTimeDate = d;
    }

    const conflictMsg = await checkExamConflicts({
      classId: classSubject.class_id,
      className: classSubject.school_class.class_name,
      parsedDate,
      startMin: newStartMin,
      duration,
      cleanRoom,
      invigilatorIds: invigilator_ids
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    const vpId = await getVPAcademicId(req);
    const exam = await prisma.$transaction(async (tx) => {
      const created = await tx.exam.create({
        data: {
          class_subject_id: classSubjectId,
          title: cleanTitle,
          exam_type: cleanType,
          exam_date: parsedDate,
          exam_time: examTimeDate,
          duration_minutes: duration,
          total_marks: marks,
          room: cleanRoom,
          coordinator: normalizeTrimmedString(coordinator) || 'VP Academic (Manual)',
          created_by: vpId,
          status: 'DRAFT'
        }
      });

      if (Array.isArray(invigilator_ids) && invigilator_ids.length > 0) {
        const cleanIds = [...new Set(invigilator_ids.map(Number).filter(n => Number.isInteger(n) && n > 0))];
        if (cleanIds.length > 0) {
          await tx.examInvigilator.createMany({
            data: cleanIds.map((teacher_id) => ({ exam_id: created.exam_id, teacher_id })),
            skipDuplicates: true
          });
        }
      }

      return created;
    });

    return res.status(201).json(exam);
  } catch (error) {
    logError('Create exam schedule error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Automatic Conflict-Free Exam Scheduler
 * POST /api/vp-academic/exams/auto-schedule
 */
async function autoScheduleExams(req, res) {
  try {
    const {
      title_prefix,
      exam_type = 'MIDTERM',
      start_date,
      end_date,
      first_slot_time = '09:00',
      second_slot_time = '13:30',
      slots_per_day = 2,
      duration_minutes = 90,
      total_marks = 100,
      rooms = ['Hall A', 'Hall B', 'Room 101', 'Room 102', 'Room 201'],
      class_ids,
      assign_invigilators = true,
      auto_approve = false
    } = req.body;

    const cleanType = normalizeTrimmedString(exam_type).toUpperCase();
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }

    const startDate = parseValidDate(start_date);
    const endDate = parseValidDate(end_date);
    if (!startDate || !endDate || endDate < startDate) {
      return res.status(400).json({ error: 'Valid start_date and end_date (end_date >= start_date) are required.' });
    }

    const duration = parsePositiveInt(duration_minutes);
    const marks = Number(total_marks);
    const slotsCount = Number(slots_per_day) === 1 ? 1 : 2;
    const slot1Min = parseTimeToMinutes(first_slot_time);
    const slot2Min = parseTimeToMinutes(second_slot_time);
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }
    if (slot1Min === null || (slotsCount === 2 && slot2Min === null)) {
      return res.status(400).json({ error: 'Slot times must be in HH:MM format.' });
    }

    const roomList = Array.isArray(rooms)
      ? rooms.map(r => String(r).trim()).filter(Boolean)
      : String(rooms || '').split(',').map(s => s.trim()).filter(Boolean);
    if (roomList.length === 0) {
      return res.status(400).json({ error: 'At least one exam room is required.' });
    }

    const classFilterIds = Array.isArray(class_ids) && class_ids.length > 0
      ? class_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
      : null;

    const [classSubjects, existingExams, teachers] = await Promise.all([
      prisma.classSubject.findMany({
        where: classFilterIds ? { class_id: { in: classFilterIds } } : undefined,
        include: { school_class: true, subject: true },
        orderBy: [{ class_id: 'asc' }, { subject_id: 'asc' }]
      }),
      prisma.exam.findMany({
        where: { exam_date: { gte: startDate, lte: endDate } },
        include: { class_subject: true, exam_invigilators: true }
      }),
      prisma.teacher.findMany({
        where: { user: { is_active: true } },
        include: { user: { select: { full_name: true } } }
      })
    ]);

    if (classSubjects.length === 0) {
      return res.status(400).json({ error: 'No class subjects found to schedule.' });
    }

    // Build weekday dates (UTC-safe) between startDate and endDate
    const examDates = [];
    for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.getUTCDay();
      if (day !== 0 && day !== 6) {
        examDates.push(d.toISOString().split('T')[0]);
      }
    }
    if (examDates.length === 0) {
      return res.status(400).json({ error: 'No weekdays (Mon-Fri) exist inside the selected date range.' });
    }

    const slotTimes = slotsCount === 1 ? [slot1Min] : [slot1Min, slot2Min];

    // Seed busy lookup from existing exams so auto-scheduler never collides
    const busyList = existingExams.map((ex) => ({
      dateStr: new Date(ex.exam_date).toISOString().split('T')[0],
      startMin: getExamTimeMinutes(ex.exam_time),
      duration: ex.duration_minutes,
      classId: ex.class_subject.class_id,
      room: ex.room ? ex.room.toLowerCase() : null,
      teacherIds: ex.exam_invigilators.map((i) => i.teacher_id),
    }));

    const vpId = await getVPAcademicId(req);
    const cleanPrefix = normalizeTrimmedString(title_prefix) || cleanType;
    const toCreate = [];
    const skipped = [];

    for (const cs of classSubjects) {
      let placed = false;

      outer: for (const dateStr of examDates) {
        for (const startMin of slotTimes) {
          // Check class availability
          const classBusy = busyList.some(
            (b) => b.dateStr === dateStr && b.classId === cs.class_id && examTimesOverlap(startMin, duration, b.startMin, b.duration)
          );
          if (classBusy) continue;

          // Find free room
          const freeRoom = roomList.find((rm) =>
            !busyList.some(
              (b) => b.dateStr === dateStr && b.room === rm.toLowerCase() && examTimesOverlap(startMin, duration, b.startMin, b.duration)
            )
          );
          if (!freeRoom) continue;

          // Find free invigilator (prefer someone NOT teaching this class_subject)
          let pickedTeacher = null;
          if (assign_invigilators && teachers.length > 0) {
            const candidates = teachers.filter((t) =>
              !busyList.some(
                (b) => b.dateStr === dateStr && b.teacherIds.includes(t.teacher_id) && examTimesOverlap(startMin, duration, b.startMin, b.duration)
              )
            );
            pickedTeacher = candidates.find((t) => t.teacher_id !== cs.teacher_id) || candidates[0] || null;
          }

          const examTimeObj = new Date();
          examTimeObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);

          toCreate.push({
            class_subject_id: cs.class_subject_id,
            title: `${cleanPrefix} - ${cs.subject.subject_name} (${cs.school_class.class_name})`,
            exam_type: cleanType,
            exam_date: new Date(dateStr),
            exam_time: examTimeObj,
            duration_minutes: duration,
            total_marks: marks,
            room: freeRoom,
            coordinator: 'Auto Exam Scheduler (VP Academic)',
            created_by: vpId,
            approved_by: auto_approve ? vpId : null,
            approved_at: auto_approve ? new Date() : null,
            status: auto_approve ? 'APPROVED' : 'DRAFT',
            invigilator_teacher_id: pickedTeacher?.teacher_id || null,
          });

          busyList.push({
            dateStr,
            startMin,
            duration,
            classId: cs.class_id,
            room: freeRoom.toLowerCase(),
            teacherIds: pickedTeacher ? [pickedTeacher.teacher_id] : [],
          });

          placed = true;
          break outer;
        }
      }

      if (!placed) {
        skipped.push(`${cs.school_class.class_name} - ${cs.subject.subject_name} (insufficient conflict-free slots/rooms)`);
      }
    }

    if (toCreate.length === 0) {
      return res.status(409).json({
        error: 'Could not schedule any exams cleanly in this date range without conflicts. Try expanding dates or adding more rooms.',
        skipped
      });
    }

    const createdExams = await prisma.$transaction(async (tx) => {
      const examPayloads = toCreate.map(({ invigilator_teacher_id, ...examData }) => examData);
      const inserted = await tx.exam.createManyAndReturn({ data: examPayloads });

      const invigilatorLinks = [];
      for (let i = 0; i < inserted.length; i++) {
        const teacherId = toCreate[i]?.invigilator_teacher_id;
        if (teacherId) {
          invigilatorLinks.push({ exam_id: inserted[i].exam_id, teacher_id: teacherId });
        }
      }
      if (invigilatorLinks.length > 0) {
        await tx.examInvigilator.createMany({ data: invigilatorLinks, skipDuplicates: true });
      }
      return inserted;
    }, { timeout: 30000 });

    return res.status(201).json({
      message: `Scheduled ${createdExams.length} exam(s) cleanly.${skipped.length > 0 ? ` ${skipped.length} skipped due to slot capacity.` : ''}`,
      scheduled_count: createdExams.length,
      skipped_count: skipped.length,
      skipped,
      exams: createdExams
    });
  } catch (error) {
    logError('Auto schedule exams error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Exam
 * DELETE /api/vp-academic/exams/:exam_id
 */
/**
 * Update Examination Schedule (with validation & conflict detection)
 * PUT /api/vp-academic/exams/:id
 */
async function updateExamSchedule(req, res) {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam id is required.' });
    }

    const existingExam = await prisma.exam.findUnique({
      where: { exam_id: examId },
      include: { class_subject: { include: { school_class: true } }, exam_invigilators: true }
    });
    if (!existingExam) {
      return res.status(404).json({ error: 'Exam not found.' });
    }

    const { title, exam_date, exam_time, duration_minutes, total_marks, room, exam_type } = req.body;
    const cleanTitle = title !== undefined ? normalizeTrimmedString(title) : existingExam.title;
    const parsedDate = exam_date !== undefined ? parseValidDate(exam_date) : existingExam.exam_date;
    const duration = duration_minutes !== undefined ? parsePositiveInt(duration_minutes) : existingExam.duration_minutes;
    const marks = total_marks !== undefined ? Number(total_marks) : existingExam.total_marks;
    const cleanRoom = room !== undefined ? (normalizeTrimmedString(room) || null) : existingExam.room;
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];
    const cleanType = exam_type !== undefined ? normalizeTrimmedString(exam_type).toUpperCase() : existingExam.exam_type;

    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Exam title must be between 3 and 200 characters.' });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'Valid exam_date is required.' });
    }
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }

    let examTimeDate = existingExam.exam_time;
    let startMin = getExamTimeMinutes(existingExam.exam_time);
    if (exam_time !== undefined && exam_time !== null && exam_time !== '') {
      const parsedMin = parseTimeToMinutes(exam_time);
      if (parsedMin === null) {
        return res.status(400).json({ error: 'Exam time must be in HH:MM format.' });
      }
      startMin = parsedMin;
      const d = new Date();
      d.setHours(Math.floor(parsedMin / 60), parsedMin % 60, 0, 0);
      examTimeDate = d;
    }

    const conflictMsg = await checkExamConflicts({
      classId: existingExam.class_subject?.class_id,
      className: existingExam.class_subject?.school_class?.class_name,
      parsedDate,
      startMin,
      duration,
      cleanRoom,
      invigilatorIds: existingExam.exam_invigilators.map((i) => i.teacher_id),
      excludeExamId: examId
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    const updated = await prisma.exam.update({
      where: { exam_id: examId },
      data: {
        title: cleanTitle,
        exam_type: cleanType,
        exam_date: parsedDate,
        exam_time: examTimeDate,
        duration_minutes: duration,
        total_marks: marks,
        room: cleanRoom
      }
    });

    return res.json(updated);
  } catch (error) {
    logError('Update exam schedule error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

async function deleteExam(req, res) {
  try {
    const examId = parsePositiveInt(req.params.exam_id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam_id is required' });
    }

    // Check if exam exists
    const exam = await prisma.exam.findUnique({
      where: { exam_id: examId }
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Delete exam (cascade will handle related records)
    await prisma.exam.delete({
      where: { exam_id: examId }
    });

    return res.json({ message: 'Exam deleted successfully' });
  } catch (error) {
    logError('Delete exam error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Invigilators
 * POST /api/vp-academic/exams/:exam_id/invigilators
 */
async function assignInvigilators(req, res) {
  try {
    const examId = parsePositiveInt(req.params.exam_id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam_id is required' });
    }

    const exam = await prisma.exam.findUnique({ where: { exam_id: examId } });
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const { teacher_ids } = req.body;
    if (!Array.isArray(teacher_ids) || teacher_ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one teacher to assign as invigilator' });
    }

    const cleanIds = [...new Set(teacher_ids.map(parsePositiveInt).filter(Boolean))];
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'Valid teacher_ids are required' });
    }

    const conflictMsg = await checkExamConflicts({
      classId: null,
      className: null,
      parsedDate: exam.exam_date,
      startMin: getExamTimeMinutes(exam.exam_time),
      duration: exam.duration_minutes,
      cleanRoom: null,
      invigilatorIds: cleanIds,
      excludeExamId: examId
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    await prisma.examInvigilator.createMany({
      data: cleanIds.map((teacher_id) => ({ exam_id: examId, teacher_id })),
      skipDuplicates: true
    });

    return res.json({ message: 'Invigilators assigned successfully' });
  } catch (error) {
    logError('Assign invigilators error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve Exam Papers
 * PUT /api/vp-academic/exams/:id/approve
 */
async function approveExamPaper(req, res) {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam id is required' });
    }

    const existing = await prisma.exam.findUnique({ where: { exam_id: examId } });
    if (!existing) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const exam = await prisma.exam.update({
      where: { exam_id: examId },
      data: {
        approved_by: await getVPAcademicId(req),
        approved_at: new Date(),
        status: 'APPROVED'
      }
    });

    return res.json(exam);
  } catch (error) {
    logError('Approve exam paper error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Exam Results
 * GET /api/vp-academic/exams/:id/results
 */
async function getExamResults(req, res) {
  try {
    const { id } = req.params;

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) },
      include: {
        student: {
          include: {
            user: true,
            current_class: true
          }
        }
      }
    });

    return res.json(results);
  } catch (error) {
    logError('Get exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Analyze Exam Performance
 * GET /api/vp-academic/exams/:id/analysis
 */
async function analyzeExamPerformance(req, res) {
  try {
    const { id } = req.params;

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) }
    });

    const scores = results.map(r => Number(r.score));
    const average = scores.length > 0 
      ? scores.reduce((sum, s) => sum + s, 0) / scores.length 
      : 0;
    const highest = Math.max(...scores, 0);
    const lowest = Math.min(...scores, 0);
    const passCount = scores.filter(s => s >= 50).length;
    const passRate = scores.length > 0 ? (passCount / scores.length) * 100 : 0;

    const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    scores.forEach(score => {
      if (score >= 90) gradeDistribution.A++;
      else if (score >= 80) gradeDistribution.B++;
      else if (score >= 70) gradeDistribution.C++;
      else if (score >= 60) gradeDistribution.D++;
      else gradeDistribution.F++;
    });

    return res.json({
      average: average.toFixed(2),
      highest,
      lowest,
      pass_rate: passRate.toFixed(1),
      grade_distribution: gradeDistribution,
      total_students: scores.length
    });
  } catch (error) {
    logError('Analyze exam performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Generate National Exam Results
 * POST /api/vp-academic/exams/national-results
 */
async function generateNationalExamResults(req, res) {
  try {
    const { exam_type, grade_level, results } = req.body;

    if (!Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ error: 'results must be a non-empty array.' });
    }

    const created = await prisma.examResult.createMany({
      data: results.map(r => ({
        exam_id: r.exam_id,
        student_id: r.student_id,
        score: r.score,
        letter_grade: r.letter_grade
      }))
    });

    return res.json({
      message: 'National exam results generated',
      count: created.count
    });
  } catch (error) {
    logError('Generate national exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Compare Results to Previous Years
 * GET /api/vp-academic/exams/comparison
 */
async function compareExamResults(req, res) {
  try {
    // Get all grades for trend analysis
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

    // Get attendance records
    const attendanceRecords = await prisma.attendanceRecord.findMany();

    // Group by month for trend data
    const monthlyData = {};
    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Initialize last 6 months
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${months[date.getMonth()]} ${date.getFullYear()}`;
      monthlyData[key] = {
        period: key,
        grades: [],
        attendanceRecords: []
      };
    }

    // Populate data
    grades.forEach(g => {
      const gradeDate = new Date(g.graded_at);
      const key = `${months[gradeDate.getMonth()]} ${gradeDate.getFullYear()}`;
      if (monthlyData[key]) {
        monthlyData[key].grades.push(Number(g.score));
      }
    });

    attendanceRecords.forEach(ar => {
      const attendanceDate = new Date(ar.date);
      const key = `${months[attendanceDate.getMonth()]} ${attendanceDate.getFullYear()}`;
      if (monthlyData[key]) {
        monthlyData[key].attendanceRecords.push(ar);
      }
    });

    // Calculate averages
    const trendData = Object.values(monthlyData).map(data => {
      const avgGrade = data.grades.length > 0
        ? data.grades.reduce((sum, g) => sum + g, 0) / data.grades.length
        : 0;

      const presentCount = data.attendanceRecords.filter(r => r.status === 'PRESENT').length;
      const attendanceRate = data.attendanceRecords.length > 0
        ? (presentCount / data.attendanceRecords.length) * 100
        : 0;

      return {
        period: data.period,
        average_grade: parseFloat(avgGrade.toFixed(2)),
        attendance_rate: parseFloat(attendanceRate.toFixed(2))
      };
    });

    return res.json(trendData);
  } catch (error) {
    logError('Compare exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Export Exam Results
 * GET /api/vp-academic/exams/export
 */
async function exportExamResults(req, res) {
  try {
    const { exam_id, format } = req.query;

    const results = await prisma.examResult.findMany({
      where: exam_id ? { exam_id: parseInt(exam_id) } : {},
      include: {
        student: {
          include: {
            user: true,
            current_class: true
          }
        },
        exam: {
          include: {
            class_subject: {
              include: {
                subject: true
              }
            }
          }
        }
      }
    });

    return res.json({
      message: 'Exam results export',
      data: results,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== ACADEMIC MONITORING & REPORTING ====================

/**
 * Get Reports Overview
 * GET /api/vp-academic/reports
 */
async function getReportsOverview(req, res) {
  try {
    const { report_type, academic_year } = req.query;

    // Get current academic year if not provided
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const yearToUse = academic_year || currentYear?.year_name || '2024-2025';

    // Get all reports from database
    const reports = await prisma.report.findMany({
      where: report_type ? {
        data: {
          path: ['report_type'],
          equals: report_type
        }
      } : undefined,
      orderBy: { generated_at: 'desc' },
      take: 50
    });

    // Get compliance reports
    const complianceReports = await prisma.complianceReport.findMany({
      orderBy: { generated_at: 'desc' },
      take: 20
    });

    // Get recent academic activity for report generation
    const recentGrades = await prisma.grade.findMany({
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
      },
      orderBy: { graded_at: 'desc' },
      take: 100
    });

    // Get recent attendance records
    const recentAttendance = await prisma.attendanceRecord.findMany({
      include: {
        student: {
          include: {
            user: true
          }
        },
        school_class: true
      },
      orderBy: { date: 'desc' },
      take: 100
    });

    // Get recent exam results
    const recentExamResults = await prisma.examResult.findMany({
      include: {
        exam: {
          include: {
            class_subject: {
              include: {
                subject: true,
                school_class: true
              }
            }
          }
        },
        student: {
          include: {
            user: true
          }
        }
      },
      orderBy: { graded_at: 'desc' },
      take: 50
    });

    // Calculate summary statistics
    const gradeStats = {
      total_grades: recentGrades.length,
      average_score: recentGrades.length > 0
        ? (recentGrades.reduce((sum, g) => sum + Number(g.score), 0) / recentGrades.length).toFixed(2)
        : 0,
      pass_rate: recentGrades.length > 0
        ? ((recentGrades.filter(g => Number(g.score) >= 50).length / recentGrades.length) * 100).toFixed(1)
        : 0
    };

    const attendanceStats = {
      total_records: recentAttendance.length,
      present_rate: recentAttendance.length > 0
        ? ((recentAttendance.filter(r => r.status === 'PRESENT').length / recentAttendance.length) * 100).toFixed(1)
        : 0
    };

    return res.json({
      academic_year: yearToUse,
      summary: {
        total_reports: reports.length,
        total_compliance_reports: complianceReports.length,
        recent_grades_count: gradeStats.total_grades,
        average_grade: parseFloat(gradeStats.average_score),
        pass_rate: parseFloat(gradeStats.pass_rate),
        attendance_rate: parseFloat(attendanceStats.present_rate)
      },
      reports: reports.map(r => ({
        report_id: r.report_id,
        title: r.title,
        report_type: r.data?.report_type || 'GENERAL',
        generated_at: r.generated_at,
        generated_by: r.generated_by
      })),
      compliance_reports: complianceReports,
      recent_data: {
        grades: recentGrades.slice(0, 20),
        attendance: recentAttendance.slice(0, 20),
        exam_results: recentExamResults.slice(0, 20)
      }
    });
  } catch (error) {
    logError('Get reports overview error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

/**
 * Collect normalized score entries (0-100%) from student marks,
 * assignment grades, and exam results.
 */
async function collectScoreEntries() {
  const entries = [];

  const marks = await prisma.studentMark.findMany({
    include: {
      student: { include: { current_class: true } },
      class_subject: {
        include: {
          subject: true,
          school_class: true
        }
      }
    }
  });
  marks.forEach((m) => {
    entries.push({
      className:
        m.class_subject?.school_class?.class_name ||
        m.student?.current_class?.class_name ||
        'Unassigned',
      subjectName: m.class_subject?.subject?.subject_name || 'Unknown',
      score: Number(m.score),
      studentId: m.student_id
    });
  });

  const grades = await prisma.grade.findMany({
    include: {
      submission: {
        include: {
          student: { include: { current_class: true } },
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
  grades.forEach((g) => {
    const maxScore = Number(g.submission?.assignment?.max_score) || 0;
    const rawScore = Number(g.score);
    const pct = maxScore > 0 ? (rawScore / maxScore) * 100 : rawScore;
    entries.push({
      className:
        g.submission?.assignment?.class_subject?.school_class?.class_name ||
        g.submission?.student?.current_class?.class_name ||
        'Unassigned',
      subjectName:
        g.submission?.assignment?.class_subject?.subject?.subject_name || 'Unknown',
      score: pct,
      studentId: g.submission?.student_id ?? g.submission?.student?.student_id
    });
  });

  const examResults = await prisma.examResult.findMany({
    include: {
      student: { include: { current_class: true } },
      exam: {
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
  });
  examResults.forEach((r) => {
    const maxScore = Number(r.exam?.total_marks) || 0;
    const rawScore = Number(r.score);
    const pct = maxScore > 0 ? (rawScore / maxScore) * 100 : rawScore;
    entries.push({
      className:
        r.exam?.class_subject?.school_class?.class_name ||
        r.student?.current_class?.class_name ||
        'Unassigned',
      subjectName: r.exam?.class_subject?.subject?.subject_name || 'Unknown',
      score: pct,
      studentId: r.student_id
    });
  });

  return entries;
}

/**
 * View School-Wide Grades
 * GET /api/vp-academic/academic/grades
 */
async function getSchoolWideGrades(req, res) {
  try {
    const entries = await collectScoreEntries();

    // Get all attendance records upfront
    const allAttendanceRecords = await prisma.attendanceRecord.findMany({
      include: {
        school_class: true
      }
    });

    // Group by class
    const classData = {};
    entries.forEach((entry) => {
      const className = entry.className;
      if (!classData[className]) {
        classData[className] = {
          class_name: className,
          grades: [],
          studentIds: new Set()
        };
      }
      classData[className].grades.push(entry.score);
      classData[className].studentIds.add(entry.studentId);
    });

    // Calculate performance metrics per class
    const performanceData = Object.values(classData).map((cls) => {
      const scores = cls.grades;
      const averageGrade = scores.length > 0
        ? scores.reduce((sum, s) => sum + s, 0) / scores.length
        : 0;

      // Get attendance rate for this class from pre-fetched data
      const classAttendance = allAttendanceRecords.filter(ar =>
        ar.school_class?.class_name === cls.class_name
      );

      const presentCount = classAttendance.filter(r => r.status === 'PRESENT').length;
      const attendanceRate = classAttendance.length > 0
        ? (presentCount / classAttendance.length) * 100
        : 0;

      // Find top and weak performing subjects
      const subjectScores = {};
      entries.forEach((entry) => {
        if (entry.className === cls.class_name) {
          if (!subjectScores[entry.subjectName]) {
            subjectScores[entry.subjectName] = [];
          }
          subjectScores[entry.subjectName].push(entry.score);
        }
      });

      const subjectAverages = {};
      Object.keys(subjectScores).forEach(subject => {
        subjectAverages[subject] = subjectScores[subject].reduce((sum, s) => sum + s, 0) / subjectScores[subject].length;
      });

      const topSubject = Object.entries(subjectAverages).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
      const weakSubject = Object.entries(subjectAverages).sort((a, b) => a[1] - b[1])[0]?.[0] || 'N/A';

      return {
        class_name: cls.class_name,
        average_grade: parseFloat(averageGrade.toFixed(2)),
        attendance_rate: parseFloat(attendanceRate.toFixed(2)),
        total_students: cls.studentIds.size,
        top_performing_subject: topSubject,
        needs_improvement_subject: weakSubject
      };
    });

    return res.json(performanceData);
  } catch (error) {
    logError('Get school-wide grades error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Grade Distribution Charts
 * GET /api/vp-academic/academic/grade-distribution
 */
async function getGradeDistribution(req, res) {
  try {
    const entries = await collectScoreEntries();

    // Group by subject
    const subjectData = {};
    entries.forEach((entry) => {
      const subjectName = entry.subjectName;
      if (!subjectData[subjectName]) {
        subjectData[subjectName] = {
          subject_name: subjectName,
          scores: [],
          total_students: 0
        };
      }
      subjectData[subjectName].scores.push(entry.score);
      subjectData[subjectName].total_students++;
    });

    // Calculate performance metrics per subject
    const performanceData = Object.values(subjectData).map(subject => {
      const scores = subject.scores;
      const averageScore = scores.length > 0
        ? scores.reduce((sum, s) => sum + s, 0) / scores.length
        : 0;

      const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
      scores.forEach(score => {
        if (score >= 90) gradeDistribution.A++;
        else if (score >= 80) gradeDistribution.B++;
        else if (score >= 70) gradeDistribution.C++;
        else if (score >= 60) gradeDistribution.D++;
        else gradeDistribution.F++;
      });

      const passCount = scores.filter(s => s >= 60).length;
      const passRate = scores.length > 0 ? (passCount / scores.length) * 100 : 0;

      return {
        subject_name: subject.subject_name,
        average_score: parseFloat(averageScore.toFixed(2)),
        pass_rate: parseFloat(passRate.toFixed(2)),
        total_students: subject.total_students,
        grade_distribution: gradeDistribution
      };
    });

    return res.json(performanceData);
  } catch (error) {
    logError('Get grade distribution error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Attendance Summary
 * GET /api/vp-academic/academic/attendance
 */
async function getAttendanceSummary(req, res) {
  try {
    const { grade_level, start_date, end_date } = req.query;

    // Default to current month if no date range provided
    const now = new Date();
    const defaultStartDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultEndDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const where = {
      date: {
        gte: start_date ? new Date(start_date) : defaultStartDate,
        lte: end_date ? new Date(end_date) : defaultEndDate
      }
    };

    // If grade_level is specified, filter at database level
    if (grade_level) {
      where.student = {
        current_class: {
          class_name: {
            contains: grade_level.toString()
          }
        }
      };
    }

    // Use single aggregation query instead of multiple count queries
    const attendanceStats = await prisma.attendanceRecord.groupBy({
      by: ['status'],
      where,
      _count: {
        status: true
      }
    });

    const statsMap = attendanceStats.reduce((acc, stat) => {
      acc[stat.status] = stat._count.status;
      return acc;
    }, {});

    const totalRecords = Object.values(statsMap).reduce((sum, count) => sum + count, 0);
    const presentCount = statsMap['PRESENT'] || 0;
    const absentCount = statsMap['ABSENT'] || 0;
    const lateCount = statsMap['LATE'] || 0;

    const attendanceRate = totalRecords > 0 
      ? ((presentCount / totalRecords) * 100).toFixed(1)
      : 0;

    const summary = {
      total_records: totalRecords,
      present: presentCount,
      absent: absentCount,
      late: lateCount,
      attendance_rate: parseFloat(attendanceRate),
      date_range: {
        start: where.date.gte.toISOString().split('T')[0],
        end: where.date.lte.toISOString().split('T')[0]
      }
    };

    return res.json(summary);
  } catch (error) {
    logError('Get attendance summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Identify At-Risk Students
 * GET /api/vp-academic/academic/at-risk
 */
async function getAtRiskStudents(req, res) {
  try {
    const { threshold_grade, threshold_attendance } = req.query;

    const gradeThreshold = parseFloat(threshold_grade) || 60;
    const attendanceThreshold = parseFloat(threshold_attendance) || 80;

    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            student: {
              include: {
                user: true,
                current_class: true
              }
            }
          }
        }
      }
    });

    const studentAverages = {};
    grades.forEach(g => {
      const studentId = g.submission.student_id;
      if (!studentAverages[studentId]) {
        studentAverages[studentId] = { total: 0, count: 0, student: g.submission.student };
      }
      studentAverages[studentId].total += Number(g.score);
      studentAverages[studentId].count += 1;
    });

    const atRiskByGrade = Object.values(studentAverages)
      .filter(s => (s.total / s.count) < gradeThreshold)
      .map(s => ({
        student: s.student,
        average_grade: (s.total / s.count).toFixed(2),
        risk_factor: 'LOW_GRADES'
      }));

    const attendanceRecords = await prisma.attendanceRecord.groupBy({
      by: ['student_id'],
      _count: {
        student_id: true
      },
      where: {
        status: 'PRESENT'
      }
    });

    const totalAttendance = await prisma.attendanceRecord.groupBy({
      by: ['student_id'],
      _count: {
        student_id: true
      }
    });

    const atRiskByAttendance = [];
    attendanceRecords.forEach(record => {
      const total = totalAttendance.find(t => t.student_id === record.student_id)?._count.student_id || 0;
      const rate = (record._count.student_id / total) * 100;
      if (rate < attendanceThreshold) {
        const student = grades.find(g => g.submission.student_id === record.student_id)?.submission.student;
        if (student) {
          atRiskByAttendance.push({
            student,
            attendance_rate: (rate).toFixed(1),
            risk_factor: 'POOR_ATTENDANCE'
          });
        }
      }
    });

    return res.json({
      at_risk_by_grade: atRiskByGrade,
      at_risk_by_attendance: atRiskByAttendance
    });
  } catch (error) {
    logError('Get at-risk students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Generate Academic Report
 * POST /api/vp-academic/academic/reports
 */
/**
 * Generate Academic Report (with real aggregated DB stats)
 * POST /api/vp-academic/academic/reports
 */
async function generateAcademicReport(req, res) {
  try {
    const cleanType = normalizeTrimmedString(req.body?.report_type || 'COMPREHENSIVE').toUpperCase();
    const { grade_level, subject_id, start_date, end_date } = req.body;

    const classWhere = grade_level ? { class_name: { contains: String(grade_level) } } : undefined;
    const [studentsCount, teachersCount, marks, attendance, examsCount] = await Promise.all([
      prisma.student.count({ where: classWhere ? { current_class: classWhere } : undefined }),
      prisma.teacher.count(),
      prisma.studentMark.findMany({
        where: {
          ...(grade_level ? { student: { current_class: classWhere } } : {}),
          ...(parsePositiveInt(subject_id) ? { class_subject: { subject_id: parsePositiveInt(subject_id) } } : {})
        },
        include: {
          student: { include: { user: { select: { full_name: true } }, current_class: true } },
          class_subject: { include: { subject: true } }
        }
      }),
      prisma.attendanceRecord.findMany({
        where: {
          ...(grade_level ? { student: { current_class: classWhere } } : {}),
          ...(start_date && parseValidDate(start_date) ? { date: { gte: parseValidDate(start_date) } } : {}),
        }
      }),
      prisma.exam.count()
    ]);

    const avgScore = marks.length > 0
      ? Number((marks.reduce((s, m) => s + Number(m.score), 0) / marks.length).toFixed(2))
      : 0;
    const passRate = marks.length > 0
      ? Number(((marks.filter(m => Number(m.score) >= 50).length / marks.length) * 100).toFixed(1))
      : 0;
    const presentCount = attendance.filter(a => a.status === 'PRESENT').length;
    const attendanceRate = attendance.length > 0
      ? Number(((presentCount / attendance.length) * 100).toFixed(1))
      : 0;

    const report = await prisma.report.create({
      data: {
        generated_by: await getVPAcademicId(req),
        title: `${cleanType.replace(/_/g, ' ')} Academic Report`,
        data: {
          report_type: cleanType,
          grade_level: grade_level || 'ALL',
          subject_id: parsePositiveInt(subject_id),
          start_date: start_date || null,
          end_date: end_date || null,
          metrics: {
            total_students: studentsCount,
            total_teachers: teachersCount,
            total_assessments: marks.length,
            average_score: avgScore,
            pass_rate: passRate,
            attendance_rate: attendanceRate,
            attendance_records: attendance.length,
            total_exams: examsCount
          },
          generated_at: new Date().toISOString()
        }
      }
    });

    return res.status(201).json(report);
  } catch (error) {
    logError('Generate academic report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Generate Student Transcript (populated from real marks & attendance)
 * POST /api/vp-academic/academic/transcripts
 */
async function generateTranscript(req, res) {
  try {
    const studentId = parsePositiveInt(req.body?.student_id);
    if (!studentId) {
      return res.status(400).json({ error: 'Valid student_id is required.' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: {
        user: { select: { full_name: true, email: true } },
        current_class: true
      }
    });
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const [marks, examResults, attendance] = await Promise.all([
      prisma.studentMark.findMany({
        where: { student_id: studentId },
        include: { class_subject: { include: { subject: true } } }
      }),
      prisma.examResult.findMany({
        where: { student_id: studentId },
        include: { exam: { include: { class_subject: { include: { subject: true } } } } }
      }),
      prisma.attendanceRecord.findMany({ where: { student_id: studentId } })
    ]);

    const subjectScores = {};
    marks.forEach(m => {
      const sub = m.class_subject?.subject?.subject_name || 'General';
      if (!subjectScores[sub]) subjectScores[sub] = [];
      subjectScores[sub].push(Number(m.score));
    });
    examResults.forEach(r => {
      const sub = r.exam?.class_subject?.subject?.subject_name || 'General';
      if (!subjectScores[sub]) subjectScores[sub] = [];
      subjectScores[sub].push(Number(r.score));
    });

    const subjects = Object.entries(subjectScores).map(([subject_name, scores]) => {
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      const letter = avg >= 90 ? 'A' : avg >= 80 ? 'B' : avg >= 70 ? 'C' : avg >= 50 ? 'D' : 'F';
      return { subject_name, average_score: Number(avg.toFixed(2)), letter_grade: letter, assessments: scores.length };
    });

    const overallAverage = subjects.length > 0
      ? Number((subjects.reduce((s, x) => s + x.average_score, 0) / subjects.length).toFixed(2))
      : 0;
    const presentCount = attendance.filter(a => a.status === 'PRESENT').length;
    const attendanceRate = attendance.length > 0 ? Number(((presentCount / attendance.length) * 100).toFixed(1)) : 0;

    const transcript = await prisma.transcript.create({
      data: {
        student_id: studentId,
        generated_by: await getVPAcademicId(req),
        data: {
          student_name: student.user?.full_name || 'Student',
          student_number: student.student_number,
          class_name: student.current_class?.class_name || 'Unassigned',
          overall_average: overallAverage,
          attendance_rate: attendanceRate,
          subjects,
          generated_at: new Date().toISOString()
        }
      }
    });

    return res.status(201).json(transcript);
  } catch (error) {
    logError('Generate transcript error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Specific Students' Attendance and Grade Details
 * GET /api/vp-academic/academic/attendance/students
 */
async function getStudentAttendanceAndGrades(req, res) {
  try {
    const { class_id, grade_level, search, start_date, end_date } = req.query;
    const parsedClassId = parsePositiveInt(class_id);

    const studentWhere = {
      ...(parsedClassId ? { current_class_id: parsedClassId } : {}),
      ...(grade_level ? { current_class: { class_name: { contains: String(grade_level) } } } : {}),
    };

    const students = await prisma.student.findMany({
      where: studentWhere,
      include: {
        user: { select: { user_id: true, full_name: true, email: true, is_active: true } },
        current_class: true
      },
      orderBy: { student_number: 'asc' }
    });

    const studentIds = students.map(s => s.student_id);
    if (studentIds.length === 0) return res.json([]);

    const dateFilter = {};
    if (start_date && parseValidDate(start_date)) dateFilter.gte = parseValidDate(start_date);
    if (end_date && parseValidDate(end_date)) dateFilter.lte = parseValidDate(end_date);

    const [attendanceRows, marksRows, examRows, gradeRows] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: {
          student_id: { in: studentIds },
          ...(Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {})
        },
        orderBy: { date: 'desc' }
      }),
      prisma.studentMark.findMany({
        where: { student_id: { in: studentIds } },
        include: { class_subject: { include: { subject: true } } }
      }),
      prisma.examResult.findMany({
        where: { student_id: { in: studentIds } },
        include: { exam: { include: { class_subject: { include: { subject: true } } } } }
      }),
      prisma.grade.findMany({
        where: { submission: { student_id: { in: studentIds } } },
        include: { submission: { include: { assignment: { include: { class_subject: { include: { subject: true } } } } } } }
      })
    ]);

    const attByStudent = new Map();
    attendanceRows.forEach(a => {
      if (!attByStudent.has(a.student_id)) attByStudent.set(a.student_id, []);
      attByStudent.get(a.student_id).push(a);
    });

    const scoresByStudent = new Map();
    const pushScore = (studentId, subject, type, score, letter) => {
      if (!scoresByStudent.has(studentId)) scoresByStudent.set(studentId, []);
      scoresByStudent.get(studentId).push({ subject, type, score: Number(score), letter });
    };
    marksRows.forEach(m => pushScore(m.student_id, m.class_subject?.subject?.subject_name || 'Subject', m.type, m.score, m.letter_grade));
    examRows.forEach(e => pushScore(e.student_id, e.exam?.class_subject?.subject?.subject_name || 'Exam', e.exam?.exam_type || 'EXAM', e.score, e.letter_grade));
    gradeRows.forEach(g => pushScore(g.submission.student_id, g.submission?.assignment?.class_subject?.subject?.subject_name || 'Assignment', 'ASSIGNMENT', g.score, g.letter_grade));

    let result = students.map(s => {
      const att = attByStudent.get(s.student_id) || [];
      const present = att.filter(a => a.status === 'PRESENT').length;
      const absent = att.filter(a => a.status === 'ABSENT').length;
      const late = att.filter(a => a.status === 'LATE').length;
      const total = att.length;
      const attendance_rate = total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0;

      const scores = scoresByStudent.get(s.student_id) || [];
      const average_grade = scores.length > 0
        ? Number((scores.reduce((sum, x) => sum + x.score, 0) / scores.length).toFixed(1))
        : 0;
      const letter_grade = scores.length === 0
        ? 'N/A'
        : average_grade >= 90 ? 'A' : average_grade >= 80 ? 'B' : average_grade >= 70 ? 'C' : average_grade >= 50 ? 'D' : 'F';

      return {
        student_id: s.student_id,
        student_number: s.student_number,
        student_name: s.user?.full_name || 'Unknown',
        email: s.user?.email || '',
        class_id: s.current_class_id,
        class_name: s.current_class?.class_name || 'Unassigned',
        attendance: {
          total,
          present,
          absent,
          late,
          attendance_rate,
          latest_status: att[0]?.status || null,
          latest_date: att[0]?.date || null,
          recent_records: att.slice(0, 10)
        },
        grades: {
          assessments_count: scores.length,
          average_grade,
          letter_grade,
          items: scores.slice(0, 12)
        }
      };
    });

    if (search && normalizeTrimmedString(search)) {
      const q = normalizeTrimmedString(search).toLowerCase();
      result = result.filter(
        r =>
          r.student_name.toLowerCase().includes(q) ||
          r.student_number.toLowerCase().includes(q) ||
          r.class_name.toLowerCase().includes(q)
      );
    }

    return res.json(result);
  } catch (error) {
    logError('Get student attendance & grades error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Consistent Student Grades list for Reports
 * GET /api/vp-academic/academic/student-grades
 */
async function getSchoolWideStudentGrades(req, res) {
  try {
    const [marks, examResults, grades] = await Promise.all([
      prisma.studentMark.findMany({
        include: {
          student: { include: { user: { select: { full_name: true } }, current_class: true } },
          class_subject: { include: { subject: true } }
        },
        orderBy: { graded_at: 'desc' },
        take: 150
      }),
      prisma.examResult.findMany({
        include: {
          student: { include: { user: { select: { full_name: true } }, current_class: true } },
          exam: { include: { class_subject: { include: { subject: true } } } }
        },
        orderBy: { graded_at: 'desc' },
        take: 150
      }),
      prisma.grade.findMany({
        include: {
          submission: {
            include: {
              student: { include: { user: { select: { full_name: true } }, current_class: true } },
              assignment: { include: { class_subject: { include: { subject: true } } } }
            }
          }
        },
        orderBy: { graded_at: 'desc' },
        take: 150
      })
    ]);

    const rows = [
      ...marks.map(m => ({
        student_id: m.student_id,
        student_name: m.student?.user?.full_name || 'Unknown',
        class_name: m.student?.current_class?.class_name || 'Unassigned',
        subject_name: m.class_subject?.subject?.subject_name || 'Unknown',
        assessment_type: m.type,
        score: Number(m.score),
        letter_grade: m.letter_grade || (Number(m.score) >= 90 ? 'A' : Number(m.score) >= 80 ? 'B' : Number(m.score) >= 70 ? 'C' : Number(m.score) >= 50 ? 'D' : 'F')
      })),
      ...examResults.map(e => ({
        student_id: e.student_id,
        student_name: e.student?.user?.full_name || 'Unknown',
        class_name: e.student?.current_class?.class_name || 'Unassigned',
        subject_name: e.exam?.class_subject?.subject?.subject_name || e.exam?.title || 'Exam',
        assessment_type: e.exam?.exam_type || 'EXAM',
        score: Number(e.score),
        letter_grade: e.letter_grade || (Number(e.score) >= 90 ? 'A' : Number(e.score) >= 80 ? 'B' : Number(e.score) >= 70 ? 'C' : Number(e.score) >= 50 ? 'D' : 'F')
      })),
      ...grades.map(g => ({
        student_id: g.submission?.student_id || 0,
        student_name: g.submission?.student?.user?.full_name || 'Unknown',
        class_name: g.submission?.student?.current_class?.class_name || 'Unassigned',
        subject_name: g.submission?.assignment?.class_subject?.subject?.subject_name || 'Assignment',
        assessment_type: 'ASSIGNMENT',
        score: Number(g.score),
        letter_grade: g.letter_grade || (Number(g.score) >= 90 ? 'A' : Number(g.score) >= 80 ? 'B' : Number(g.score) >= 70 ? 'C' : Number(g.score) >= 50 ? 'D' : 'F')
      }))
    ];

    return res.json(rows);
  } catch (error) {
    logError('Get school-wide student grades error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== LESSON PLAN OVERSIGHT ====================

/**
 * View All Lesson Plans
 * GET /api/vp-academic/lesson-plans
 */
async function getAllLessonPlans(req, res) {
  try {
    const { status, teacher_id } = req.query;

    const where = {};
    if (status) where.status = status;
    if (teacher_id) where.teacher_id = parseInt(teacher_id);

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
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
        },
        reviewer: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(lessonPlans);
  } catch (error) {
    logError('Get all lesson plans error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Review Pending Lesson Plans
 * GET /api/vp-academic/lesson-plans/pending
 */
async function getPendingLessonPlans(req, res) {
  try {
    const lessonPlans = await prisma.lessonPlan.findMany({
      where: { status: 'PENDING' },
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
      },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(lessonPlans);
  } catch (error) {
    logError('Get pending lesson plans error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve/Reject Lesson Plans
 * PUT /api/vp-academic/lesson-plans/:id/review
 */
async function reviewLessonPlan(req, res) {
  try {
    const { id } = req.params;
    const { status, review_comments } = req.body;

    const lessonPlan = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(id) },
      data: {
        status,
        review_comments,
        reviewed_by: await getVPAcademicId(req),
        reviewed_at: new Date()
      }
    });

    return res.json(lessonPlan);
  } catch (error) {
    logError('Review lesson plan error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Lesson Plan Statistics
 * GET /api/vp-academic/lesson-plans/statistics
 */
async function getLessonPlanStatistics(req, res) {
  try {
    const total = await prisma.lessonPlan.count();
    const approved = await prisma.lessonPlan.count({ where: { status: 'APPROVED' } });
    const rejected = await prisma.lessonPlan.count({ where: { status: 'REJECTED' } });
    const pending = await prisma.lessonPlan.count({ where: { status: 'PENDING' } });

    const byTeacher = await prisma.lessonPlan.groupBy({
      by: ['teacher_id'],
      _count: {
        teacher_id: true
      }
    });

    return res.json({
      total,
      approved,
      rejected,
      pending,
      approval_rate: total > 0 ? ((approved / total) * 100).toFixed(1) : 0,
      by_teacher: byTeacher
    });
  } catch (error) {
    logError('Get lesson plan statistics error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Export Lesson Plan Report
 * GET /api/vp-academic/lesson-plans/export
 */
async function exportLessonPlanReport(req, res) {
  try {
    const { start_date, end_date, format } = req.query;

    const where = {};
    if (start_date && end_date) {
      where.submitted_at = {
        gte: new Date(start_date),
        lte: new Date(end_date)
      };
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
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

    return res.json({
      message: 'Lesson plan report export',
      data: lessonPlans,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export lesson plan report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== PARENT-TEACHER COMMUNICATION ====================

/**
 * View Parent Feedback
 * GET /api/vp-academic/parent-feedback
 */
async function getParentFeedback(req, res) {
  try {
    const parentSurveys = await prisma.parentSurveyResponse.findMany({
      include: {
        parent: {
          include: {
            user: true
          }
        }
      }
    });

    return res.json(parentSurveys);
  } catch (error) {
    logError('Get parent feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Schedule Parent-Teacher Conferences
 * POST /api/vp-academic/conferences
 */
async function scheduleConference(req, res) {
  try {
    const { title, description, scheduled_date, scheduled_time, location } = req.body;

    const meeting = await prisma.departmentMeeting.create({
      data: {
        department: 'ALL',
        title,
        description,
        scheduled_date: new Date(scheduled_date),
        scheduled_time,
        location,
        created_by: await getVPAcademicId(req),
        status: 'SCHEDULED'
      }
    });

    return res.json(meeting);
  } catch (error) {
    logError('Schedule conference error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Send Academic Alerts to Parents
 * POST /api/vp-academic/parent-alerts
 */
async function sendParentAlert(req, res) {
  try {
    const { title, message, student_id, student_ids, alert_type, target_audience } = req.body;

    const cleanTitle = normalizeTrimmedString(title);
    const cleanMessage = normalizeTrimmedString(message);
    if (!cleanTitle || cleanTitle.length < 3) {
      return res.status(400).json({ error: 'Alert title must be at least 3 characters.' });
    }
    if (!cleanMessage || cleanMessage.length < 3) {
      return res.status(400).json({ error: 'Alert message must be at least 3 characters.' });
    }

    // Resolve target student IDs (single student_id or array)
    let targetStudentIds = [];
    if (Array.isArray(student_ids)) {
      targetStudentIds = student_ids.map((id) => parseInt(id)).filter((id) => !isNaN(id));
    } else if (student_id) {
      const parsed = parseInt(student_id);
      if (!isNaN(parsed)) targetStudentIds = [parsed];
    }

    let delivered = 0;
    if (targetStudentIds.length > 0) {
      // Notify the parents linked to the target students
      const links = await prisma.studentParent.findMany({
        where: { student_id: { in: targetStudentIds } },
        include: { parent: { select: { user_id: true } } }
      });
      const parentUserIds = [...new Set(links.map((l) => l.parent?.user_id).filter(Boolean))];
      if (parentUserIds.length > 0) {
        await prisma.notification.createMany({
          data: parentUserIds.map((user_id) => ({
            user_id,
            type: 'SYSTEM',
            title: cleanTitle,
            content: cleanMessage.slice(0, 500),
            is_read: false,
            is_sent: false,
            metadata: { kind: 'ALERT', alert_type: alert_type || 'ACADEMIC', student_ids: targetStudentIds }
          }))
        });
        delivered = parentUserIds.length;
      }
    } else {
      // No specific students — broadcast to the requested audience (default PARENTS)
      const audience = target_audience || 'PARENTS';
      const result = await notifyAudience(audience, {
        kind: 'ALERT',
        title: cleanTitle,
        content: cleanMessage,
        refId: null
      });
      delivered = result.delivered;
    }

    if (delivered === 0) {
      return res.status(400).json({ error: 'No recipients found for this alert.' });
    }

    return res.json({ message: 'Parent alerts sent successfully', delivered });
  } catch (error) {
    logError('Send parent alert error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== DEPARTMENT HEAD & TEACHER SUPERVISION ====================

/**
 * View All Department Heads
 * GET /api/vp-academic/department-heads
 */
async function getAllDepartmentHeads(req, res) {
  try {
    const departmentHeads = await prisma.departmentHead.findMany({
      include: {
        user: true
      }
    });

    return res.json(departmentHeads);
  } catch (error) {
    logError('Get all department heads error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Assign Department Heads
 * POST /api/vp-academic/department-heads
 */
async function assignDepartmentHead(req, res) {
  try {
    const { user_id, department, employee_id } = req.body;

    const deptHead = await prisma.departmentHead.create({
      data: {
        user_id: parseInt(user_id),
        department,
        employee_id,
        appointment_date: new Date()
      }
    });

    return res.json(deptHead);
  } catch (error) {
    logError('Assign department head error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Department Performance
 * GET /api/vp-academic/department-performance
 */
async function getDepartmentPerformance(req, res) {
  try {
    const { department } = req.query;

    const teachers = await prisma.teacher.findMany({
      where: department ? { department } : {},
      include: {
        user: true,
        class_subjects: {
          include: {
            subject: true
          }
        }
      }
    });

    const performance = teachers.map(teacher => ({
      teacher: teacher.user.full_name,
      department: teacher.department,
      subjects_taught: teacher.class_subjects.length
    }));

    return res.json(performance);
  } catch (error) {
    logError('Get department performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Conduct Teacher Evaluation
 * POST /api/vp-academic/teacher-evaluations
 */
async function createTeacherEvaluation(req, res) {
  try {
    const { teacher_id, rating, comments, term } = req.body;

    const teacherId = parseInt(teacher_id);
    const numericRating = Number(rating);
    if (!teacherId || isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Valid teacher_id and rating (1-5) are required.' });
    }
    if (!comments || typeof comments !== 'string' || comments.trim().length < 3) {
      return res.status(400).json({ error: 'Evaluation comments are required.' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: { select: { user_id: true, full_name: true } } }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found.' });
    }

    const now = new Date();
    const academicYear = `${now.getFullYear()}-${now.getFullYear() + 1}`;
    const ratingLabels = { 5: 'EXCELLENT', 4: 'GOOD', 3: 'SATISFACTORY' };
    const overallRating = ratingLabels[Math.round(numericRating)] || 'NEEDS_IMPROVEMENT';

    const performance = await prisma.staffPerformance.create({
      data: {
        user_id: teacher.user_id,
        academic_year: academicYear,
        term: String(term || 'Term 1').slice(0, 20),
        overall_rating: overallRating,
        metrics: { rating: numericRating, source: 'VP_ACADEMIC' },
        strengths: [],
        areas_for_improvement: [],
        goals: [],
        reviewed_by: await getVPAcademicId(req),
        review_date: now,
        comments: comments.trim()
      }
    });

    return res.status(201).json(performance);
  } catch (error) {
    logError('Create teacher evaluation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== COMMUNICATION & ANNOUNCEMENTS ====================

/**
 * Post Academic Announcements
 * POST /api/vp-academic/announcements
 */
async function createAnnouncement(req, res) {
  try {
    const { title, content, message, target_audience, target_roles, is_urgent } = req.body;
    const cleanTitle = normalizeTrimmedString(title);
    const cleanContent = normalizeTrimmedString(content || message);
    const cleanAudience = normalizeTrimmedString(target_audience || target_roles || 'ALL').toUpperCase();

    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Title must be between 3 and 200 characters.' });
    }
    if (!cleanContent || cleanContent.length < 5) {
      return res.status(400).json({ error: 'Announcement content must be at least 5 characters.' });
    }
    const validAudiences = ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF'];
    if (!validAudiences.includes(cleanAudience)) {
      return res.status(400).json({ error: `Target audience must be one of: ${validAudiences.join(', ')}.` });
    }

    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: cleanTitle,
        content: cleanContent,
        announcement_type: 'ACADEMIC',
        target_audience: cleanAudience,
        created_by: await getVPAcademicId(req),
        status: 'PUBLISHED',
        publish_date: new Date(),
        is_urgent: Boolean(is_urgent)
      }
    });

    await notifyAudience(cleanAudience, {
      kind: 'ANNOUNCEMENT',
      title: cleanTitle,
      content: cleanContent,
      refId: announcement.announcement_id,
    });

    return res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Academic Announcements
 * GET /api/vp-academic/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const [schoolAnnouncements, legacy] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { created_at: 'desc' },
        take: 50
      }),
      prisma.announcement.findMany({
        where: { is_active: true },
        orderBy: { published_at: 'desc' },
        take: 20
      })
    ]);

    const creatorIds = [...new Set(schoolAnnouncements.map(a => a.created_by).filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...schoolAnnouncements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        content: a.content,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        status: a.status,
        is_urgent: a.is_urgent,
        created_at: a.publish_date || a.created_at,
        source: 'SCHOOL'
      })),
      ...legacy.map(a => ({
        announcement_id: `legacy-${a.announcement_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'GENERAL',
        target_audience: a.target_roles,
        created_by: 'Academic Office',
        created_at: a.published_at,
        source: 'ACADEMIC'
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    return res.json(items);
  } catch (error) {
    logError('Get announcements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== SETTINGS & PREFERENCES ====================

/**
 * Manage Academic Calendar
 * POST /api/vp-academic/settings/academic-calendar
 */
async function manageAcademicCalendar(req, res) {
  try {
    const { year_name, start_date, end_date, is_current, terms } = req.body;
    const cleanYearName = normalizeTrimmedString(year_name);
    const parsedStart = parseValidDate(start_date);
    const parsedEnd = parseValidDate(end_date);

    if (!cleanYearName || cleanYearName.length < 4) {
      return res.status(400).json({ error: 'Academic year name is required (at least 4 characters).' });
    }
    if (!parsedStart || !parsedEnd || parsedEnd <= parsedStart) {
      return res.status(400).json({ error: 'End date must be after start date.' });
    }

    const academicYear = await prisma.academicYear.create({
      data: {
        year_name: cleanYearName,
        start_date: parsedStart,
        end_date: parsedEnd,
        is_current: Boolean(is_current),
        terms: Array.isArray(terms) ? terms : []
      }
    });

    return res.json(academicYear);
  } catch (error) {
    logError('Manage academic calendar error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Manage Grading Rubrics
 * POST /api/vp-academic/settings/grading-scale
 */
async function manageGradingScale(req, res) {
  try {
    const { grade_level, scale } = req.body;
    const cleanGrade = normalizeTrimmedString(String(grade_level || ''));
    if (!cleanGrade) {
      return res.status(400).json({ error: 'Grade level is required.' });
    }
    if (!scale || (typeof scale !== 'object')) {
      return res.status(400).json({ error: 'Valid grading scale mapping is required.' });
    }

    const gradingScale = await prisma.gradingScale.create({
      data: {
        grade_level: cleanGrade,
        scale
      }
    });

    return res.json(gradingScale);
  } catch (error) {
    logError('Manage grading scale error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Personal Profile (VP Academic)
 * GET /api/vp-academic/settings/profile
 */
async function getProfile(req, res) {
  try {
    const vpUserId = await getVPAcademicId(req);
    const [user, vpRecord] = await Promise.all([
      prisma.user.findUnique({
        where: { user_id: vpUserId },
        select: {
          user_id: true,
          full_name: true,
          email: true,
          phone_number: true,
          role: true,
          is_active: true,
          created_at: true,
          last_login: true
        }
      }),
      prisma.vPAcademic.findUnique({
        where: { user_id: vpUserId }
      })
    ]);

    if (!user) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json({
      ...user,
      employee_id: vpRecord?.employee_id || null,
      appointment_date: vpRecord?.appointment_date || null
    });
  } catch (error) {
    logError('Get VP Academic profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update Personal Profile
 * PUT /api/vp-academic/settings/profile
 */
async function updateProfile(req, res) {
  try {
    const vpUserId = await getVPAcademicId(req);
    const { full_name, email, phone_number, current_password, new_password } = req.body;

    const existing = await prisma.user.findUnique({ where: { user_id: vpUserId } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const errors = validateStaffBase({ full_name, email, phone_number, isCreate: false });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail && cleanEmail !== existing.email) {
      const taken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (taken) {
        return res.status(409).json({ error: 'Email address is already in use.' });
      }
    }

    const updateData = {};
    if (full_name !== undefined) updateData.full_name = normalizeTrimmedString(full_name);
    if (cleanEmail !== undefined) updateData.email = cleanEmail;
    if (phone_number !== undefined) updateData.phone_number = normalizeTrimmedString(phone_number) || null;

    if (new_password) {
      if (!current_password) {
        return res.status(400).json({ error: 'Current password is required to set a new password.' });
      }
      const matches = await bcrypt.compare(String(current_password), existing.password_hash);
      if (!matches) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      const pwCheck = validatePassword(String(new_password));
      if (!pwCheck.isValid) {
        return res.status(400).json({ error: pwCheck.errors[0], errors: pwCheck.errors });
      }
      updateData.password_hash = await bcrypt.hash(String(new_password), 10);
      updateData.must_change_password = false;
    }

    const user = await prisma.user.update({
      where: { user_id: vpUserId },
      data: updateData,
      select: {
        user_id: true,
        full_name: true,
        email: true,
        phone_number: true,
        role: true,
        is_active: true
      }
    });

    return res.json({ message: 'Profile updated successfully', user });
  } catch (error) {
    logError('Update profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== AUDIT LOG ====================

/**
 * View Academic Audit Log
 * GET /api/vp-academic/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const { start_date, end_date, action } = req.query;

    const where = {};
    if (start_date && end_date) {
      where.timestamp = {
        gte: new Date(start_date),
        lte: new Date(end_date)
      };
    }
    if (action) {
      where.action = { contains: action };
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      include: {
        user: true
      },
      orderBy: { timestamp: 'desc' },
      take: 100
    });

    return res.json(auditLogs);
  } catch (error) {
    logError('Get audit log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  // Dashboard
  getAnalyticsOverview,
  getAcademicDashboard,
  getQuickStats,
  getAcademicCalendar,
  getRecentActivity,
  getNotifications,
  
  // Curriculum
  getCurriculum,
  manageSubjectOffering,
  setCurriculumObjectives,
  mapSubjectToDepartment,
  getCurriculumCompliance,
  exportCurriculumGuide,

  // Semester Events
  getSemesterEvents,
  createSemesterEvent,
  deleteSemesterEvent,

  // Timetable
  createMasterTimetable,
  assignTeacherToClass,
  assignClassroom,
  getTimetableConflicts,
  getIndividualTimetable,
  editTimetable,
  getSubstituteAssignments,
  exportTimetable,
  
  // Teachers
  registerTeacher,
  registerTeachingAssistant,
  getAllTeachers,
  editTeacher,
  assignTeacherToDepartment,
  assignTeacherToHomeroom,
  assignTeacherToSubjects,
  removeTeacher,
  getTeacherWorkload,
  getTeacherPerformance,
  getAllTeachersPerformance,
  
  // Students
  registerStudent,
  bulkImportStudents,
  assignStudentToClass,
  getAcademicOptions,
  getAllStudents,
  editStudent,
  deleteStudent,
  promoteStudents,
  transferStudent,
  archiveStudent,
  getStudentHistory,
  getParentStudentRelationships,
  
  // Exams
  getAllExams,
  createExamSchedule,
  autoScheduleExams,
  updateExamSchedule,
  deleteExam,
  assignInvigilators,
  approveExamPaper,
  getExamResults,
  analyzeExamPerformance,
  generateNationalExamResults,
  compareExamResults,
  exportExamResults,
  
  // Academic Monitoring
  getReportsOverview,
  getSchoolWideGrades,
  getSchoolWideStudentGrades,
  getGradeDistribution,
  getAttendanceSummary,
  getStudentAttendanceAndGrades,
  getAtRiskStudents,
  generateAcademicReport,
  generateTranscript,
  
  // Lesson Plans
  getAllLessonPlans,
  getPendingLessonPlans,
  reviewLessonPlan,
  getLessonPlanStatistics,
  exportLessonPlanReport,
  
  // Parent Communication
  getParentFeedback,
  scheduleConference,
  sendParentAlert,
  
  // Department Supervision
  getAllDepartmentHeads,
  assignDepartmentHead,
  getDepartmentPerformance,
  createTeacherEvaluation,
  
  // Communication
  createAnnouncement,
  getAnnouncements,
  
  // Settings
  manageAcademicCalendar,
  manageGradingScale,
  getProfile,
  updateProfile,
  
  // Audit
  getAuditLog
};
