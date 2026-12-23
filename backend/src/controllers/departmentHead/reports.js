const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== REPORTS ====================

/**
 * Get Reports Overview
 * GET /api/department-head/reports
 */
async function getReportsOverview(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get report statistics
    const teachers = await prisma.teacher.count({
      where: { department }
    });

    const grades = await prisma.grade.count({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department }
            }
          }
        }
      }
    });

    const attendanceRecords = await prisma.attendanceRecord.count({
      where: {
        school_class: {
          class_subjects: {
            some: {
              teacher: { department }
            }
          }
        }
      }
    });

    const lessonPlans = await prisma.lessonPlan.count({
      where: {
        teacher: { department }
      }
    });

    res.json({
      department,
      available_reports: [
        {
          name: 'Department Report',
          endpoint: '/api/department-head/reports/generate',
          description: 'Comprehensive department overview including teachers, grades, and attendance',
          formats: ['json', 'csv']
        },
        {
          name: 'Teacher Performance',
          endpoint: '/api/department-head/teachers/:id/performance',
          description: 'Individual teacher performance metrics',
          formats: ['json']
        },
        {
          name: 'Grade Distribution',
          endpoint: '/api/department-head/academics/grade-distribution',
          description: 'Distribution of grades across department',
          formats: ['json']
        },
        {
          name: 'Subject Performance',
          endpoint: '/api/department-head/academics/subject-performance',
          description: 'Performance metrics by subject',
          formats: ['json']
        },
        {
          name: 'Attendance Trends',
          endpoint: '/api/department-head/academics/attendance-trends',
          description: 'Attendance trends over time',
          formats: ['json']
        }
      ],
      statistics: {
        total_teachers: teachers,
        total_grades: grades,
        total_attendance_records: attendanceRecords,
        total_lesson_plans: lessonPlans
      }
    });
  } catch (error) {
    logError('Error getting reports overview:', error);
    res.status(500).json({ error: 'Failed to get reports overview' });
  }
}

/**
 * Generate Department Report
 * GET /api/department-head/reports/generate
 */
