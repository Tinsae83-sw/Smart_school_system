const { prisma, logError, resolvePtsaUserId, normalizeSurveyQuestions, extractSurveyDescription, normalizeSurveyAnswers } = require('./shared');
const { emitNewNotifications } = require('../../utils/notificationEvents');


/**
 * Get Surveys
 * GET /api/ptsa/surveys
 */
async function getSurveys(req, res) {
  try {
    const currentUserId = req.user?.user_id || null;
    const surveys = await prisma.parentSurvey.findMany({
      include: {
        created_by_user: { select: { full_name: true } },
        _count: { select: { responses: true } }
      },
      orderBy: { created_at: 'desc' },
      take: 30
    });

    const result = surveys.map(survey => ({
      survey_id: survey.survey_id,
      title: survey.survey_name,
      description: extractSurveyDescription(survey.questions),
      academic_year: survey.academic_year,
      term: survey.term,
      questions: normalizeSurveyQuestions(survey.questions),
      created_at: survey.created_at,
      created_by: survey.created_by_user?.full_name || 'PTSA Representative',
      can_manage: currentUserId === null || survey.created_by === currentUserId,
      status: survey.status === 'ACTIVE' ? 'Active' : survey.status === 'CLOSED' ? 'Closed' : 'Draft',
      response_count: survey._count.responses,
      target_audience: survey.target_audience
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching surveys:', error);
    res.status(500).json({ error: 'Failed to fetch surveys' });
  }
}


/**
 * Get Survey Results
 * GET /api/ptsa/surveys/results
 */
async function getSurveyResults(req, res) {
  try {
    const surveyIdParam = req.query.survey_id ? parseInt(req.query.survey_id, 10) : null;
    const where = surveyIdParam && !Number.isNaN(surveyIdParam) ? { survey_id: surveyIdParam } : {};

    const responses = await prisma.parentSurveyResponse.findMany({
      where,
      include: {
        parent: {
          include: { user: { select: { full_name: true } } }
        }
      },
      orderBy: { submitted_at: 'desc' },
      take: 100
    });

    const result = responses.map(r => ({
      response_id: r.response_id,
      survey_id: r.survey_id,
      respondent_id: r.parent?.user?.full_name || 'Parent',
      responses: normalizeSurveyAnswers(r.answers),
      submitted_at: r.submitted_at
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching survey results:', error);
    res.status(500).json({ error: 'Failed to fetch survey results' });
  }
}


/**
 * Create Survey
 * POST /api/ptsa/surveys
 */
async function createSurvey(req, res) {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const target_audience = typeof req.body?.target_audience === 'string' ? req.body.target_audience.trim() : 'ALL_PARENTS';
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];

    if (!title || !description || questions.length === 0) {
      return res.status(400).json({ error: 'Title, description, and at least one question are required' });
    }

    const sanitizedQuestions = questions.map((q, index) => {
      const qText = typeof q?.question_text === 'string' ? q.question_text.trim() : '';
      const qType = typeof q?.question_type === 'string' ? q.question_type : 'rating';
      const opts = Array.isArray(q?.options)
        ? q.options.map(o => String(o).trim()).filter(Boolean)
        : undefined;
      return {
        question: qText,
        type: qType,
        options: opts,
        ...(index === 0 ? { survey_description: description } : {})
      };
    });

    if (sanitizedQuestions.some(q => !q.question)) {
      return res.status(400).json({ error: 'Every question must have non-empty text' });
    }

    if (sanitizedQuestions.some(q => q.type === 'multiple_choice' && (!q.options || q.options.length < 2))) {
      return res.status(400).json({ error: 'Multiple choice questions require at least 2 options' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const currentAcademicYear = await prisma.academicYear.findFirst({
      where: { is_current: true },
      select: { year_name: true }
    });
    const currentYear = new Date().getFullYear();
    const fiscalYear = currentAcademicYear?.year_name || `${currentYear}-${currentYear + 1}`;

    const created = await prisma.parentSurvey.create({
      data: {
        survey_name: title,
        academic_year: fiscalYear,
        term: 'Current',
        questions: sanitizedQuestions,
        target_audience: target_audience || 'ALL_PARENTS',
        status: 'DRAFT',
        created_by: userId
      }
    });

    res.status(201).json({
      success: true,
      message: 'Survey created successfully',
      survey_id: created.survey_id
    });
  } catch (error) {
    logError('Error creating survey:', error);
    res.status(500).json({ error: 'Failed to create survey' });
  }
}


/**
 * Send Survey
 * POST /api/ptsa/surveys/:id/send
 */
async function sendSurvey(req, res) {
  try {
    const surveyId = parseInt(req.params.id, 10);
    if (Number.isNaN(surveyId)) {
      return res.status(400).json({ error: 'Invalid survey ID' });
    }

    const survey = await prisma.parentSurvey.findUnique({
      where: { survey_id: surveyId }
    });

    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    if (survey.status === 'CLOSED') {
      return res.status(400).json({ error: 'Closed surveys cannot be re-sent' });
    }

    await prisma.parentSurvey.update({
      where: { survey_id: surveyId },
      data: { status: 'ACTIVE' }
    });

    // Notify active parents & record distribution log (best effort)
    try {
      const activeParents = await prisma.user.findMany({
        where: { role: 'PARENT', is_active: true },
        select: { user_id: true }
      });

      if (activeParents.length > 0) {
        await prisma.notification.createMany({
          data: activeParents.map(p => ({
            user_id: p.user_id,
            title: `PTSA Survey: ${survey.survey_name}`.slice(0, 200),
            content: extractSurveyDescription(survey.questions).slice(0, 500),
            type: 'SYSTEM',
            metadata: { kind: 'PTSA_SURVEY', survey_id: survey.survey_id },
            link_url: `/parent/conferences?highlight=${survey.survey_id}`,
          }))
        });
        emitNewNotifications(req.app.get('io'), activeParents.map(parent => parent.user_id));
      }

      await prisma.communicationLog.create({
        data: {
          communication_type: 'SURVEY',
          title: survey.survey_name,
          recipient_count: activeParents.length,
          sent_by: req.user?.user_id || survey.created_by,
          status: 'SENT',
          details: { survey_id: surveyId, target_audience: survey.target_audience }
        }
      });
    } catch (notifyErr) {
      logError('Non-fatal error logging survey notification:', notifyErr);
    }

    res.json({ success: true, message: 'Survey sent successfully' });
  } catch (error) {
    logError('Error sending survey:', error);
    res.status(500).json({ error: 'Failed to send survey' });
  }
}


/**
 * Close Survey
 * POST /api/ptsa/surveys/:id/close
 */
async function closeSurvey(req, res) {
  try {
    const surveyId = parseInt(req.params.id, 10);
    if (Number.isNaN(surveyId)) {
      return res.status(400).json({ error: 'Invalid survey ID' });
    }

    const survey = await prisma.parentSurvey.findUnique({
      where: { survey_id: surveyId }
    });

    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    await prisma.parentSurvey.update({
      where: { survey_id: surveyId },
      data: { status: 'CLOSED' }
    });

    res.json({ success: true, message: 'Survey closed successfully' });
  } catch (error) {
    logError('Error closing survey:', error);
    res.status(500).json({ error: 'Failed to close survey' });
  }
}


/**
 * Delete Survey
 * DELETE /api/ptsa/surveys/:id
 */
async function deleteSurvey(req, res) {
  try {
    const surveyId = parseInt(req.params.id, 10);
    if (Number.isNaN(surveyId)) {
      return res.status(400).json({ error: 'Invalid survey ID' });
    }

    const survey = await prisma.parentSurvey.findUnique({
      where: { survey_id: surveyId }
    });

    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    if (req.user?.user_id && survey.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete surveys you created' });
    }

    await prisma.parentSurvey.delete({ where: { survey_id: surveyId } });

    res.json({ success: true, message: 'Survey deleted successfully' });
  } catch (error) {
    logError('Error deleting survey:', error);
    res.status(500).json({ error: 'Failed to delete survey' });
  }
}

module.exports = {
  getSurveys,
  getSurveyResults,
  createSurvey,
  sendSurvey,
  closeSurvey,
  deleteSurvey,
};
