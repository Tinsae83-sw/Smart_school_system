const { prisma, logError, assignmentsForStudent, getParentId } = require('./shared');
const { roundOrNull, toPercentage } = require('../../utils/scores');

// ============================================
// 6. VIEW CHILD'S ASSIGNMENTS & SUBMISSIONS (READ-ONLY)
// ============================================

exports.getCurrentAssignments = async (req, res) => {
  try {
    const { childId } = req.params;
    const { status, subject_id } = req.query;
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

    const whereClause = assignmentsForStudent(studentParent.student);

    if (subject_id) {
      whereClause.class_subject = { ...whereClause.class_subject, subject_id: parseInt(subject_id) };
    }

    const assignments = await prisma.assignment.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            subject: true,
            teacher: {
              include: {
                user: true
              }
            }
          }
        },
        submissions: {
          where: { student_id: parseInt(childId) },
          include: {
            grade: true
          },
          orderBy: { resubmission_number: 'desc' }
        }
      },
      orderBy: { due_date: 'asc' }
    });

    let filteredAssignments = assignments;
    if (status) {
      const now = new Date();
      filteredAssignments = assignments.filter(a => {
        const hasSubmission = a.submissions.length > 0;
        const isOverdue = new Date(a.due_date) < now;
        
        if (status === 'OPEN') return !hasSubmission && !isOverdue;
        if (status === 'SUBMITTED') return hasSubmission && !a.submissions[0].grade;
        if (status === 'GRADED') return hasSubmission && a.submissions[0].grade;
        if (status === 'CLOSED') return !hasSubmission && isOverdue;
        return true;
      });
    }

    // Return array format for frontend
    res.json(filteredAssignments.map(a => {
      const submission = a.submissions[0];
      const now = new Date();
      const dueDate = new Date(a.due_date);
      
      // Map status to frontend expectations
      let assignmentStatus;
      if (submission) {
        assignmentStatus = submission.grade ? 'GRADED' : 'SUBMITTED';
      } else {
        assignmentStatus = dueDate < now ? 'CLOSED' : 'OPEN';
      }
      
      return {
        assignment_id: a.assignment_id,
        title: a.title,
        subject: a.class_subject.subject.subject_name,
        subject_code: a.class_subject.subject.subject_code,
        teacher_name: a.class_subject.teacher.user.full_name,
        due_date: a.due_date,
        max_score: parseFloat(a.max_score),
        description: a.description || null,
        attachments: a.attachments,
        status: assignmentStatus,
        submission: submission ? {
          submitted_at: submission.submitted_at,
          is_late: submission.is_late,
          score: submission.grade ? parseFloat(submission.grade.score) : null,
          percent: submission.grade ? roundOrNull(toPercentage(submission.grade.score, a.max_score)) : null,
          grade: submission.grade?.letter_grade || null,
          feedback: submission.grade?.feedback || null,
          file_url: submission.file_url || null
        } : null
      };
    }));
  } catch (error) {
    logError('Error in getCurrentAssignments:', error);
    res.status(500).json({ error: 'Failed to fetch assignments' });
  }
};

exports.getAssignmentDeadlines = async (req, res) => {
  try {
    const { childId } = req.params;
    const { month = new Date().getMonth() + 1, year = new Date().getFullYear() } = req.query;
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

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const assignments = await prisma.assignment.findMany({
      where: {
        ...assignmentsForStudent(studentParent.student),
        due_date: {
          gte: startDate,
          lte: endDate
        }
      },
      include: {
        class_subject: {
          include: {
            subject: true
          }
        }
      },
      orderBy: { due_date: 'asc' }
    });

    // Group by date
    const deadlines = {};
    assignments.forEach(a => {
      const dateKey = a.due_date.toISOString().split('T')[0];
      if (!deadlines[dateKey]) {
        deadlines[dateKey] = [];
      }
      deadlines[dateKey].push({
        assignment_id: a.assignment_id,
        title: a.title,
        subject: a.class_subject.subject.subject_name,
        due_time: a.due_date.toTimeString().slice(0, 5)
      });
    });

    res.json({
      deadlines: Object.entries(deadlines).map(([date, assignments]) => ({
        date,
        assignments
      }))
    });
  } catch (error) {
    logError('Error in getAssignmentDeadlines:', error);
    res.status(500).json({ error: 'Failed to fetch assignment deadlines' });
  }
};

exports.getSubmittedAssignments = async (req, res) => {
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

    const submissions = await prisma.submission.findMany({
      where: {
        student_id: parseInt(childId)
      },
      include: {
        assignment: {
          include: {
            class_subject: {
              include: {
                subject: true
              }
            }
          }
        },
        grade: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json({
      submissions: submissions.map(s => ({
        assignment_id: s.assignment_id,
        title: s.assignment.title,
        subject: s.assignment.class_subject.subject.subject_name,
        submitted_at: s.submitted_at,
        is_late: s.is_late,
        score: s.grade ? parseFloat(s.grade.score) : null,
        grade: s.grade?.letter_grade || null,
        feedback: s.grade?.feedback || null,
        file_url: s.file_url
      }))
    });
  } catch (error) {
    logError('Error in getSubmittedAssignments:', error);
    res.status(500).json({ error: 'Failed to fetch submitted assignments' });
  }
};

exports.getAssignmentScores = async (req, res) => {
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

    res.json({
      scores: grades.map(g => ({
        assignment_id: g.submission.assignment_id,
        title: g.submission.assignment.title,
        subject: g.submission.assignment.class_subject.subject.subject_name,
        score: parseFloat(g.score),
        max_score: parseFloat(g.submission.assignment.max_score),
        percentage: Math.round((parseFloat(g.score) / parseFloat(g.submission.assignment.max_score)) * 100),
        grade: g.letter_grade,
        graded_at: g.graded_at
      }))
    });
  } catch (error) {
    logError('Error in getAssignmentScores:', error);
    res.status(500).json({ error: 'Failed to fetch assignment scores' });
  }
};

exports.getMissingAssignments = async (req, res) => {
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

    const assignments = await prisma.assignment.findMany({
      where: assignmentsForStudent(studentParent.student),
      include: {
        class_subject: { include: { subject: true } },
        submissions: {
          where: { student_id: parseInt(childId) }
        }
      }
    });

    const now = new Date();
    const missing = assignments
      .filter(a => a.submissions.length === 0 && new Date(a.due_date) < now)
      .map(a => {
        const dueDate = new Date(a.due_date);
        const daysOverdue = Math.ceil((now - dueDate) / (1000 * 60 * 60 * 24));
        
        return {
          assignment_id: a.assignment_id,
          title: a.title,
          subject: a.class_subject.subject.subject_name,
          due_date: a.due_date,
          days_overdue: daysOverdue,
          status: 'OVERDUE'
        };
      });

    res.json({ missing });
  } catch (error) {
    logError('Error in getMissingAssignments:', error);
    res.status(500).json({ error: 'Failed to fetch missing assignments' });
  }
};

exports.downloadAssignmentFiles = async (req, res) => {
  try {
    const { childId, assignmentId } = req.params;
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

    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) }
    });

    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    // Mock file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=assignment-${assignmentId}-files.pdf`);
    res.send('Mock assignment files');
  } catch (error) {
    logError('Error in downloadAssignmentFiles:', error);
    res.status(500).json({ error: 'Failed to download assignment files' });
  }
};
