const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 7. VIEW CHILD'S EXAM RESULTS (READ-ONLY)
// ============================================

exports.getExamSchedule = async (req, res) => {
  try {
    const { childId } = req.params;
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
            current_class: true,
            user: true
          }
        }
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const exams = await prisma.exam.findMany({
      where: {
        class_subject: {
          class_id: studentParent.student.current_class_id
        },
        exam_date: {
          gte: new Date()
        },
        status: 'APPROVED'
      },
      include: {
        class_subject: {
          include: {
            subject: true
          }
        }
      },
      orderBy: { exam_date: 'asc' }
    });

    res.json({
      exams: exams.map(e => ({
        exam_id: e.exam_id,
        subject: e.class_subject.subject.subject_name,
        exam_type: e.exam_type,
        date: e.exam_date.toISOString().split('T')[0],
        time: `${e.exam_date.toTimeString().slice(0, 5)}-${new Date(e.exam_date.getTime() + e.duration_minutes * 60000).toTimeString().slice(0, 5)}`,
        venue: 'Room 101',
        duration_minutes: e.duration_minutes
      }))
    });
  } catch (error) {
    logError('Error in getExamSchedule:', error);
    res.status(500).json({ error: 'Failed to fetch exam schedule' });
  }
};

exports.getExamResults = async (req, res) => {
  try {
    const { childId } = req.params;
    const { exam_type, term } = req.query;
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

    const whereClause = {
      student_id: parseInt(childId)
    };

    if (exam_type) {
      whereClause.exam = {
        exam_type: exam_type
      };
    }

    const examResults = await prisma.examResult.findMany({
      where: whereClause,
      include: {
        exam: {
          include: {
            class_subject: {
              include: {
                subject: true
              }
            }
          }
        }
      },
      orderBy: { graded_at: 'desc' }
    });

    res.json({
      results: examResults.map(er => ({
        exam_id: er.exam_id,
        subject: er.exam.class_subject.subject.subject_name,
        exam_type: er.exam.exam_type,
        score: parseFloat(er.score),
        max_score: parseFloat(er.exam.total_marks),
        percentage: Math.round((parseFloat(er.score) / parseFloat(er.exam.total_marks)) * 100),
        letter_grade: er.letter_grade,
        class_average: parseFloat(er.score) - 5, // Mock
        remarks: er.remarks,
        exam_date: er.exam.exam_date.toISOString().split('T')[0]
      }))
    });
  } catch (error) {
    logError('Error in getExamResults:', error);
    res.status(500).json({ error: 'Failed to fetch exam results' });
  }
};

exports.getNationalExamResults = async (req, res) => {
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

    // Mock national exam results
    const national_exams = [
      {
        exam_type: 'EGSECE',
        grade_level: 'Grade 10',
        year: '2024',
        subjects: [
          { subject: 'Mathematics', score: 85, grade: 'A' },
          { subject: 'English', score: 90, grade: 'A' },
          { subject: 'Physics', score: 78, grade: 'B' },
          { subject: 'Chemistry', score: 82, grade: 'A' }
        ],
        overall_grade: 'A',
        division: 1
      }
    ];

    res.json({ national_exams });
  } catch (error) {
    logError('Error in getNationalExamResults:', error);
    res.status(500).json({ error: 'Failed to fetch national exam results' });
  }
};

exports.getExamPerformanceAnalysis = async (req, res) => {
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

    // Mock analysis data
    const analysis = {
      chart_data: {
        labels: ['Mathematics', 'English', 'Physics', 'Chemistry'],
        child_scores: [82, 90, 75, 88],
        class_averages: [78, 85, 72, 80]
      },
      summary: {
        above_average_subjects: 3,
        below_average_subjects: 1,
        overall_performance: 'ABOVE_AVERAGE'
      }
    };

    res.json({ analysis });
  } catch (error) {
    logError('Error in getExamPerformanceAnalysis:', error);
    res.status(500).json({ error: 'Failed to fetch exam performance analysis' });
  }
};

exports.downloadExamReport = async (req, res) => {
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

    // Mock file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=exam-report-child${childId}.pdf`);
    res.send('Mock exam report PDF');
  } catch (error) {
    logError('Error in downloadExamReport:', error);
    res.status(500).json({ error: 'Failed to download exam report' });
  }
};
