const { prisma, logError, parsePositiveInt, normalizeTrimmedString, getPrincipalId, recordAuditLog } = require('./shared');


// ==================== GRIEVANCES & DISCIPLINE ====================

/**
 * Get All Grievances
 * GET /api/principal/grievances
 */
async function getGrievances(req, res) {
  try {
    const { status, priority } = req.query;

    const grievances = await prisma.grievance.findMany({
      where: {
        status: status || undefined,
        priority: priority || undefined
      },
      include: {
        submitted_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Map to frontend expected format
    const mapped = grievances.map(g => ({
      grievance_id: g.grievance_id,
      complainant_name: g.submitted_by_user?.full_name || 'Unknown',
      complainant_type: g.submitted_by_user?.role || 'UNKNOWN',
      subject: g.subject,
      description: g.description,
      category: g.category || 'GENERAL',
      priority: g.priority || 'MEDIUM',
      status: g.status || 'PENDING',
      submitted_date: g.submitted_at,
      resolution: g.resolution,
      resolved_date: g.resolved_at
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get grievances error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Resolve Grievance
 * PUT /api/principal/grievances/:id/resolve
 */
async function resolveGrievance(req, res) {
  try {
    const grievanceId = parsePositiveInt(req.params.id);
    if (!grievanceId) {
      return res.status(400).json({ error: 'Invalid grievance ID' });
    }
    const cleanResolution = normalizeTrimmedString(req.body?.resolution);
    if (!cleanResolution || cleanResolution.length < 5) {
      return res.status(400).json({ error: 'Resolution details must be at least 5 characters.' });
    }

    const existing = await prisma.grievance.findUnique({ where: { grievance_id: grievanceId } });
    if (!existing) {
      return res.status(404).json({ error: 'Grievance not found' });
    }
    if (existing.status === 'RESOLVED') {
      return res.status(400).json({ error: 'Grievance is already resolved.' });
    }

    const grievance = await prisma.grievance.update({
      where: { grievance_id: grievanceId },
      data: {
        resolution: cleanResolution,
        status: 'RESOLVED',
        resolved_at: new Date()
      }
    });

    await recordAuditLog(await getPrincipalId(req).catch(() => null), 'RESOLVE_GRIEVANCE', {
      grievance_id: grievanceId,
      subject: existing.subject,
      resolution: cleanResolution
    }, req);

    return res.json(grievance);
  } catch (error) {
    logError('Resolve grievance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Discipline Records
 * GET /api/principal/discipline
 */
async function getDisciplineRecords(req, res) {
  try {
    const disciplinaryActions = await prisma.disciplinaryAction.findMany({
      orderBy: { created_at: 'desc' }
    });
    const studentIds = [...new Set(disciplinaryActions.map(action => action.student_id))];
    const recommenderIds = [...new Set(disciplinaryActions.map(action => action.recommended_by))];
    const [students, recommenders] = await Promise.all([
      prisma.student.findMany({
        where: { student_id: { in: studentIds } },
        include: { user: true }
      }),
      prisma.user.findMany({
        where: { user_id: { in: recommenderIds } },
        select: { user_id: true, full_name: true }
      })
    ]);
    const studentsById = new Map(students.map(student => [student.student_id, student]));
    const recommendersById = new Map(recommenders.map(user => [user.user_id, user]));

    // Map to frontend expected format
    const mapped = disciplinaryActions.map(d => ({
      record_id: d.action_id,
      student_name: studentsById.get(d.student_id)?.user?.full_name || 'Unknown',
      student_id: studentsById.get(d.student_id)?.student_id || 'Unknown',
      infraction: d.action_type || 'Unknown',
      description: d.reason || 'No description provided',
      severity: d.action_type === 'EXPULSION' ? 'HIGH' : d.action_type === 'SUSPENSION' ? 'HIGH' : d.action_type === 'PROBATION' ? 'MEDIUM' : 'LOW',
      action_taken: d.action_type || 'Unknown',
      action_date: d.start_date || d.created_at,
      reported_by: recommendersById.get(d.recommended_by)?.full_name || 'Unknown',
      status: d.status || 'ACTIVE'
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get discipline records error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Escalate Grievance to Woreda
 * PUT /api/principal/grievances/:id/escalate
 */
async function escalateGrievance(req, res) {
  try {
    const grievanceId = parsePositiveInt(req.params.id);
    if (!grievanceId) {
      return res.status(400).json({ error: 'Invalid grievance ID' });
    }

    const existing = await prisma.grievance.findUnique({ where: { grievance_id: grievanceId } });
    if (!existing) {
      return res.status(404).json({ error: 'Grievance not found' });
    }
    if (existing.status === 'ESCALATED' || existing.status === 'RESOLVED') {
      return res.status(400).json({ error: `Cannot escalate grievance with status ${existing.status}.` });
    }

    const grievance = await prisma.grievance.update({
      where: { grievance_id: grievanceId },
      data: {
        status: 'ESCALATED',
        escalated_to_woreda: true,
        escalation_date: new Date()
      }
    });

    return res.json({
      message: 'Grievance escalated to Woreda successfully',
      grievance
    });
  } catch (error) {
    logError('Escalate grievance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve Disciplinary Action
 * PUT /api/principal/discipline/:id/approve
 */
async function approveDisciplinaryAction(req, res) {
  try {
    const actionId = parsePositiveInt(req.params.id);
    if (!actionId) {
      return res.status(400).json({ error: 'Invalid disciplinary action ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.disciplinaryAction.findUnique({ where: { action_id: actionId } });
    if (!existing) {
      return res.status(404).json({ error: 'Disciplinary action not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Disciplinary action is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: actionId },
      data: {
        status: approval ? 'APPROVED' : 'CANCELLED',
        approved_by: principalId
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_DISCIPLINE_ACTION' : 'CANCEL_DISCIPLINE_ACTION', {
      action_id: actionId,
      student_id: existing.student_id,
      action_type: existing.action_type
    }, req);

    return res.json({
      message: `Disciplinary action ${approval ? 'approved' : 'cancelled'} successfully`,
      action
    });
  } catch (error) {
    logError('Approve disciplinary action error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getGrievances,
  resolveGrievance,
  getDisciplineRecords,
  escalateGrievance,
  approveDisciplinaryAction,
};
