const { prisma, logError, getTeacherId, getAcademicYearString } = require('./shared');


// ============================================================
// EXAMINATION MANAGEMENT
// ============================================================

/**
 * Get Exams
 * GET /api/teacher/exams
 */
async function getExams(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.query;

    const whereClause = {
      class_subject: { teacher_id: teacherId }
    };

    if (classId) {
      whereClause.class_subject.class_id = parseInt(classId);
    }

    const exams = await prisma.exam.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        },
        creator: {
          select: {
            full_name: true
          }
        }
      },
      orderBy: { exam_date: 'desc' }
    });

    res.json(exams);
  } catch (error) {
    logError('Error fetching exams:', error);
    res.status(500).json({ error: 'Failed to fetch exams' });
  }
}


/**
 * Create Exam
 * POST /api/teacher/exams
 */
async function createExam(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const {
      class_subject_id,
      title,
      exam_type,
      exam_date,
      duration_minutes,
      total_marks
    } = req.body;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findUnique({
      where: {
        class_subject_id: parseInt(class_subject_id)
      }
    });

    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject not found' });
    }

    if (classSubject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const exam = await prisma.exam.create({
      data: {
        class_subject_id: parseInt(class_subject_id),
        title,
        exam_type,
        exam_date: new Date(exam_date),
        duration_minutes: parseInt(duration_minutes),
        total_marks: parseFloat(total_marks),
        created_by: teacherId,
        status: 'DRAFT'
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

    res.status(201).json(exam);
  } catch (error) {
    logError('Error creating exam:', error);
    res.status(500).json({ error: 'Failed to create exam' });
  }
}


/**
 * Submit Exam for Approval
 * POST /api/teacher/exams/:examId/submit
 */
async function submitExam(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { examId } = req.params;

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(examId) }
    });

    if (!exam || exam.created_by !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.exam.update({
      where: { exam_id: parseInt(examId) },
      data: { status: 'PENDING_APPROVAL' }
    });

    res.json(updated);
  } catch (error) {
    logError('Error submitting exam:', error);
    res.status(500).json({ error: 'Failed to submit exam' });
  }
}


/**
 * Get Exam Results
 * GET /api/teacher/exams/:examId/results
 */
async function getExamResults(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { examId } = req.params;

    const exam = await prisma.exam.findUnique({
      where: { exam_id: parseInt(examId) },
      include: { class_subject: true }
    });

    if (!exam || exam.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(examId) },
      include: {
        student: {
          include: { user: true }
        }
      }
    });

    // Calculate statistics
    const scores = results.map(r => parseFloat(r.score));
    const average = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : 0;
    const highest = scores.length > 0 ? Math.max(...scores) : 0;
    const lowest = scores.length > 0 ? Math.min(...scores) : 0;
    const passCount = results.filter(r => parseFloat(r.score) >= parseFloat(exam.total_marks) * 0.5).length;
    const passRate = results.length > 0 ? ((passCount / results.length) * 100).toFixed(1) : 0;

    res.json({
      results,
      statistics: {
        total: results.length,
        average: parseFloat(average),
        highest,
        lowest,
        passCount,
        passRate: parseFloat(passRate)
      }
    });
  } catch (error) {
    logError('Error fetching exam results:', error);
    res.status(500).json({ error: 'Failed to fetch exam results' });
  }
}


// ============================================================
// PEER EVALUATION
// ============================================================

/**
 * Get Peer Evaluation Forms
 * GET /api/teacher/peer-evaluation-forms
 */
