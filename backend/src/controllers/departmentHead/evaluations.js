const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { emitNewNotification } = require('../../utils/notificationEvents');
const { getDepartmentHeadId } = require('./shared');

// ==================== PEER EVALUATION ====================

/**
 * Get Peer Evaluation Forms
 * GET /api/department-head/evaluations/forms
 */
async function getEvaluationForms(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const forms = await prisma.peerEvaluationForm.findMany({
      where: { created_by: user_id },
      include: {
        creator: { select: { full_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(forms);
  } catch (error) {
    logError('Error getting evaluation forms:', error);
    res.status(500).json({ error: 'Failed to get evaluation forms' });
  }
}

/**
 * Create Custom Evaluation Form
 * POST /api/department-head/evaluations/forms
 */
async function createEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, description, criteria } = req.body;

    const form = await prisma.peerEvaluationForm.create({
      data: {
        title,
        description,
        criteria,
        created_by: user_id
      }
    });

    res.status(201).json({ message: 'Evaluation form created', form });
  } catch (error) {
    logError('Error creating evaluation form:', error);
    res.status(500).json({ error: 'Failed to create evaluation form' });
  }
}

/**
 * Delete Evaluation Form
 * DELETE /api/department-head/evaluations/forms/:id
 */
async function deleteEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const form_id = parseInt(req.params.id);

    if (!form_id || isNaN(form_id)) {
      return res.status(400).json({ error: 'Invalid form ID' });
    }

    const form = await prisma.peerEvaluationForm.findUnique({
      where: { form_id }
    });

    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    if (form.created_by !== user_id) {
      return res.status(403).json({ error: 'You can only delete forms you created' });
    }

    await prisma.peerEvaluationForm.delete({
      where: { form_id }
    });

    res.json({ message: 'Evaluation form deleted' });
  } catch (error) {
    logError('Error deleting evaluation form:', error);
    res.status(500).json({ error: 'Failed to delete evaluation form' });
  }
}

/**
 * Toggle Evaluation Form Active Status
 * PUT /api/department-head/evaluations/forms/:id/toggle
 */
async function toggleEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const form_id = parseInt(req.params.id);

    if (!form_id || isNaN(form_id)) {
      return res.status(400).json({ error: 'Invalid form ID' });
    }

    const form = await prisma.peerEvaluationForm.findUnique({
      where: { form_id }
    });

    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    if (form.created_by !== user_id) {
      return res.status(403).json({ error: 'You can only modify forms you created' });
    }

    const updated = await prisma.peerEvaluationForm.update({
      where: { form_id },
      data: { is_active: !form.is_active }
    });

    res.json({
      message: updated.is_active ? 'Form activated for students' : 'Form deactivated',
      form: updated
    });
  } catch (error) {
    logError('Error toggling evaluation form:', error);
    res.status(500).json({ error: 'Failed to update form status' });
  }
}

/**
 * Get Peer Evaluations
 * GET /api/department-head/evaluations
 */
