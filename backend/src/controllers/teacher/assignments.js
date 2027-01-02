const { prisma, logError, getTeacherId, calculateLetterGrade } = require('./shared');
const { emitNewNotifications } = require('../../utils/notificationEvents');

async function notifyAssignmentStudents(req, assignments) {
  try {
    const data = [];
    const uniqueTargets = new Set();
    for (const assignment of assignments) {
      let userIds = [];
      if (assignment.student?.user_id) {
        userIds = [assignment.student.user_id];
      } else {
        const students = await prisma.student.findMany({
          where: { current_class_id: assignment.class_subject.school_class.class_id },
          select: { user_id: true, user: { select: { is_active: true } } },
        });
        userIds = students.filter((student) => student.user?.is_active).map((student) => student.user_id);
      }

      for (const userId of userIds) {
        const target = `${assignment.assignment_id}:${userId}`;
        if (uniqueTargets.has(target)) continue;
        uniqueTargets.add(target);
        data.push({
          user_id: userId,
          type: 'ASSIGNMENT',
          title: `New assignment: ${assignment.title}`.slice(0, 200),
          content: `Due ${new Date(assignment.due_date).toLocaleString('en-US')}.`,
          is_read: false,
          is_sent: false,
          metadata: { assignment_id: assignment.assignment_id },
          link_url: `/student/assignments?highlight=${assignment.assignment_id}`,
        });
      }
    }

    if (data.length === 0) return;
    await prisma.notification.createMany({ data });
    emitNewNotifications(req.app.get('io'), [...new Set(data.map((item) => item.user_id))]);
  } catch (error) {
    logError('Assignment notification delivery failed:', error);
  }
}

// ============================================================
// ASSIGNMENT MANAGEMENT
// ============================================================

/**
 * Get All Assignments
 * GET /api/teacher/assignments
 */
async function getAssignments(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classSubjectId } = req.query;

    const whereClause = {
      class_subject: { teacher_id: teacherId }
    };

    if (classSubjectId) {
      whereClause.class_subject_id = parseInt(classSubjectId);
    }

    const assignments = await prisma.assignment.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        },
        student: {
          include: {
            user: {
              select: {
                user_id: true,
                full_name: true,
                email: true
              }
            }
          }
        },
        submissions: {
          include: {
            student: {
              include: { user: true }
            },
            grade: true
          }
        }
      },
      orderBy: { due_date: 'desc' }
    });

    res.json(assignments);
  } catch (error) {
    logError('Error fetching assignments:', error);
    res.status(500).json({ error: 'Failed to fetch assignments' });
  }
}


/**
 * Create Assignment
 * POST /api/teacher/assignments
 * Supports:
 *  - Single class-wide assignment
 *  - Multiple classes assignment (class_subject_ids: number[])
 *  - Individual assignments with different titles for different students (individual_assignments: Array<{ student_id, title, description?, max_score?, due_date? }>)
 *  - Single individual assignment (student_id: number)
 */