async function getPeerEvaluationForms(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    const forms = await prisma.peerEvaluationForm.findMany({
      where: { created_by: teacherId, is_active: true },
      include: {
        creator: {
          select: {
            full_name: true
          }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(forms);
  } catch (error) {
    logError('Error fetching peer evaluation forms:', error);
    res.status(500).json({ error: 'Failed to fetch forms' });
  }
}


/**
 * Create Peer Evaluation Form
 * POST /api/teacher/peer-evaluation-forms
 */
async function createPeerEvaluationForm(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { title, description, criteria } = req.body;

    const form = await prisma.peerEvaluationForm.create({
      data: {
        title,
        description,
        criteria,
        created_by: teacherId
      }
    });

    res.status(201).json(form);
  } catch (error) {
    logError('Error creating peer evaluation form:', error);
    res.status(500).json({ error: 'Failed to create form' });
  }
}


/**
 * Assign Peer Evaluation
 * POST /api/teacher/peer-evaluation-forms/:formId/assign
 */
async function assignPeerEvaluation(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { formId } = req.params;
    const { class_id, term } = req.body;

    // Verify teacher has access to this class
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(class_id)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get students in the class
    const students = await prisma.student.findMany({
      where: { current_class_id: parseInt(class_id) }
    });

    // Create peer evaluations (each student evaluates every other student)
    const evaluations = [];
    for (const evaluator of students) {
      for (const evaluatee of students) {
        if (evaluator.student_id !== evaluatee.student_id) {
          const evaluation = await prisma.studentPeerEvaluation.create({
            data: {
              student_id: evaluatee.student_id,
              evaluator_id: evaluator.student_id,
              class_id: parseInt(class_id),
              term,
              academic_year: getAcademicYearString()
            }
          });
          evaluations.push(evaluation);
        }
      }
    }

    res.json({ message: 'Peer evaluations assigned', count: evaluations.length });
  } catch (error) {
    logError('Error assigning peer evaluation:', error);
    res.status(500).json({ error: 'Failed to assign peer evaluation' });
  }
}


/**
 * Get Peer Evaluation Results
 * GET /api/teacher/peer-evaluation-results/:classId
 */
async function getPeerEvaluationResults(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;
    const { term } = req.query;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const whereClause = { class_id: parseInt(classId) };
    if (term) whereClause.term = term;

    const evaluations = await prisma.studentPeerEvaluation.findMany({
      where: whereClause,
      include: {
        evaluated_student: {
          include: { user: true }
        }
      }
    });

    // Aggregate results by student
    const aggregated = {};
    evaluations.forEach(evaluation => {
      if (!aggregated[evaluation.student_id]) {
        aggregated[evaluation.student_id] = {
          student_id: evaluation.student_id,
          student_name: evaluation.evaluated_student.user.full_name,
          evaluations: [],
          average_teamwork: 0,
          average_participation: 0,
          average_collaboration: 0,
          average_respect: 0,
          average_overall: 0
        };
      }
      aggregated[evaluation.student_id].evaluations.push(evaluation);
    });

    // Calculate averages
    Object.values(aggregated).forEach(student => {
      const count = student.evaluations.length;
      student.average_teamwork = (student.evaluations.reduce((sum, e) => sum + parseFloat(e.teamwork_score), 0) / count).toFixed(2);
      student.average_participation = (student.evaluations.reduce((sum, e) => sum + parseFloat(e.participation_score), 0) / count).toFixed(2);
      student.average_collaboration = (student.evaluations.reduce((sum, e) => sum + parseFloat(e.collaboration_score), 0) / count).toFixed(2);
      student.average_respect = (student.evaluations.reduce((sum, e) => sum + parseFloat(e.respect_score), 0) / count).toFixed(2);
      student.average_overall = (student.evaluations.reduce((sum, e) => sum + parseFloat(e.overall_rating), 0) / count).toFixed(2);
    });

    res.json(Object.values(aggregated));
  } catch (error) {
    logError('Error fetching peer evaluation results:', error);
    res.status(500).json({ error: 'Failed to fetch results' });
  }
}

module.exports = {
  getExams,
  createExam,
  submitExam,
  getExamResults,
  getPeerEvaluationForms,
  createPeerEvaluationForm,
  assignPeerEvaluation,
  getPeerEvaluationResults,
};