async function getPeerEvaluations(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const evaluations = await prisma.peerEvaluation.findMany({
      where: {
        OR: [
          { evaluator: { department: deptHead.department } },
          { evaluatee: { department: deptHead.department } }
        ]
      },
      include: {
        form: true,
        evaluator: { include: { user: true } },
        evaluatee: { include: { user: true } }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(evaluations);
  } catch (error) {
    logError('Error getting peer evaluations:', error);
    res.status(500).json({ error: 'Failed to get peer evaluations' });
  }
}

/**
 * Get Department Head Evaluations
 * GET /api/department-head/evaluations/direct
 */
async function getDepartmentHeadEvaluations(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const evaluations = await prisma.departmentHeadEvaluation.findMany({
      where: {
        department_head_id: deptHead.dept_head_id
      },
      include: {
        teacher: {
          include: { user: true }
        },
        department_head: {
          include: { user: true }
        }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(evaluations);
  } catch (error) {
    logError('Error getting department head evaluations:', error);
    res.status(500).json({ error: 'Failed to get department head evaluations' });
  }
}

/**
 * Submit Direct Teacher Evaluation
 * POST /api/department-head/evaluations/direct-submit
 */
async function submitDirectEvaluation(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { 
      teacher_id, 
      evaluation_date, 
      ratings, 
      strengths, 
      areas_for_improvement, 
      evaluator_comments, 
      overall_recommendation 
    } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check teacher exists and is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) },
      include: { user: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    if (teacher.department !== deptHead.department) {
      return res.status(403).json({ error: 'Teacher not in your department' });
    }

    // Calculate overall score from ratings
    const scoreValues = Object.values(ratings).map(s => Number(s));
    const overallScore = scoreValues.length > 0 
      ? (scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length) * 20 
      : 0;

    // Create department head evaluation
    const evaluation = await prisma.departmentHeadEvaluation.create({
      data: {
        teacher_id: parseInt(teacher_id),
        department_head_id: deptHead.dept_head_id,
        evaluation_date: new Date(evaluation_date),
        scores: ratings,
        overall_score: overallScore,
        strengths,
        areas_for_improvement,
        evaluator_comments,
        overall_recommendation
      },
      include: {
        teacher: {
          include: { user: true }
        },
        department_head: {
          include: { user: true }
        }
      }
    });

    res.status(201).json({
      message: 'Teacher evaluation submitted successfully',
      evaluation: {
        evaluation_id: evaluation.evaluation_id,
        teacher_name: evaluation.teacher.user.full_name,
        evaluator_name: evaluation.department_head.user.full_name,
        evaluation_date: evaluation.evaluation_date,
        overall_score: evaluation.overall_score,
        overall_recommendation: evaluation.overall_recommendation
      }
    });
  } catch (error) {
    logError('Error submitting direct evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}

/**
 * Submit Evaluation Form
 * POST /api/department-head/evaluations/submit
 */
async function submitEvaluationForm(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { evaluation_id, scores, comments } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check evaluation exists and is in department
    const evaluation = await prisma.peerEvaluation.findUnique({
      where: { evaluation_id: parseInt(evaluation_id) },
      include: {
        evaluator: true,
        evaluatee: true
      }
    });

    if (!evaluation) {
      return res.status(404).json({ error: 'Evaluation not found' });
    }

    if (evaluation.evaluator.department !== deptHead.department && 
        evaluation.evaluatee.department !== deptHead.department) {
      return res.status(403).json({ error: 'Evaluation not in your department' });
    }

    // Calculate overall score
    const scoreValues = Object.values(scores).map(s => Number(s));
    const overallScore = scoreValues.length > 0 
      ? scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length 
      : 0;

    // Update evaluation
    const updated = await prisma.peerEvaluation.update({
      where: { evaluation_id: parseInt(evaluation_id) },
      data: {
        scores,
        comments,
        overall_score: overallScore,
        submitted_at: new Date()
      },
      include: {
        form: true,
        evaluator: { include: { user: true } },
        evaluatee: { include: { user: true } }
      }
    });

    res.json({ message: 'Evaluation submitted successfully', evaluation: updated });
  } catch (error) {
    logError('Error submitting evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}

/**
 * Send Teacher Evaluation to Student with One-Time Link
 * POST /api/department-head/evaluations/send-to-student
 */
async function sendEvaluationToStudent(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { teacher_id, student_id, evaluation_form_id, message, form_type, send_to_all } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) },
      include: { user: true }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const isBulk = send_to_all === true || send_to_all === 'true' || student_id === 'all' || student_id === 'ALL';

    let students;
    if (isBulk) {
      students = await prisma.student.findMany({
        include: { user: true }
      });
      if (students.length === 0) {
        return res.status(404).json({ error: 'No students found' });
      }
    } else {
      // Check student exists
      const student = await prisma.student.findUnique({
        where: { student_id: parseInt(student_id) },
        include: { user: true }
      });

      if (!student) {
        return res.status(404).json({ error: 'Student not found' });
      }
      students = [student];
    }

    let evaluationForm = null;
    let formId = null;

    // For simplified form, we don't need a form_id from database
    if (form_type === 'comprehensive') {
      // Check evaluation form exists
      evaluationForm = await prisma.peerEvaluationForm.findUnique({
        where: { form_id: parseInt(evaluation_form_id) }
      });

      if (!evaluationForm) {
        return res.status(404).json({ error: 'Evaluation form not found' });
      }
      formId = parseInt(evaluation_form_id);
    }

    // Generate unique one-time token per student
    const crypto = require('crypto');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Token expires in 24 hours

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const results = [];

    for (const student of students) {
      const token = crypto.randomBytes(32).toString('hex');

      // Create evaluation link record
      await prisma.evaluationLink.create({
        data: {
          token,
          teacher_id: parseInt(teacher_id),
          student_id: student.student_id,
          form_id: formId,
          created_by: user_id,
          expires_at: expiresAt,
          used: false,
          form_type: form_type || 'comprehensive'
        }
      });

      const evaluationUrl = `${frontendUrl}/student/evaluations/${token}`;

      // Create notification for student with the link
      const notification = await prisma.notification.create({
        data: {
          user_id: student.user_id,
          title: 'Teacher Evaluation Request',
          content: message || `Please complete the evaluation for ${teacher.user.full_name}.`,
          type: 'EVALUATION',
          is_read: false,
          link_url: `/student/evaluations/${token}`,
          metadata: {
            evaluation_url: evaluationUrl,
            teacher_name: teacher.user.full_name,
            expires_at: expiresAt
          }
        }
      });
      emitNewNotification(req.app.get('io'), notification);

      results.push({
        student_id: student.student_id,
        name: student.user.full_name,
        email: student.user.email,
        evaluation_link: evaluationUrl,
        token,
        expires_at: expiresAt
      });
    }

    res.status(201).json({
      message: isBulk
        ? `Evaluation sent to ${results.length} students successfully`
        : 'Evaluation link sent to student successfully',
      sent_count: results.length,
      evaluation_link: results[0].evaluation_link,
      token: results[0].token,
      expires_at: expiresAt,
      results,
      teacher: {
        teacher_id: teacher.teacher_id,
        name: teacher.user.full_name
      }
    });
  } catch (error) {
    logError('Error sending evaluation to student:', error);
    res.status(500).json({ error: 'Failed to send evaluation to student' });
  }
}

module.exports = {
  getEvaluationForms,
  createEvaluationForm,
  deleteEvaluationForm,
  toggleEvaluationForm,
  getPeerEvaluations,
  getDepartmentHeadEvaluations,
  submitDirectEvaluation,
  submitEvaluationForm,
  sendEvaluationToStudent,
};