async function createAssignment(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const {
      class_subject_id,
      class_subject_ids,
      individual_assignments,
      student_id,
      title,
      description,
      due_date,
      max_score,
      attachments,
      allow_resubmission,
      resubmission_deadline,
      max_resubmissions
    } = req.body;

    // ========================================================
    // MODE 1: INDIVIDUAL ASSIGNMENTS WITH DIFFERENT TITLES FOR STUDENTS
    // ========================================================
    if (Array.isArray(individual_assignments) && individual_assignments.length > 0) {
      if (!class_subject_id || isNaN(parseInt(class_subject_id))) {
        return res.status(400).json({ error: 'Valid class subject ID is required for individual assignments' });
      }

      // Verify teacher has access to this class subject
      const classSubject = await prisma.classSubject.findUnique({
        where: { class_subject_id: parseInt(class_subject_id) }
      });

      if (!classSubject) {
        return res.status(404).json({ error: 'Class subject not found' });
      }

      if (classSubject.teacher_id !== teacherId) {
        return res.status(403).json({ error: 'Access denied to this class subject' });
      }

      const defaultDueDate = due_date ? new Date(due_date) : null;
      const defaultMaxScore = max_score !== undefined ? parseFloat(max_score) : 100;

      // Extract student IDs and verify they belong to this class
      const targetStudentIds = individual_assignments.map(item => parseInt(item.student_id)).filter(id => !isNaN(id));
      const enrolledStudents = await prisma.student.findMany({
        where: {
          student_id: { in: targetStudentIds },
          current_class_id: classSubject.class_id
        },
        select: { student_id: true }
      });
      const enrolledSet = new Set(enrolledStudents.map(s => s.student_id));

      const invalidStudent = targetStudentIds.find(id => !enrolledSet.has(id));
      if (invalidStudent) {
        return res.status(400).json({
          error: `Student ID ${invalidStudent} is not enrolled in class #${classSubject.class_id}`
        });
      }

      const createdList = [];
      for (const item of individual_assignments) {
        const itemDueDate = item.due_date ? new Date(item.due_date) : defaultDueDate;
        if (!itemDueDate || isNaN(itemDueDate.getTime()) || itemDueDate <= new Date()) {
          return res.status(400).json({ error: 'Due date must be a valid date in the future for each student assignment' });
        }

        const itemMaxScore = item.max_score !== undefined ? parseFloat(item.max_score) : defaultMaxScore;
        if (isNaN(itemMaxScore) || itemMaxScore <= 0 || itemMaxScore > 100) {
          return res.status(400).json({ error: 'Maximum score must be a number between 1 and 100' });
        }

        const itemTitle = (item.title || '').trim();
        if (!itemTitle || itemTitle.length < 3 || itemTitle.length > 200) {
          return res.status(400).json({ error: 'Each individual assignment title must be between 3 and 200 characters' });
        }

        const itemDesc = item.description !== undefined && item.description !== null && item.description.trim() !== ''
          ? item.description.trim()
          : (description ? description.trim() : null);

        const newAssign = await prisma.assignment.create({
          data: {
            class_subject_id: parseInt(class_subject_id),
            student_id: parseInt(item.student_id),
            title: itemTitle,
            description: itemDesc,
            due_date: itemDueDate,
            max_score: itemMaxScore,
            attachments: item.attachments || attachments || [],
            allow_resubmission: Boolean(allow_resubmission),
            resubmission_deadline: resubmission_deadline ? new Date(resubmission_deadline) : null,
            max_resubmissions: max_resubmissions ? parseInt(max_resubmissions) : 1
          },
          include: {
            class_subject: {
              include: { school_class: true, subject: true }
            },
            student: {
              include: {
                user: {
                  select: { user_id: true, full_name: true, email: true }
                }
              }
            }
          }
        });
        createdList.push(newAssign);
      }

      await notifyAssignmentStudents(req, createdList);
      return res.status(201).json({
        message: `Successfully created ${createdList.length} individual assignments`,
        count: createdList.length,
        assignments: createdList,
        assignment: createdList[0]
      });
    }

    // ========================================================
    // MODE 2: MULTIPLE CLASSES OR SINGLE CLASS-WIDE ASSIGNMENT
    // ========================================================
    const targetClassSubjectIds = Array.isArray(class_subject_ids) && class_subject_ids.length > 0
      ? class_subject_ids.map(id => parseInt(id)).filter(id => !isNaN(id))
      : class_subject_id && !isNaN(parseInt(class_subject_id))
      ? [parseInt(class_subject_id)]
      : [];

    if (targetClassSubjectIds.length === 0) {
      return res.status(400).json({ error: 'At least one valid class subject ID is required' });
    }

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 200) {
      return res.status(400).json({ error: 'Title must be between 3 and 200 characters' });
    }

    if (description && typeof description === 'string' && description.length > 2000) {
      return res.status(400).json({ error: 'Description cannot exceed 2000 characters' });
    }

    if (!due_date) {
      return res.status(400).json({ error: 'Due date is required' });
    }

    const parsedDueDate = new Date(due_date);
    if (isNaN(parsedDueDate.getTime())) {
      return res.status(400).json({ error: 'Invalid due date format' });
    }

    if (parsedDueDate <= new Date()) {
      return res.status(400).json({ error: 'Due date must be in the future' });
    }

    const parsedMaxScore = parseFloat(max_score);
    if (isNaN(parsedMaxScore) || parsedMaxScore <= 0 || parsedMaxScore > 100) {
      return res.status(400).json({ error: 'Maximum score must be a number between 1 and 100' });
    }

    if (allow_resubmission && resubmission_deadline) {
      const parsedResubDeadline = new Date(resubmission_deadline);
      if (isNaN(parsedResubDeadline.getTime())) {
        return res.status(400).json({ error: 'Invalid resubmission deadline format' });
      }
      if (parsedResubDeadline < parsedDueDate) {
        return res.status(400).json({ error: 'Resubmission deadline must be after the original due date' });
      }
    }

    if (max_resubmissions !== undefined) {
      const parsedMaxResub = parseInt(max_resubmissions);
      if (isNaN(parsedMaxResub) || parsedMaxResub < 1 || parsedMaxResub > 10) {
        return res.status(400).json({ error: 'Maximum resubmissions must be an integer between 1 and 10' });
      }
    }

    // Verify teacher has access to all requested class subjects
    const classSubjects = await prisma.classSubject.findMany({
      where: {
        class_subject_id: { in: targetClassSubjectIds },
        teacher_id: teacherId
      },
      include: { school_class: true, subject: true }
    });

    if (classSubjects.length !== targetClassSubjectIds.length) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to one or more of the selected classes' });
    }

    const createdList = [];
    for (const cs of classSubjects) {
      const newAssign = await prisma.assignment.create({
        data: {
          class_subject_id: cs.class_subject_id,
          student_id: student_id ? parseInt(student_id) : null,
          title: title.trim(),
          description: description ? description.trim() : null,
          due_date: parsedDueDate,
          max_score: parsedMaxScore,
          attachments: attachments || [],
          allow_resubmission: Boolean(allow_resubmission),
          resubmission_deadline: resubmission_deadline ? new Date(resubmission_deadline) : null,
          max_resubmissions: max_resubmissions ? parseInt(max_resubmissions) : 1
        },
        include: {
          class_subject: {
            include: { school_class: true, subject: true }
          },
          student: {
            include: {
              user: {
                select: { user_id: true, full_name: true, email: true }
              }
            }
          }
        }
      });
      createdList.push(newAssign);
    }

    await notifyAssignmentStudents(req, createdList);
    if (createdList.length === 1 && !Array.isArray(class_subject_ids)) {
      return res.status(201).json(createdList[0]);
    }

    res.status(201).json({
      message: `Successfully created assignment for ${createdList.length} classes`,
      count: createdList.length,
      assignments: createdList,
      assignment: createdList[0]
    });
  } catch (error) {
    logError('Error creating assignment:', error);
    res.status(500).json({ error: 'Failed to create assignment' });
  }
}


