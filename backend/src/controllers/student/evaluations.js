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

    if (!student.current_class_id) {
      return res.json([]);
    }

    // Peer review is open for the student's class. Results are "released"
    // once the student has received at least one evaluation.
    const receivedCount = await prisma.studentPeerEvaluation.count({
      where: { student_id: studentId }
    });

    res.json([{
      evaluation_id: student.current_class_id,
      title: 'Peer Evaluation',
      due_date: null,
      status: 'OPEN',
      questions: ['Teamwork', 'Participation', 'Collaboration', 'Respect'],
      released: receivedCount > 0,
      results: []
    }]);
  } catch (error) {
    logError('Error fetching student peer evaluations:', error);
    res.status(500).json({ error: 'Failed to fetch peer evaluations' });
  }
}


/**
 * Get Student Classmates (for peer evaluation reviewee picker)
 * GET /api/student/classmates
 */
async function getStudentClassmates(req, res) {
  try {
    const studentId = await getStudentId(req);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student || !student.current_class_id) {
      return res.json([]);
    }

    const classmates = await prisma.student.findMany({
      where: {
        current_class_id: student.current_class_id,
        student_id: { not: studentId }
      },
      include: {
        user: { select: { full_name: true } }
      },
      orderBy: { student_id: 'asc' }
    });

    res.json(classmates.map(c => ({
      id: c.student_id,
      name: c.user?.full_name || `Student #${c.student_id}`
    })));
  } catch (error) {
    logError('Error fetching classmates:', error);
    res.status(500).json({ error: 'Failed to fetch classmates' });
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
        is_read: false,
        link_url: '/department-head/evaluations',
        metadata: { kind: 'EVALUATION', teacher_id: evaluationLink.teacher_id },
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

/**
 * Get Teachers of the Student's Class (for evaluation teacher picker)
 * GET /api/student/teachers
 */
async function getStudentTeachers(req, res) {
  try {
    const studentId = await getStudentId(req);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student || !student.current_class_id) {
      return res.json([]);
    }

    const classSubjects = await prisma.classSubject.findMany({
      where: { class_id: student.current_class_id },
      include: {
        teacher: { include: { user: { select: { full_name: true } } } },
        subject: true
      }
    });

    const teachers = classSubjects
      .filter(cs => cs.teacher && cs.teacher.user)
      .map(cs => ({
        teacher_id: cs.teacher.teacher_id,
        name: cs.teacher.user.full_name,
        subject_name: cs.subject?.subject_name || null
      }));

    // Deduplicate by teacher_id
    const seen = new Set();
    res.json(teachers.filter(t => {
      if (seen.has(t.teacher_id)) return false;
      seen.add(t.teacher_id);
      return true;
    }));
  } catch (error) {
    logError('Error fetching student teachers:', error);
    res.status(500).json({ error: 'Failed to fetch teachers' });
  }
}


/**
 * Get Active Evaluation Forms (activated by department head)
 * GET /api/student/evaluation-forms
 */
async function getActiveEvaluationForms(req, res) {
  try {
    const studentId = await getStudentId(req);

    const forms = await prisma.peerEvaluationForm.findMany({
      where: { is_active: true },
      include: {
        creator: { select: { full_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    // Which teachers has this student already evaluated per form?
    const myEvals = await prisma.teacherEvaluation.findMany({
      where: { student_id: studentId },
      select: { form_id: true, teacher_id: true }
    });
    const submittedByForm = {};
    for (const e of myEvals) {
      if (!submittedByForm[e.form_id]) submittedByForm[e.form_id] = [];
      submittedByForm[e.form_id].push(e.teacher_id);
    }

    res.json(forms.map(f => ({
      form_id: f.form_id,
      title: f.title,
      description: f.description,
      criteria: f.criteria,
      created_by_name: f.creator?.full_name || null,
      created_at: f.created_at,
      submitted_teacher_ids: submittedByForm[f.form_id] || []
    })));
  } catch (error) {
    logError('Error fetching active evaluation forms:', error);
    res.status(500).json({ error: 'Failed to fetch evaluation forms' });
  }
}


/**
 * Submit an Activated Evaluation Form for a Teacher
 * POST /api/student/evaluation-forms/:formId/submit
 */
async function submitFormEvaluation(req, res) {
  try {
    const studentId = await getStudentId(req);
    const formId = parseInt(req.params.formId);
    const { teacher_id, scores, comments } = req.body;

    if (!formId || isNaN(formId)) {
      return res.status(400).json({ error: 'Invalid form ID' });
    }
    if (!teacher_id) {
      return res.status(400).json({ error: 'Teacher is required' });
    }

    const form = await prisma.peerEvaluationForm.findUnique({
      where: { form_id: formId }
    });
    if (!form || !form.is_active) {
      return res.status(404).json({ error: 'Evaluation form not found or not active' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) },
      include: { user: { select: { full_name: true } } }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    // Prevent duplicate submissions for the same form + teacher
    const existing = await prisma.teacherEvaluation.findFirst({
      where: {
        student_id: studentId,
        teacher_id: teacher.teacher_id,
        form_id: formId
      }
    });
    if (existing) {
      return res.status(400).json({ error: 'You have already submitted this evaluation for this teacher' });
    }

    const scoreValues = Object.values(scores || {}).map(s => Number(s)).filter(n => !isNaN(n));
    const overallScore = scoreValues.length > 0
      ? scoreValues.reduce((sum, s) => sum + s, 0) / scoreValues.length
      : 0;

    const evaluation = await prisma.teacherEvaluation.create({
      data: {
        teacher_id: teacher.teacher_id,
        student_id: studentId,
        form_id: formId,
        scores: scores || {},
        comments: comments || null,
        overall_score: overallScore,
        submitted_at: new Date()
      }
    });

    // Notify the department head who created the form
    if (form.created_by) {
      await prisma.notification.create({
        data: {
          user_id: form.created_by,
          title: 'Teacher Evaluation Submitted',
          content: `A student has submitted the "${form.title}" evaluation for ${teacher.user?.full_name || 'a teacher'}.`,
          type: 'EVALUATION',
          is_read: false,
          link_url: `/department-head/evaluations?highlight=${evaluation.evaluation_id}`,
          metadata: { kind: 'EVALUATION', evaluation_id: evaluation.evaluation_id },
        }
      }).catch(() => {});
    }

    res.status(201).json({
      message: 'Evaluation submitted successfully',
      evaluation_id: evaluation.evaluation_id
    });
  } catch (error) {
    logError('Error submitting form evaluation:', error);
    res.status(500).json({ error: 'Failed to submit evaluation' });
  }
}

module.exports = {
  getStudentPeerEvaluations,
  getStudentClassmates,
  getStudentTeachers,
  getActiveEvaluationForms,
  submitFormEvaluation,
  getPeerEvaluationResults,
  submitPeerEvaluation,
  getStudentEvaluationLinks,
  getTeacherEvaluationByToken,
  submitTeacherEvaluation,
};
