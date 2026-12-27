const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 2. VIEW CHILD'S ACADEMIC PERFORMANCE (READ-ONLY)
// ============================================

exports.getCurrentGrades = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term, subject_id } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: {
        student: {
          include: {
            admission_application: { select: { status: true } }
          }
        }
      }
    });

    if (!studentParent ||
        studentParent.student?.admission_application?.status !== 'ACTIVE') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get grades with submission and assignment information
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(childId)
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
      },
      orderBy: {
        graded_at: 'desc'
      }
    });

    // Get student marks (test/mid/final/assignment/other)
    const studentMarks = await prisma.studentMark.findMany({
      where: {
        student_id: parseInt(childId)
      },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    // Group marks by class subject
    const marksBySubject = {};
    studentMarks.forEach(mark => {
      const subjectId = mark.class_subject.subject_id;
      if (!marksBySubject[subjectId]) {
        marksBySubject[subjectId] = {
          subject_name: mark.class_subject.subject.subject_name,
          class_name: mark.class_subject.school_class.class_name,
          marks: { TEST: 0, MID: 0, FINAL: 0, ASSIGNMENT: 0, OTHER: 0 },
          total: 0,
          letter_grade: null
        };
      }
      const type = mark.type.toUpperCase();
      if (marksBySubject[subjectId].marks[type] !== undefined) {
        marksBySubject[subjectId].marks[type] = parseFloat(mark.score);
        marksBySubject[subjectId].total += parseFloat(mark.score);
      }
      marksBySubject[subjectId].letter_grade = mark.letter_grade;
    });

    // Format grades for frontend
    const formattedGrades = grades.map(grade => ({
      submission_id: grade.submission.submission_id,
      assignment_title: grade.submission.assignment.title,
      subject: grade.submission.assignment.class_subject.subject.subject_name,
      score: grade.score ? parseFloat(grade.score) : null,
      grade: grade.letter_grade,
      feedback: grade.feedback,
      is_late: grade.submission.submitted_at > grade.submission.assignment.due_date,
      status: grade.submission.status,
      submitted_at: grade.submission.submitted_at,
      max_score: grade.submission.assignment.max_score
    }));

    // Add student marks to response
    const studentMarksArray = Object.values(marksBySubject).map(mark => ({
      subject: mark.subject_name,
      class_name: mark.class_name,
      test: mark.marks.TEST,
      mid: mark.marks.MID,
      final: mark.marks.FINAL,
      assignment: mark.marks.ASSIGNMENT,
      other: mark.marks.OTHER,
      total: mark.total,
      letter_grade: mark.letter_grade
    }));

    res.json({
      assignment_grades: formattedGrades,
      student_marks: studentMarksArray
    });
  } catch (error) {
    logError('Error in getCurrentGrades:', error);
    res.status(500).json({ error: 'Failed to fetch grades' });
  }
};

exports.getGradeDistribution = async (req, res) => {
  try {
    const { childId } = req.params;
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

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(childId)
        }
      }
    });

    // Calculate average score
    const averageScore = grades.length > 0 
      ? grades.reduce((sum, g) => sum + parseFloat(g.score), 0) / grades.length 
      : 0;

    // Get attendance for attendance rate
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

    // Determine predicted grade and risk level
    const predictedGrade = averageScore >= 90 ? 'A' : averageScore >= 85 ? 'A-' : averageScore >= 80 ? 'B+' : averageScore >= 75 ? 'B' : averageScore >= 70 ? 'B-' : averageScore >= 65 ? 'C+' : averageScore >= 60 ? 'C' : 'F';
    const riskLevel = averageScore >= 80 ? 'LOW' : averageScore >= 65 ? 'MEDIUM' : 'HIGH';

    // Generate recommendation based on performance
    let recommendation = 'Continue maintaining good study habits.';
    if (averageScore < 70) {
      recommendation = 'Consider increasing study time and seeking additional help from teachers.';
    } else if (averageScore < 80) {
      recommendation = 'Focus on improving weak areas through consistent practice.';
    }

    // Return performance data format expected by frontend
    res.json({
      predicted_grade: predictedGrade,
      risk_level: riskLevel,
      average_score: Math.round(averageScore),
      recommendation: recommendation,
      attendance_rate: Math.round(attendanceRate)
    });
  } catch (error) {
    logError('Error in getGradeDistribution:', error);
    res.status(500).json({ error: 'Failed to fetch grade distribution' });
  }
};