/**
 * Update Assignment
 * PUT /api/teacher/assignments/:assignmentId
 */
async function updateAssignment(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { assignmentId } = req.params;
    const {
      title,
      description,
      due_date,
      max_score,
      attachments,
      allow_resubmission,
      resubmission_deadline,
      max_resubmissions
    } = req.body;

    if (!assignmentId || isNaN(parseInt(assignmentId))) {
      return res.status(400).json({ error: 'Valid assignment ID is required' });
    }

    if (title !== undefined && (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 200)) {
      return res.status(400).json({ error: 'Title must be between 3 and 200 characters' });
    }

    if (description !== undefined && typeof description === 'string' && description.length > 2000) {
      return res.status(400).json({ error: 'Description cannot exceed 2000 characters' });
    }

    let parsedDueDate;
    if (due_date !== undefined) {
      parsedDueDate = new Date(due_date);
      if (isNaN(parsedDueDate.getTime())) {
        return res.status(400).json({ error: 'Invalid due date format' });
      }
    }

    let parsedMaxScore;
    if (max_score !== undefined) {
      parsedMaxScore = parseFloat(max_score);
      if (isNaN(parsedMaxScore) || parsedMaxScore <= 0 || parsedMaxScore > 100) {
        return res.status(400).json({ error: 'Maximum score must be a number between 1 and 100' });
      }
    }

    // Verify teacher owns this assignment
    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) },
      include: { class_subject: true }
    });

    if (!assignment || assignment.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.assignment.update({
      where: { assignment_id: parseInt(assignmentId) },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(description !== undefined && { description: description ? description.trim() : null }),
        ...(parsedDueDate !== undefined && { due_date: parsedDueDate }),
        ...(parsedMaxScore !== undefined && { max_score: parsedMaxScore }),
        ...(attachments !== undefined && { attachments }),
        ...(allow_resubmission !== undefined && { allow_resubmission: Boolean(allow_resubmission) }),
        ...(resubmission_deadline !== undefined && { resubmission_deadline: resubmission_deadline ? new Date(resubmission_deadline) : null }),
        ...(max_resubmissions !== undefined && { max_resubmissions: parseInt(max_resubmissions) })
      },
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        }
      }
    });

    res.json(updated);
  } catch (error) {
    logError('Error updating assignment:', error);
    res.status(500).json({ error: 'Failed to update assignment' });
  }
}


/**
 * Delete Assignment
 * DELETE /api/teacher/assignments/:assignmentId
 */
async function deleteAssignment(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { assignmentId } = req.params;

    // Verify teacher owns this assignment
    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) },
      include: { class_subject: true }
    });

    if (!assignment || assignment.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await prisma.assignment.delete({
      where: { assignment_id: parseInt(assignmentId) }
    });

    res.json({ message: 'Assignment deleted successfully' });
  } catch (error) {
    logError('Error deleting assignment:', error);
    res.status(500).json({ error: 'Failed to delete assignment' });
  }
}


/**
 * Grade Assignment Submission
 * POST /api/teacher/assignments/:assignmentId/grade
 */