async function generateDepartmentReport(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { format, type = 'academic', term, grade_level } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;
    const reportType = ['academic', 'teacher', 'subject', 'attendance'].includes(type) ? type : 'academic';
    const gradeLevel = grade_level && grade_level !== 'all' ? parseInt(grade_level) : null;
    const termFilter = term && term !== 'current' ? term : null;

    const classScope = gradeLevel ? { school_class: { grade_level: gradeLevel } } : {};

    const teachers = await prisma.teacher.findMany({
      where: { department },
      include: {
        user: { select: { full_name: true, email: true } },
        class_subjects: {
          where: classScope,
          include: {
            subject: { select: { subject_name: true } },
            school_class: { select: { class_name: true, grade_level: true } }
          }
        },
        lesson_plans: {
          where: termFilter ? { term: termFilter } : {},
          select: { status: true }
        }
      }
    });

    const teacherIds = teachers.map(t => t.teacher_id);
    const classIds = [...new Set(teachers.flatMap(t => t.class_subjects.map(cs => cs.class_id)))];

    const studentCount = classIds.length > 0
      ? await prisma.student.count({ where: { current_class_id: { in: classIds } } })
      : 0;

    // Percentage score helper (score / assignment max_score)
    const pctOf = (score, maxScore) => {
      const s = Number(score);
      const m = Number(maxScore) || 100;
      return m > 0 ? Math.round((s / m) * 1000) / 10 : 0;
    };

    const gradeRows = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher_id: { in: teacherIds },
              ...(gradeLevel ? { school_class: { grade_level: gradeLevel } } : {})
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: { select: { subject_name: true } },
                    school_class: { select: { class_name: true, grade_level: true } }
                  }
                }
              }
            }
          }
        }
      }
    });

    const attendanceRows = await prisma.attendanceRecord.findMany({
      where: {
        recorded_by: { in: teacherIds },
        ...(gradeLevel ? { school_class: { grade_level: gradeLevel } } : {})
      },
      select: {
        status: true,
        date: true,
        school_class: { select: { class_name: true } }
      }
    });

    // ---- Shared aggregates ----
    const gradePcts = gradeRows.map(g => pctOf(g.score, g.submission.assignment.max_score));
    const averageScore = gradePcts.length > 0
      ? Math.round((gradePcts.reduce((a, b) => a + b, 0) / gradePcts.length) * 10) / 10
      : 0;

    const letterOf = (pct) => pct >= 90 ? 'A' : pct >= 80 ? 'B' : pct >= 70 ? 'C' : pct >= 60 ? 'D' : 'F';
    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    gradePcts.forEach(p => { distribution[letterOf(p)] += 1; });

    const subjectMap = {};
    gradeRows.forEach((g, i) => {
      const name = g.submission.assignment.class_subject.subject.subject_name;
      if (!subjectMap[name]) subjectMap[name] = { subject: name, graded: 0, totalPct: 0, teachers: new Set(), classes: new Set() };
      subjectMap[name].graded += 1;
      subjectMap[name].totalPct += gradePcts[i];
      subjectMap[name].classes.add(g.submission.assignment.class_subject.school_class.class_name);
    });
    teachers.forEach(t => {
      t.class_subjects.forEach(cs => {
        const name = cs.subject.subject_name;
        if (!subjectMap[name]) subjectMap[name] = { subject: name, graded: 0, totalPct: 0, teachers: new Set(), classes: new Set() };
        subjectMap[name].teachers.add(t.user.full_name);
        subjectMap[name].classes.add(cs.school_class.class_name);
      });
    });
    const subjectPerformance = Object.values(subjectMap).map(s => ({
      subject: s.subject,
      teachers: [...s.teachers],
      classes: s.classes.size,
      graded_items: s.graded,
      average_pct: s.graded > 0 ? Math.round((s.totalPct / s.graded) * 10) / 10 : null
    })).sort((a, b) => a.subject.localeCompare(b.subject));

    const present = attendanceRows.filter(a => a.status === 'PRESENT').length;
    const absent = attendanceRows.filter(a => a.status === 'ABSENT').length;
    const late = attendanceRows.filter(a => a.status === 'LATE').length;
    const attendanceRate = attendanceRows.length > 0
      ? Math.round(((present + late * 0.5) / attendanceRows.length) * 1000) / 10
      : 0;

    const byClassMap = {};
    attendanceRows.forEach(a => {
      const name = a.school_class.class_name;
      if (!byClassMap[name]) byClassMap[name] = { class_name: name, total: 0, present: 0 };
      byClassMap[name].total += 1;
      if (a.status === 'PRESENT') byClassMap[name].present += 1;
    });
    const attendanceByClass = Object.values(byClassMap).map(c => ({
      class_name: c.class_name,
      total_records: c.total,
      present: c.present,
      rate_pct: c.total > 0 ? Math.round((c.present / c.total) * 1000) / 10 : 0
    })).sort((a, b) => b.rate_pct - a.rate_pct);

    const teacherSummaries = teachers.map(t => {
      const lp = t.lesson_plans;
      const teacherGradePcts = gradeRows
        .filter(g => g.submission.assignment.class_subject.teacher_id === t.teacher_id)
        .map((g, i) => pctOf(g.score, g.submission.assignment.max_score));
      return {
        name: t.user.full_name,
        email: t.user.email,
        subjects: [...new Set(t.class_subjects.map(cs => cs.subject.subject_name))],
        classes: [...new Set(t.class_subjects.map(cs => cs.school_class.class_name))],
        lesson_plans: {
          total: lp.length,
          approved: lp.filter(l => l.status === 'APPROVED').length,
          pending: lp.filter(l => l.status === 'PENDING').length,
          rejected: lp.filter(l => l.status === 'REJECTED').length
        },
        average_score_pct: teacherGradePcts.length > 0
          ? Math.round((teacherGradePcts.reduce((a, b) => a + b, 0) / teacherGradePcts.length) * 10) / 10
          : null
      };
    });

    const reportData = {
      department,
      generated_at: new Date(),
      report_type: reportType,
      filters: {
        term: termFilter || 'all',
        grade_level: gradeLevel || 'all'
      },
      summary: {
        total_teachers: teachers.length,
        total_classes: classIds.length,
        total_students: studentCount,
        graded_items: gradeRows.length,
        attendance_records: attendanceRows.length,
        average_score_pct: averageScore,
        attendance_rate_pct: attendanceRate
      }
    };

    if (reportType === 'academic') {
      reportData.grade_distribution = distribution;
      reportData.subject_performance = subjectPerformance;
      reportData.teachers = teacherSummaries;
    } else if (reportType === 'teacher') {
      reportData.teachers = teacherSummaries;
    } else if (reportType === 'subject') {
      reportData.subjects = subjectPerformance;
    } else if (reportType === 'attendance') {
      reportData.attendance = {
        total_records: attendanceRows.length,
        present,
        absent,
        late,
        attendance_rate_pct: attendanceRate,
        by_class: attendanceByClass
      };
    }

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=department_${reportType}_report_${Date.now()}.csv`);

      const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      let csv = `Department Report (${reportType})\n`;
      csv += `Department,${escape(department)}\n`;
      csv += `Generated At,${reportData.generated_at}\n`;
      csv += `Term,${reportData.filters.term}\n`;
      csv += `Grade Level,${reportData.filters.grade_level}\n\n`;
      csv += 'Summary\n';
      Object.entries(reportData.summary).forEach(([k, v]) => {
        csv += `${k},${v}\n`;
      });
      csv += '\nTeachers\n';
      csv += 'Name,Email,Subjects,Classes,Lesson Plans,Avg Score %\n';
      teacherSummaries.forEach(t => {
        csv += `${escape(t.name)},${escape(t.email)},${escape(t.subjects.join('; '))},${escape(t.classes.join('; '))},${t.lesson_plans.total},${t.average_score_pct ?? ''}\n`;
      });
      if (subjectPerformance.length > 0) {
        csv += '\nSubject Performance\n';
        csv += 'Subject,Teachers,Classes,Graded Items,Average %\n';
        subjectPerformance.forEach(s => {
          csv += `${escape(s.subject)},${escape(s.teachers.join('; '))},${s.classes},${s.graded_items},${s.average_pct ?? ''}\n`;
        });
      }
      if (attendanceByClass.length > 0) {
        csv += '\nAttendance by Class\n';
        csv += 'Class,Records,Present,Rate %\n';
        attendanceByClass.forEach(c => {
          csv += `${escape(c.class_name)},${c.total_records},${c.present},${c.rate_pct}\n`;
        });
      }

      return res.send(csv);
    }

    res.json(reportData);
  } catch (error) {
    logError('Error generating report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

module.exports = {
  getReportsOverview,
  generateDepartmentReport,
};
