const { prisma, logError, parsePositiveInt, parseValidDate, normalizeTrimmedString, getPrincipalId, recordAuditLog } = require('./shared');


// ==================== GOVERNANCE & COMPLIANCE ====================

/**
 * Get Governance Overview
 * GET /api/principal/governance
 */
async function getGovernanceOverview(req, res) {
  try {
    const { academic_year } = req.query;

    // Get School Improvement Plans
    const sips = await prisma.schoolImprovementPlan.findMany({
      where: academic_year ? { academic_year } : undefined,
      include: {
        progress_items: true,
        feedback: true
      },
      orderBy: { created_at: 'desc' }
    });

    // Get PTSA Executive members (no user relation defined - fetch users separately)
    const ptsaExecutives = await prisma.pTSAExecutive.findMany({
      where: { is_active: true },
      orderBy: { term_start: 'desc' }
    });

    // Get PTSA Feedback
    const ptsaFeedback = await prisma.pTSAFeedback.findMany({
      include: {
        submitted_by_user: true,
        responded_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Get Budget Advisories
    const budgetAdvisories = await prisma.budgetAdvisory.findMany({
      include: {
        submitted_by_user: true,
        reviewed_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Get Grievances
    const grievances = await prisma.grievance.findMany({
      include: {
        submitted_by_user: true,
        assigned_to_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Attach user details to PTSA executives (relation not defined in schema)
    const execUserIds = [...new Set(ptsaExecutives.map(e => e.user_id).filter(Boolean))];
    const execUsers = await prisma.user.findMany({
      where: { user_id: { in: execUserIds } }
    });
    const execUserMap = new Map(execUsers.map(u => [u.user_id, u]));
    const executivesWithUsers = ptsaExecutives.map(e => ({
      ...e,
      user: execUserMap.get(e.user_id) || null
    }));

    // Normalize grievance relations to the `user`/`assigned_to` shape
    const normalizedGrievances = grievances.map(g => ({
      ...g,
      user: g.submitted_by_user || null
    }));

    // Calculate summary statistics
    const summary = {
      total_sips: sips.length,
      approved_sips: sips.filter(sip => sip.status === 'APPROVED').length,
      pending_sips: sips.filter(sip => sip.status === 'SUBMITTED').length,
      active_ptsa_executives: ptsaExecutives.length,
      pending_ptsa_feedback: ptsaFeedback.filter(f => f.status === 'PENDING').length,
      pending_budget_advisories: budgetAdvisories.filter(b => b.status === 'PENDING').length,
      pending_grievances: grievances.filter(g => g.status === 'PENDING').length
    };

    return res.json({
      summary,
      school_improvement_plans: sips,
      ptsa_executives: executivesWithUsers,
      ptsa_feedback: ptsaFeedback,
      budget_advisories: budgetAdvisories,
      grievances: normalizedGrievances
    });
  } catch (error) {
    logError('Get governance overview error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get School Improvement Plans
 * GET /api/principal/governance/sip
 */
async function getSIPs(req, res) {
  try {
    const { academic_year } = req.query;

    const sips = await prisma.schoolImprovementPlan.findMany({
      where: academic_year ? { academic_year } : undefined,
      include: {
        progress_items: true,
        feedback: true
      },
      orderBy: { created_at: 'desc' }
    });

    // Format SIPs for frontend
    const formattedSIPs = sips.map(sip => ({
      sip_id: sip.sip_id,
      title: sip.title,
      description: sip.description,
      academic_year: sip.academic_year,
      term: sip.term,
      status: sip.status,
      submission_date: sip.created_at,
      approval_date: sip.approved_at,
      approved_by: sip.approved_by
    }));

    return res.json(formattedSIPs);
  } catch (error) {
    logError('Get SIPs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve SIP
 * PUT /api/principal/governance/sip/:id/approve
 */
async function approveSIP(req, res) {
  try {
    const sipId = parsePositiveInt(req.params.id);
    if (!sipId) {
      return res.status(400).json({ error: 'Invalid SIP ID' });
    }

    const existing = await prisma.schoolImprovementPlan.findUnique({ where: { sip_id: sipId } });
    if (!existing) {
      return res.status(404).json({ error: 'School Improvement Plan not found' });
    }
    if (existing.status === 'APPROVED') {
      return res.status(400).json({ error: 'School Improvement Plan is already approved.' });
    }

    const principalId = await getPrincipalId(req);
    const sip = await prisma.schoolImprovementPlan.update({
      where: { sip_id: sipId },
      data: {
        status: 'APPROVED',
        approved_by: principalId,
        approved_at: new Date()
      }
    });

    await recordAuditLog(principalId, 'APPROVE_SIP', {
      sip_id: sipId,
      title: existing.title,
      academic_year: existing.academic_year
    }, req);

    return res.json({
      message: 'School Improvement Plan approved successfully',
      sip
    });
  } catch (error) {
    logError('Approve SIP error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get PTSA Executives
 * GET /api/principal/governance/ptsa/executive
 */
async function getPTSAExecutives(req, res) {
  try {
    const executives = await prisma.pTSAExecutive.findMany({
      where: { is_active: true },
      orderBy: { term_start: 'desc' }
    });
    const userIds = [...new Set(executives.map(exec => exec.user_id))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } },
      select: { user_id: true, full_name: true, email: true }
    });
    const usersById = new Map(users.map(user => [user.user_id, user]));

    const formattedExecutives = executives.map(exec => ({
      member_id: exec.executive_id,
      user_id: exec.user_id,
      name: usersById.get(exec.user_id)?.full_name || 'Unknown',
      role: exec.position,
      term_start: exec.term_start,
      term_end: exec.term_end,
      status: exec.is_active ? 'ACTIVE' : 'INACTIVE',
      contact_info: usersById.get(exec.user_id)?.email || ''
    }));

    return res.json(formattedExecutives);
  } catch (error) {
    logError('Get PTSA executives error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get PTSA Executive Candidates (PTSA Representatives & Parents)
 * GET /api/principal/governance/ptsa/candidates
 */
async function getPTSACandidates(req, res) {
  try {
    const users = await prisma.user.findMany({
      where: {
        is_active: true,
        role: { in: ['PTSA_REPRESENTATIVE', 'PARENT', 'TEACHER'] }
      },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        role: true
      },
      orderBy: { full_name: 'asc' }
    });
    return res.json(users);
  } catch (error) {
    logError('Get PTSA candidates error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Recognize PTSA Executive
 * POST /api/principal/governance/ptsa/executive
 */
async function recognizePTSAExecutive(req, res) {
  try {
    const { user_id, position, term_start, term_end } = req.body;
    const parsedUserId = parsePositiveInt(user_id);
    const cleanPosition = normalizeTrimmedString(position).toUpperCase();
    const startDate = parseValidDate(term_start);
    const endDate = parseValidDate(term_end);

    if (!parsedUserId) {
      return res.status(400).json({ error: 'Please select a valid user.' });
    }
    const validPositions = ['PRESIDENT', 'VICE_PRESIDENT', 'SECRETARY', 'TREASURER', 'MEMBER'];
    if (!cleanPosition || !validPositions.includes(cleanPosition)) {
      return res.status(400).json({ error: `Position must be one of: ${validPositions.join(', ')}.` });
    }
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Valid term_start and term_end dates are required.' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ error: 'Term end date must be after term start date.' });
    }

    const candidate = await prisma.user.findUnique({ where: { user_id: parsedUserId } });
    if (!candidate || !candidate.is_active) {
      return res.status(404).json({ error: 'Selected user not found or inactive.' });
    }

    const executive = await prisma.pTSAExecutive.create({
      data: {
        user_id: parsedUserId,
        position: cleanPosition,
        term_start: startDate,
        term_end: endDate,
        recognized_by: await getPrincipalId(req),
        recognized_at: new Date()
      }
    });

    return res.status(201).json(executive);
  } catch (error) {
    logError('Recognize PTSA executive error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get PTSA Feedback
 * GET /api/principal/governance/ptsa/feedback
 */
async function getPTSAFeedback(req, res) {
  try {
    const feedback = await prisma.pTSAFeedback.findMany({
      include: {
        submitted_by_user: true,
        responded_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Format feedback for frontend
    const formattedFeedback = feedback.map(fb => ({
      feedback_id: fb.feedback_id,
      title: fb.title || 'PTSA Feedback',
      description: fb.description,
      submitted_by: fb.submitted_by_user?.full_name || 'Unknown',
      submission_date: fb.submitted_at,
      status: fb.status,
      response: fb.response,
      response_date: fb.responded_at
    }));

    return res.json(formattedFeedback);
  } catch (error) {
    logError('Get PTSA feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Respond to PTSA Feedback
 * PUT /api/principal/governance/ptsa/feedback/:id/respond
 */
async function respondPTSAFeedback(req, res) {
  try {
    const feedbackId = parsePositiveInt(req.params.id);
    if (!feedbackId) {
      return res.status(400).json({ error: 'Invalid feedback ID' });
    }
    const cleanResponse = normalizeTrimmedString(req.body?.response);
    if (!cleanResponse || cleanResponse.length < 3) {
      return res.status(400).json({ error: 'Response must be at least 3 characters.' });
    }

    const existing = await prisma.pTSAFeedback.findUnique({ where: { feedback_id: feedbackId } });
    if (!existing) {
      return res.status(404).json({ error: 'PTSA feedback not found' });
    }

    const feedback = await prisma.pTSAFeedback.update({
      where: { feedback_id: feedbackId },
      data: {
        response: cleanResponse,
        responded_by: await getPrincipalId(req),
        responded_at: new Date(),
        status: 'RESPONDED'
      }
    });

    return res.json({
      message: 'PTSA feedback responded successfully',
      feedback
    });
  } catch (error) {
    logError('Respond PTSA feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getGovernanceOverview,
  getSIPs,
  approveSIP,
  getPTSAExecutives,
  getPTSACandidates,
  recognizePTSAExecutive,
  getPTSAFeedback,
  respondPTSAFeedback,
};