async function gradeSubmission(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { assignmentId } = req.params;
    const { submission_id, score, letter_grade, feedback } = req.body;

    if (!assignmentId || isNaN(parseInt(assignmentId))) {
      return res.status(400).json({ error: 'Valid assignment ID is required' });
    }

    if (!submission_id || isNaN(parseInt(submission_id))) {
      return res.status(400).json({ error: 'Valid submission ID is required' });
    }

    // Verify teacher owns this assignment
    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) },
      include: { class_subject: true }
    });

    if (!assignment || assignment.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const parsedScore = parseFloat(score);
    if (isNaN(parsedScore) || parsedScore < 0 || parsedScore > assignment.max_score) {
      return res.status(400).json({ error: `Score must be a number between 0 and ${assignment.max_score}` });
    }

    if (feedback && typeof feedback === 'string' && feedback.length > 1000) {
      return res.status(400).json({ error: 'Feedback cannot exceed 1000 characters' });
    }

    // Verify submission belongs to this assignment
    const submission = await prisma.submission.findUnique({
      where: { submission_id: parseInt(submission_id) }
    });

    if (!submission || submission.assignment_id !== assignment.assignment_id) {
      return res.status(404).json({ error: 'Submission not found for this assignment' });
    }

    const calculatedLetter = letter_grade || calculateLetterGrade((parsedScore / assignment.max_score) * 100);

    // Check if grade already exists
    const existingGrade = await prisma.grade.findUnique({
      where: { submission_id: parseInt(submission_id) }
    });

    let grade;
    if (existingGrade) {
      grade = await prisma.grade.update({
        where: { submission_id: parseInt(submission_id) },
        data: {
          score: parsedScore,
          letter_grade: calculatedLetter,
          feedback: feedback ? feedback.trim() : null,
          graded_by: teacherId,
          graded_at: new Date()
        }
      });
    } else {
      grade = await prisma.grade.create({
        data: {
          submission_id: parseInt(submission_id),
          score: parsedScore,
          letter_grade: calculatedLetter,
          feedback: feedback ? feedback.trim() : null,
          graded_by: teacherId
        }
      });
    }

    res.json(grade);
  } catch (error) {
    logError('Error grading submission:', error);
    res.status(500).json({ error: 'Failed to grade submission' });
  }
}


/**
 * Bulk Grade Assignments
 * POST /api/teacher/assignments/:assignmentId/bulk-grade
 */
async function bulkGradeAssignments(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { assignmentId } = req.params;
    const { grades } = req.body; // Array of { submission_id, score, letter_grade, feedback }

    if (!assignmentId || isNaN(parseInt(assignmentId))) {
      return res.status(400).json({ error: 'Valid assignment ID is required' });
    }

    if (!grades || !Array.isArray(grades) || grades.length === 0) {
      return res.status(400).json({ error: 'Grades array must contain at least one submission' });
    }

    // Verify teacher owns this assignment
    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) },
      include: { class_subject: true }
    });

    if (!assignment || assignment.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    for (const g of grades) {
      if (!g.submission_id || isNaN(parseInt(g.submission_id))) {
        return res.status(400).json({ error: 'Each grade entry must have a valid submission_id' });
      }
      const parsedScore = parseFloat(g.score);
      if (isNaN(parsedScore) || parsedScore < 0 || parsedScore > assignment.max_score) {
        return res.status(400).json({ error: `Score for submission #${g.submission_id} must be between 0 and ${assignment.max_score}` });
      }
      if (g.feedback && typeof g.feedback === 'string' && g.feedback.length > 1000) {
        return res.status(400).json({ error: `Feedback for submission #${g.submission_id} cannot exceed 1000 characters` });
      }
    }

    const results = await Promise.all(grades.map(g => {
      const parsedScore = parseFloat(g.score);
      const calculatedLetter = g.letter_grade || calculateLetterGrade((parsedScore / assignment.max_score) * 100);
      return prisma.grade.upsert({
        where: { submission_id: parseInt(g.submission_id) },
        update: {
          score: parsedScore,
          letter_grade: calculatedLetter,
          feedback: g.feedback ? g.feedback.trim() : null,
          graded_by: teacherId,
          graded_at: new Date()
        },
        create: {
          submission_id: parseInt(g.submission_id),
          score: parsedScore,
          letter_grade: calculatedLetter,
          feedback: g.feedback ? g.feedback.trim() : null,
          graded_by: teacherId
        }
      });
    }));

    res.json(results);
  } catch (error) {
    logError('Error bulk grading:', error);
    res.status(500).json({ error: 'Failed to bulk grade' });
  }
}

module.exports = {
  getAssignments,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  gradeSubmission,
  bulkGradeAssignments,
};
