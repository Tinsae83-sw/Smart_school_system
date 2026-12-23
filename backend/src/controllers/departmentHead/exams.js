const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== EXAM MANAGEMENT ====================

/**
 * Get Department Exams
 * GET /api/department-head/exams
 */
async function getExams(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exams = await prisma.exam.findMany({
      where: {
        class_subject: {
          teacher: { department: deptHead.department }
        }
      },
      include: {
        class_subject: {
          include: { subject: true, school_class: true }
        },
        creator: { select: { full_name: true } },
        approver: { select: { full_name: true } },
        exam_invigilators: {
          include: { teacher: { include: { user: true } } }
        }
      },
      orderBy: { exam_date: 'desc' }
    });

    res.json(exams.map(e => ({
      exam_id: e.exam_id,
      title: e.title,
      type: e.exam_type,
      subject: e.class_subject.subject.subject_name,
      class: e.class_subject.school_class.class_name,
      exam_date: e.exam_date,
      duration_minutes: e.duration_minutes,
      total_marks: Number(e.total_marks),
      status: e.status,
      created_by: e.creator.full_name,
      approved_by: e.approver?.full_name,
      invigilators: e.exam_invigilators.map(i => i.teacher.user.full_name)
    })));
  } catch (error) {
    logError('Error getting exams:', error);
    res.status(500).json({ error: 'Failed to get exams' });
  }
}

/**
 * Create Exam
 * POST /api/department-head/exams
 */
async function createExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, exam_type, grade, selected_subjects, exam_date, duration_minutes, total_marks } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Find classes matching the grade
    const classes = await prisma.schoolClass.findMany({
      where: {
        class_name: {
          contains: `Grade ${grade}`
        }
      }
    });

    const classIds = classes.map(c => c.class_id);

    // Get class subjects for these classes and selected subjects that belong to department
    const classSubjects = await prisma.classSubject.findMany({
      where: {
        class_id: { in: classIds },
        subject_id: { in: selected_subjects },
        teacher: { department: deptHead.department }
      },
      include: {
        subject: true,
        school_class: true
      }
    });

    if (classSubjects.length === 0) {
      return res.status(400).json({ error: 'No class subjects found for the selected grade and subjects in your department' });
    }

    // Create exams for each class subject
    const exams = await Promise.all(
      classSubjects.map(classSubject =>
        prisma.exam.create({
          data: {
            class_subject_id: classSubject.class_subject_id,
            title,
            exam_type,
            exam_date: new Date(exam_date),
            duration_minutes: parseInt(duration_minutes),
            total_marks: parseFloat(total_marks),
            created_by: user_id,
            status: 'PENDING_APPROVAL'
          },
          include: {
            class_subject: {
              include: { subject: true, school_class: true }
            }
          }
        })
      )
    );

    res.status(201).json({ message: `${exams.length} exam(s) created successfully`, exams });
  } catch (error) {
    logError('Error creating exam:', error);
    res.status(500).json({ error: 'Failed to create exam' });
  }
}

/**
 * Approve Exam
 * PUT /api/department-head/exams/:id/approve
 */
async function approveExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const updated = await prisma.exam.update({
      where: { exam_id: parseInt(id) },
      data: {
        status: 'APPROVED',
        approved_by: user_id,
        approved_at: new Date()
      }
    });

    res.json({ message: 'Exam approved successfully', exam: updated });
  } catch (error) {
    logError('Error approving exam:', error);
    res.status(500).json({ error: 'Failed to approve exam' });
  }
}

/**
 * Assign Exam Invigilator
 * POST /api/department-head/exams/:id/invigilators
 */
async function assignInvigilator(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { teacher_id } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const invigilator = await prisma.examInvigilator.create({
      data: {
        exam_id: parseInt(id),
        teacher_id: parseInt(teacher_id)
      },
      include: {
        teacher: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Invigilator assigned successfully', invigilator });
  } catch (error) {
    logError('Error assigning invigilator:', error);
    res.status(500).json({ error: 'Failed to assign invigilator' });
  }
}

/**
 * Get Exam Results
 * GET /api/department-head/exams/:id/results
 */
async function getExamResults(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) },
      include: {
        student: { include: { user: true } }
      }
    });

    const passCount = results.filter(r => Number(r.score) >= Number(exam.total_marks) * 0.5).length;
    const avgScore = results.length > 0
      ? results.reduce((sum, r) => sum + Number(r.score), 0) / results.length
      : 0;

    res.json({
      exam_id: exam.exam_id,
      title: exam.title,
      total_marks: Number(exam.total_marks),
      total_students: results.length,
      pass_count: passCount,
      pass_rate: results.length > 0 ? Math.round((passCount / results.length) * 100) : 0,
      average_score: Math.round(avgScore),
      results: results.map(r => ({
        student_name: r.student.user.full_name,
        score: Number(r.score),
        letter_grade: r.letter_grade,
      }))
    });
  } catch (error) {
    logError('Error fetching exam results:', error);
    res.status(500).json({ error: 'Failed to fetch exam results' });
  }
}

/**
 * Delete Exam
 * DELETE /api/department-head/exams/:id
 */
async function deleteExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    // Delete exam results first
    await prisma.examResult.deleteMany({
      where: { exam_id: parseInt(id) }
    });

    // Delete exam
    await prisma.exam.delete({
      where: { exam_id: parseInt(id) }
    });

    res.json({ message: 'Exam deleted successfully' });
  } catch (error) {
    logError('Error deleting exam:', error);
    res.status(500).json({ error: 'Failed to delete exam' });
  }
}

/**
 * Update Exam
 * PUT /api/department-head/exams/:id
 */
async function updateExam(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { title, exam_type, exam_date, duration_minutes, total_marks } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(id) },
      include: { class_subject: { include: { teacher: true } } }
    });

    if (!exam || exam.class_subject.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Exam not found in your department' });
    }

    const updatedExam = await prisma.exam.update({
      where: { exam_id: parseInt(id) },
      data: {
        title: title || exam.title,
        exam_type: exam_type || exam.exam_type,
        exam_date: exam_date ? new Date(exam_date) : exam.exam_date,
        duration_minutes: duration_minutes ? parseInt(duration_minutes) : exam.duration_minutes,
        total_marks: total_marks ? parseFloat(total_marks) : exam.total_marks
      },
      include: {
        class_subject: {
          include: { subject: true, school_class: true }
        }
      }
    });

    res.json({ message: 'Exam updated successfully', exam: updatedExam });
  } catch (error) {
    logError('Error updating exam:', error);
    res.status(500).json({ error: 'Failed to update exam' });
  }
}

module.exports = {
  getExams,
  createExam,
  approveExam,
  assignInvigilator,
  getExamResults,
  deleteExam,
  updateExam,
};
