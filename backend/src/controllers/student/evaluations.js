const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');
const { emitNewNotification } = require('../../utils/notificationEvents');


/**
 * Get Student Peer Evaluations
 * GET /api/student/peer-evaluations
 */
async function getStudentPeerEvaluations(req, res) {
  try {
    const studentId = await getStudentId(req);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get peer evaluation forms assigned to the student's class
    // Since there's no direct assignment table, we'll return available forms for the class
    const evaluations = await prisma.studentPeerEvaluation.findMany({
      where: {
        evaluator_id: studentId
      },
      include: {
        evaluated_student: {
          include: {
            user: true
          }
        },
        evaluator_student: {
          include: {
            user: true
          }
        }
      },
      orderBy: {
        submitted_at: 'desc'
      }
    });

    const formattedEvaluations = evaluations.map(peerEval => ({
      evaluation_id: peerEval.evaluation_id,
      title: `Peer Evaluation - ${peerEval.term}`,
      due_date: peerEval.submitted_at,
      status: 'COMPLETED',
      questions: ['Teamwork', 'Participation', 'Collaboration', 'Respect'],
      released: true,
      results: [{
        reviewee_id: peerEval.student_id,
        reviewee_name: peerEval.evaluated_student.user.full_name
      }]
    }));

    res.json(formattedEvaluations);
  } catch (error) {
    logError('Error fetching student peer evaluations:', error);
    res.status(500).json({ error: 'Failed to fetch peer evaluations' });
  }
}


/**
 * Get Student Peer Evaluation Results
 * GET /api/student/peer-evaluations/:evaluationId/results
 */
async function getPeerEvaluationResults(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { evaluationId } = req.params;

    const evaluationsReceived = await prisma.studentPeerEvaluation.findMany({
      where: {
        student_id: studentId
      },
      include: {
        evaluator_student: {
          include: {
            user: true
          }
        }
      }
    });

    const myResults = evaluationsReceived.map(evaluation => ({
      reviewer_name: evaluation.is_anonymous ? 'Anonymous' : evaluation.evaluator_student.user.full_name,
      score: parseFloat(evaluation.overall_rating),
      comments: evaluation.comments
    }));

    res.json({
      my_results: myResults
    });
  } catch (error) {
    logError('Error fetching peer evaluation results:', error);
    res.status(500).json({ error: 'Failed to fetch results' });
  }
}


/**
 * Submit Peer Evaluation
 * POST /api/student/peer-evaluations/:evaluationId/submit
 */