exports.getSubjectPerformance = async (req, res) => {
  try {
    const { childId, subjectId } = req.params;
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

    const classSubject = await prisma.classSubject.findFirst({
      where: {
        subject_id: parseInt(subjectId),
        class_id: studentParent.student.current_class_id
      },
      include: {
        subject: true,
        teacher: {
          include: {
            user: true
          }
        }
      }
    });

    if (!classSubject) {
      return res.status(404).json({ error: 'Subject not found' });
    }

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject_id: classSubject.class_subject_id
          },
          student_id: parseInt(childId)
        }
      }
    });

    const currentGrade = grades.length > 0
      ? grades.reduce((sum, g) => sum + parseFloat(g.score), 0) / grades.length
      : null;

    // Real class-wide grades for average, rank, and total students
    const classGrades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject_id: classSubject.class_subject_id
          }
        }
      },
      include: {
        submission: {
          select: { student_id: true }
        }
      }
    });

    const studentScores = new Map();
    for (const g of classGrades) {
      const sid = g.submission.student_id;
      const entry = studentScores.get(sid) || { total: 0, count: 0 };
      entry.total += parseFloat(g.score);
      entry.count += 1;
      studentScores.set(sid, entry);
    }

    const averages = [...studentScores.entries()].map(([studentId, stats]) => ({
      studentId,
      avg: stats.total / stats.count,
    }));
    averages.sort((a, b) => b.avg - a.avg);

    const classAverage = averages.length > 0
      ? Math.round(averages.reduce((sum, item) => sum + item.avg, 0) / averages.length)
      : null;
    const rankIndex = averages.findIndex((item) => item.studentId === parseInt(childId));
    const rankInClass = rankIndex >= 0 ? rankIndex + 1 : null;
    const totalStudents = averages.length > 0
      ? averages.length
      : await prisma.student.count({ where: { current_class_id: studentParent.student.current_class_id } });

    // Real monthly performance history from graded submissions
    const byMonth = new Map();
    for (const g of grades) {
      if (!g.graded_at) continue;
      const monthKey = new Date(g.graded_at).toLocaleString('en-US', { month: 'short', year: '2-digit' });
      const entry = byMonth.get(monthKey) || { total: 0, count: 0, sortKey: new Date(g.graded_at).getTime() };
      entry.total += parseFloat(g.score);
      entry.count += 1;
      byMonth.set(monthKey, entry);
    }
    const performanceHistory = [...byMonth.entries()]
      .sort((a, b) => a[1].sortKey - b[1].sortKey)
      .map(([month, stats]) => ({
        month,
        score: Math.round(stats.total / stats.count),
      }));

    let trend = null;
    if (performanceHistory.length >= 2) {
      const prev = performanceHistory[performanceHistory.length - 2].score;
      const latest = performanceHistory[performanceHistory.length - 1].score;
      trend = latest > prev ? 'IMPROVING' : latest < prev ? 'DECLINING' : 'STABLE';
    }

    res.json({
      subject: {
        subject_id: classSubject.subject.subject_id,
        subject_name: classSubject.subject.subject_name,
        subject_code: classSubject.subject.subject_code,
        teacher_name: classSubject.teacher.user.full_name
      },
      current_grade: currentGrade !== null ? Math.round(currentGrade) : null,
      letter_grade: currentGrade === null
        ? null
        : currentGrade >= 90 ? 'A' : currentGrade >= 80 ? 'B+' : currentGrade >= 70 ? 'B' : 'C',
      class_average: classAverage,
      rank_in_class: rankInClass,
      total_students: totalStudents,
      trend,
      performance_history: performanceHistory
    });
  } catch (error) {
    logError('Error in getSubjectPerformance:', error);
    res.status(500).json({ error: 'Failed to fetch subject performance' });
  }
};

