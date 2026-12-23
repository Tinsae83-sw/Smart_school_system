const { prisma, logError, parsePositiveInt, parseValidDate, normalizeTrimmedString, getVPAcademicId, collectScoreEntries } = require('./shared');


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

module.exports = {
  getReportsOverview,
  getSchoolWideGrades,
  getGradeDistribution,
  getAttendanceSummary,
  getAtRiskStudents,
  generateAcademicReport,
  generateTranscript,
  getStudentAttendanceAndGrades,
  getSchoolWideStudentGrades,
};
