const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 4. VIEW CHILD'S CONDUCT (READ-ONLY)
// ============================================

exports.getConductSummary = async (req, res) => {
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
            user: true,
            current_class: true
          }
        }
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get conduct grades for the student
    const conductGrades = await prisma.conductGrade.findMany({
      where: {
        student_id: parseInt(childId)
      },
      include: {
        conduct_comments: true
      },
      orderBy: {
        graded_at: 'desc'
      }
    });

    // Format for frontend
    const conductRecords = conductGrades.map(cg => ({
      student_id: studentParent.student.student_id,
      student_name: studentParent.student.user.full_name,
      class_id: studentParent.student.current_class_id,
      conduct_id: cg.conduct_id,
      term: cg.term,
      academic_year: cg.academic_year,
      graded_at: cg.graded_at,
      rating: Number(cg.rating),
      conduct: cg.grade,
      notes: cg.conduct_comments.length > 0 ? cg.conduct_comments.map(c => c.comment).join('; ') : cg.comments
    }));

    res.json(conductRecords);
  } catch (error) {
    logError('Error in getConductSummary:', error);
    res.status(500).json({ error: 'Failed to fetch conduct summary' });
  }
};

exports.getConductHistory = async (req, res) => {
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
          { term: 'Semester 1', grade: 'Good', rating: 3.5 },
          { term: 'Semester 2', grade: 'Excellent', rating: 4.2 }
        ]
      },
      {
        academic_year: '2025/2026',
        terms: [
          { term: 'Semester 1', grade: 'Good', rating: 3.8 }
        ]
      }
    ];

    res.json({ history });
  } catch (error) {
    logError('Error in getConductHistory:', error);
    res.status(500).json({ error: 'Failed to fetch conduct history' });
  }
};

exports.getConductComments = async (req, res) => {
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

    // Mock comments data
    const comments = [
      {
        teacher_name: 'Alicia Gomez',
        subject: 'Mathematics',
        comment: 'Excellent participation, respectful',
        date: '2025-10-01',
        term: '2025/2026 - Semester 1'
      },
      {
        teacher_name: 'Mr. Johnson',
        subject: 'English',
        comment: 'Needs to improve focus in class',
        date: '2025-10-05',
        term: '2025/2026 - Semester 1'
      }
    ];

    res.json({ comments });
  } catch (error) {
    logError('Error in getConductComments:', error);
    res.status(500).json({ error: 'Failed to fetch conduct comments' });
  }
};

exports.getConductIncidents = async (req, res) => {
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

    // Mock incidents data
    const incidents = [
      {
        incident_id: 1,
        date: '2025-09-15',
        type: 'Minor',
        description: 'Late to class',
        resolution: 'Warning issued',
        status: 'RESOLVED',
        reported_by: 'Teacher'
      }
    ];

    res.json({ incidents });
  } catch (error) {
    logError('Error in getConductIncidents:', error);
    res.status(500).json({ error: 'Failed to fetch conduct incidents' });
  }
};

exports.getConductTrends = async (req, res) => {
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

    // Mock trend data
    const trends = {
      chart_data: {
        labels: ['Aug 2024', 'Sep 2024', 'Oct 2024', 'Nov 2024', 'Dec 2024'],
        data: [3.2, 3.5, 3.8, 3.7, 4.0]
      },
      trend: 'IMPROVING'
    };

    res.json({ trends });
  } catch (error) {
    logError('Error in getConductTrends:', error);
    res.status(500).json({ error: 'Failed to fetch conduct trends' });
  }
};