exports.getTermReports = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term } = req.query;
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

    // Mock term report data
    const reports = [
      {
        term: term || '2025/2026 - Semester 1',
        gpa: 3.2,
        average_grade: 82,
        subjects: [
          { subject: 'Mathematics', grade: 85, letter: 'B+' },
          { subject: 'English', grade: 92, letter: 'A-' },
          { subject: 'Physics', grade: 78, letter: 'B' }
        ],
        class_rank: 5,
        total_students: 40,
        attendance_rate: 88,
        conduct_grade: 'Good',
        pdf_url: `/reports/term-report-child${childId}.pdf`
      }
    ];

    res.json({ reports });
  } catch (error) {
    logError('Error in getTermReports:', error);
    res.status(500).json({ error: 'Failed to fetch term reports' });
  }
};

exports.getGradeHistory = async (req, res) => {
  try {
    const { childId } = req.params;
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

    // Mock historical data
    const history = [
      {
        academic_year: '2024/2025',
        terms: [
          { term: 'Semester 1', gpa: 3.0, average_grade: 80 },
          { term: 'Semester 2', gpa: 3.1, average_grade: 81 }
        ]
      },
      {
        academic_year: '2025/2026',
        terms: [
          { term: 'Semester 1', gpa: 3.2, average_grade: 82 }
        ]
      }
    ];

    res.json({ history });
  } catch (error) {
    logError('Error in getGradeHistory:', error);
    res.status(500).json({ error: 'Failed to fetch grade history' });
  }
};

exports.getClassComparison = async (req, res) => {
  try {
    const { childId } = req.params;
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

    // Mock comparison data
    const comparison = [
      { subject: 'Mathematics', child_score: 85, class_average: 78, difference: 7, percentile: 75 },
      { subject: 'English', child_score: 92, class_average: 85, difference: 7, percentile: 85 },
      { subject: 'Physics', child_score: 78, class_average: 75, difference: 3, percentile: 60 },
      { subject: 'Chemistry', child_score: 88, class_average: 82, difference: 6, percentile: 70 }
    ];

    res.json({ comparison });
  } catch (error) {
    logError('Error in getClassComparison:', error);
    res.status(500).json({ error: 'Failed to fetch class comparison' });
  }
};

exports.getSubjectRanks = async (req, res) => {
  try {
    const { childId } = req.params;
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

    // Mock rank data
    const ranks = [
      { subject: 'Mathematics', rank: 5, total_students: 40, percentile: 87.5 },
      { subject: 'English', rank: 3, total_students: 40, percentile: 92.5 },
      { subject: 'Physics', rank: 12, total_students: 40, percentile: 70 },
      { subject: 'Chemistry', rank: 8, total_students: 40, percentile: 80 }
    ];

    res.json({ ranks });
  } catch (error) {
    logError('Error in getSubjectRanks:', error);
    res.status(500).json({ error: 'Failed to fetch subject ranks' });
  }
};

exports.getProgressChart = async (req, res) => {
  try {
    const { childId } = req.params;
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

    // Mock chart data
    const chart_data = {
      labels: ['Aug 2024', 'Sep 2024', 'Oct 2024', 'Nov 2024', 'Dec 2024', 'Jan 2025'],
      datasets: [
        {
          label: 'Average Grade',
          data: [72, 78, 75, 80, 82, 85],
          color: '#10b981'
        }
      ]
    };

    res.json({ chart_data });
  } catch (error) {
    logError('Error in getProgressChart:', error);
    res.status(500).json({ error: 'Failed to fetch progress chart' });
  }
};