async function submitPeerEvaluation(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { evaluationId } = req.params;
    const { reviewee_id, score, comments } = req.body;

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const reviewee = await prisma.student.findUnique({
      where: { student_id: parseInt(reviewee_id) },
      select: { current_class_id: true }
    });

    if (!reviewee || reviewee.current_class_id !== student.current_class_id) {
      return res.status(403).json({ error: 'Cannot evaluate student from different class' });
    }

    // Check if already evaluated
    const existing = await prisma.studentPeerEvaluation.findFirst({
      where: {
        student_id: parseInt(reviewee_id),
        evaluator_id: studentId
      }
    });

    if (existing) {
      return res.status(400).json({ error: 'Already evaluated this student' });
    }

    const evaluation = await prisma.studentPeerEvaluation.create({
      data: {
        student_id: parseInt(reviewee_id),
        evaluator_id: studentId,
        class_id: student.current_class_id,
        term: 'CURRENT',
        academic_year: new Date().getFullYear().toString(),
        teamwork_score: score,
        participation_score: score,
        collaboration_score: score,
        respect_score: score,
        overall_rating: score,
        comments: comments,
        is_anonymous: true
      }
    });

    res.status(201).json({
      evaluation_id: evaluation.evaluation_id,
      message: 'Evaluation submitted successfully'
    });
  } catch (error) {
    logError('Error submitting peer evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}


/**
 * Get Student Evaluation Links
 * GET /api/student/evaluations
 */
async function getStudentEvaluationLinks(req, res) {
  try {
    const studentId = await getStudentId(req);

    const links = await prisma.evaluationLink.findMany({
      where: { student_id: studentId },
      include: {
        teacher: { include: { user: { select: { full_name: true } } } },
        form: { select: { form_id: true, title: true, description: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(links.map(l => ({
      link_id: l.link_id,
      token: l.token,
      teacher_name: l.teacher.user.full_name,
      form_title: l.form_type === 'simplified' ? 'Teacher Evaluation Form' : (l.form?.title || 'Evaluation'),
      form_type: l.form_type,
      expires_at: l.expires_at,
      used: l.used,
      used_at: l.used_at,
      created_at: l.created_at
    })));
  } catch (error) {
    logError('Error fetching student evaluation links:', error);
    res.status(500).json({ error: 'Failed to fetch evaluations' });
  }
}


/**
 * Get Teacher Evaluation by Token
 * GET /api/student/evaluation/:token
 */
async function getTeacherEvaluationByToken(req, res) {
  try {
    const { token } = req.params;

    // Find and validate the evaluation link
    const evaluationLink = await prisma.evaluationLink.findUnique({
      where: { token },
      include: {
        teacher: { include: { user: true } },
        student: { include: { user: true } },
        form: true
      }
    });

    if (!evaluationLink) {
      return res.status(404).json({ error: 'Invalid evaluation link' });
    }

    // Check if link is already used
    if (evaluationLink.used) {
      return res.status(400).json({ error: 'This evaluation link has already been used' });
    }

    // Check if link is expired
    if (new Date() > evaluationLink.expires_at) {
      return res.status(400).json({ error: 'This evaluation link has expired' });
    }

    // If simplified form, return a default form structure
    let form = evaluationLink.form;
    if (evaluationLink.form_type === 'simplified') {
      form = {
        form_id: 0,
        title: 'Teacher Evaluation Form',
        description: 'Simplified 15-criteria teacher evaluation form',
        criteria: {
          sections: [],
          ratingScale: [
            { value: 5, description: 'Excellent' },
            { value: 4, description: 'Very Good' },
            { value: 3, description: 'Good' },
            { value: 2, description: 'Needs Improvement' },
            { value: 1, description: 'Unsatisfactory' }
          ],
          additionalFields: []
        }
      };
    }

    res.json({
      evaluation: {
        ...evaluationLink,
        form,
        form_type: evaluationLink.form_type
      }
    });
  } catch (error) {
    logError('Error fetching teacher evaluation by token', error);
    res.status(500).json({ error: 'Failed to fetch evaluation' });
  }
}


/**
 * Submit Teacher Evaluation using One-Time Link
 * POST /api/student/evaluation/:token
 */
async function submitTeacherEvaluation(req, res) {
  try {
    const { token } = req.params;
    const { scores, comments, additional_data } = req.body;

    // Find and validate the evaluation link
    const evaluationLink = await prisma.evaluationLink.findUnique({
      where: { token },
      include: {
        teacher: { include: { user: true } },
        student: { include: { user: true } },
        form: true
      }
    });

    if (!evaluationLink) {
      return res.status(404).json({ error: 'Invalid evaluation link' });
    }

    // Check if link is already used
    if (evaluationLink.used) {
      return res.status(400).json({ error: 'This evaluation link has already been used' });
    }

    // Check if link is expired
    if (new Date() > evaluationLink.expires_at) {
      return res.status(400).json({ error: 'This evaluation link has expired' });
    }

    // Calculate overall score (numeric values only)
    const scoreValues = Object.values(scores || {}).map(s => Number(s)).filter(n => !isNaN(n));
    const overallScore = scoreValues.length > 0
      ? scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length
      : 0;

    // teacher_evaluations.form_id is required — simplified links have none,
    // so attach them to a shared fallback form record
    let formId = evaluationLink.form_id;
    if (!formId) {
      let fallbackForm = await prisma.peerEvaluationForm.findFirst({
        where: { title: 'Simplified Teacher Evaluation' }
      });
      if (!fallbackForm) {
        fallbackForm = await prisma.peerEvaluationForm.create({
          data: {
            title: 'Simplified Teacher Evaluation',
            description: 'Simplified 15-criteria teacher evaluation form',
            criteria: {
              sections: [],
              ratingScale: [
                { value: 5, description: 'Excellent' },
                { value: 4, description: 'Very Good' },
                { value: 3, description: 'Good' },
                { value: 2, description: 'Needs Improvement' },
                { value: 1, description: 'Unsatisfactory' }
              ],
              additionalFields: []
            },
            created_by: evaluationLink.created_by
          }
        });
      }
      formId = fallbackForm.form_id;
    }

    // Merge free-text additional fields into comments
    let commentText = comments || '';
    if (additional_data && typeof additional_data === 'object') {
      const parts = Object.entries(additional_data)
        .filter(([, v]) => typeof v === 'string' && v.trim())
        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`);
      if (parts.length > 0) {
        commentText = [commentText, parts.join('\n')].filter(Boolean).join('\n\n');
      }
    }

    // Create the teacher evaluation record
    const teacherEvaluation = await prisma.teacherEvaluation.create({
      data: {
        teacher_id: evaluationLink.teacher_id,
        student_id: evaluationLink.student_id,
        form_id: formId,
        scores: scores || {},
        comments: commentText || null,
        overall_score: overallScore,
        submitted_at: new Date()
      },
      include: {
        teacher: { include: { user: true } },
        student: { include: { user: true } },
        form: true
      }
    });

    // Mark the evaluation link as used
    await prisma.evaluationLink.update({
      where: { token },
      data: { used: true, used_at: new Date() }
    });

    // Create notification for department head
    const notification = await prisma.notification.create({
      data: {
        user_id: evaluationLink.created_by,
        title: 'Teacher Evaluation Submitted',
        content: `${evaluationLink.student.user.full_name} has submitted an evaluation for ${evaluationLink.teacher.user.full_name}.`,
        type: 'EVALUATION',
        is_read: false
      }
    });
    emitNewNotification(req.app.get('io'), notification);

    res.status(201).json({ 
      message: 'Teacher evaluation submitted successfully',
      evaluation: teacherEvaluation
    });
  } catch (error) {
    logError('Error submitting teacher evaluation:', error);
    res.status(500).json({ error: 'Failed to submit teacher evaluation' });
  }
}

module.exports = {
  getStudentPeerEvaluations,
  getPeerEvaluationResults,
  submitPeerEvaluation,
  getStudentEvaluationLinks,
  getTeacherEvaluationByToken,
  submitTeacherEvaluation,
};
