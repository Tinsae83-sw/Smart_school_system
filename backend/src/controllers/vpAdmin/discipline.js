const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Incidents
exports.getIncidents = async (req, res) => {
  try {
    const incidents = await prisma.incident.findMany({
      orderBy: { created_at: 'desc' },
    });

    const reporterIds = [...new Set(incidents.map(i => i.reported_by).filter(Boolean))];
    const reporters = await prisma.user.findMany({
      where: { user_id: { in: reporterIds } },
      select: { user_id: true, full_name: true },
    });
    const reporterMap = new Map(reporters.map(u => [u.user_id, u.full_name]));

    res.json(incidents.map(i => ({
      ...i,
      reported_by_name: reporterMap.get(i.reported_by) || null,
    })));
  } catch (error) {
    logError('Get incidents error:', error);
    res.status(500).json({ error: 'Failed to fetch incidents' });
  }
};


exports.createIncident = async (req, res) => {
  try {
    const {
      incident_type,
      incident_date,
      incident_time,
      involved_person_name,
      involved_person_type,
      description,
      location,
      witnesses,
      priority,
      severity,
      immediate_action,
      follow_up_required,
      evidence_notes,
      resolution_notes,
      reporter_contact
    } = req.body;

    const incident = await prisma.incident.create({
      data: {
        incident_type,
        incident_date: incident_date ? new Date(incident_date) : new Date(),
        incident_time: incident_time ? new Date(`2000-01-01T${incident_time}`) : null,
        involved_person_name,
        involved_person_type,
        description,
        location,
        witnesses: Array.isArray(witnesses) ? witnesses : (witnesses ? String(witnesses).split(',').map(w => w.trim()).filter(Boolean) : []),
        priority,
        severity,
        immediate_action,
        follow_up_required,
        evidence_notes,
        resolution_notes,
        reporter_contact,
        reported_by: req.user?.user_id ?? req.user?.id ?? 1,
      },
    });
    res.status(201).json(incident);
  } catch (error) {
    logError('Create incident error:', error);
    res.status(500).json({ error: 'Failed to create incident' });
  }
};


exports.updateIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      incident_type,
      incident_date,
      incident_time,
      involved_person_name,
      involved_person_type,
      description,
      location,
      witnesses,
      priority,
      severity,
      immediate_action,
      follow_up_required,
      evidence_notes,
      resolution_notes,
      reporter_contact
    } = req.body;

    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: {
        incident_type,
        incident_date: incident_date ? new Date(incident_date) : new Date(),
        incident_time: incident_time ? new Date(`2000-01-01T${incident_time}`) : null,
        involved_person_name,
        involved_person_type,
        description,
        location,
        witnesses: Array.isArray(witnesses) ? witnesses : (witnesses ? String(witnesses).split(',').map(w => w.trim()).filter(Boolean) : []),
        priority,
        severity,
        immediate_action,
        follow_up_required,
        evidence_notes,
        resolution_notes,
        reporter_contact,
      },
    });
    res.json(incident);
  } catch (error) {
    logError('Update incident error:', error);
    res.status(500).json({ error: 'Failed to update incident' });
  }
};


exports.deleteIncident = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.incident.delete({
      where: { incident_id: parseInt(id) },
    });
    res.json({ message: 'Incident deleted successfully' });
  } catch (error) {
    logError('Delete incident error:', error);
    res.status(500).json({ error: 'Failed to delete incident' });
  }
};


exports.resolveIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: { status: 'RESOLVED', resolved_by: req.user?.id || 1, resolved_at: new Date() },
    });
    res.json(incident);
  } catch (error) {
    logError('Resolve incident error:', error);
    res.status(500).json({ error: 'Failed to resolve incident' });
  }
};


exports.closeIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: { status: 'CLOSED' },
    });
    res.json(incident);
  } catch (error) {
    logError('Close incident error:', error);
    res.status(500).json({ error: 'Failed to close incident' });
  }
};


// Disciplinary Actions
exports.getDisciplinaryActions = async (req, res) => {
  try {
    const actions = await prisma.disciplinaryAction.findMany({
      orderBy: { created_at: 'desc' },
    });

    // Fetch student names separately since there's no relation defined
    const studentIds = [...new Set(actions.map(a => a.student_id).filter(Boolean))];
    const students = await prisma.student.findMany({
      where: { student_id: { in: studentIds } },
      include: {
        user: {
          select: { full_name: true },
        },
      },
    });

    const studentMap = new Map(students.map(s => [s.student_id, s.user?.full_name || 'Unknown']));

    const formatted = actions.map(a => ({
      action_id: a.action_id,
      student_name: studentMap.get(a.student_id) || 'Unknown',
      action_type: a.action_type,
      reason: a.reason,
      start_date: a.start_date,
      end_date: a.end_date,
      duration_days: a.duration_days,
      status: a.status,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get disciplinary actions error:', error);
    res.status(500).json({ error: 'Failed to fetch disciplinary actions' });
  }
};


exports.createDisciplinaryAction = async (req, res) => {
  try {
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.start_date && typeof data.start_date === 'string') {
      data.start_date = new Date(data.start_date);
    }
    if (data.end_date && typeof data.end_date === 'string') {
      data.end_date = new Date(data.end_date);
    }
    
    const action = await prisma.disciplinaryAction.create({
      data: {
        ...data,
        recommended_by: req.user?.id || 1, // Fallback to user ID 1 for development
      },
    });
    res.status(201).json(action);
  } catch (error) {
    logError('Create disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to create disciplinary action' });
  }
};


exports.updateDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.start_date && typeof data.start_date === 'string') {
      data.start_date = new Date(data.start_date);
    }
    if (data.end_date && typeof data.end_date === 'string') {
      data.end_date = new Date(data.end_date);
    }
    
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data,
    });
    res.json(action);
  } catch (error) {
    logError('Update disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to update disciplinary action' });
  }
};


exports.deleteDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.disciplinaryAction.delete({
      where: { action_id: parseInt(id) },
    });
    res.json({ message: 'Disciplinary action deleted successfully' });
  } catch (error) {
    logError('Delete disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to delete disciplinary action' });
  }
};


exports.approveDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1 },
    });
    res.json(action);
  } catch (error) {
    logError('Approve disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to approve disciplinary action' });
  }
};


exports.completeDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data: { status: 'COMPLETED' },
    });
    res.json(action);
  } catch (error) {
    logError('Complete disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to complete disciplinary action' });
  }
};
