const { prisma, logError, getParentId } = require('./shared');

async function getParentUser(parentId) {
  return prisma.parent.findUnique({
    where: { parent_id: parentId },
    include: { user: true }
  });
}

async function getAdminReceiverId() {
  const admin = await prisma.user.findFirst({
    where: {
      role: { in: ['ADMIN', 'PRINCIPAL'] },
      is_active: true
    },
    orderBy: { user_id: 'asc' },
    select: { user_id: true }
  });
  return admin?.user_id || null;
}

async function assertStudentAccess(parentId, studentId) {
  if (!studentId) return true;
  const link = await prisma.studentParent.findFirst({
    where: { parent_id: parentId, student_id: Number(studentId) },
    select: { student_parent_id: true }
  });
  return Boolean(link);
}

function mapGrievance(grievance, assignedUser) {
  return {
    grievance_id: grievance.grievance_id,
    reference_number: `GRV-${grievance.grievance_id}`,
    category: grievance.category || 'GENERAL',
    subject: grievance.subject,
    description: grievance.description,
    priority: grievance.priority || 'MEDIUM',
    status: grievance.status || 'PENDING',
    submitted_at: grievance.submitted_at,
    updated_at: grievance.resolved_at || grievance.submitted_at,
    resolved_at: grievance.resolved_at,
    resolution: grievance.resolution,
    assigned_to: assignedUser?.full_name || null,
    escalated_to_woreda: grievance.escalated_to_woreda,
    escalation_date: grievance.escalation_date
  };
}

// ============================================
// 9. COMMUNICATION WITH SCHOOL ADMINISTRATION (WRITE)
// ============================================

exports.sendMessageToPrincipal = async (req, res) => {
  try {
    const { subject, content, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    if (!(await assertStudentAccess(parentId, student_id))) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const principal = await prisma.principal.findFirst({ select: { user_id: true } });
    if (!principal) {
      return res.status(404).json({ error: 'Principal not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id: parent.user_id,
        receiver_id: principal.user_id,
        content: `${subject}: ${content}`
      }
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in sendMessageToPrincipal:', error);
    res.status(500).json({ error: 'Failed to send message to Principal' });
  }
};

exports.sendMessageToVPAdmin = async (req, res) => {
  try {
    const { subject, content, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    if (!(await assertStudentAccess(parentId, student_id))) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const vpAdmin = await prisma.vPAdministration.findFirst({ select: { user_id: true } });
    if (!vpAdmin) {
      return res.status(404).json({ error: 'VP Administration not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id: parent.user_id,
        receiver_id: vpAdmin.user_id,
        content: `${subject}: ${content}`
      }
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in sendMessageToVPAdmin:', error);
    res.status(500).json({ error: 'Failed to send message to VP Admin' });
  }
};

exports.submitGrievance = async (req, res) => {
  try {
    const { category, subject, description, student_id, priority } = req.body;
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    if (!(await assertStudentAccess(parentId, student_id))) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const assignedTo = await getAdminReceiverId();
    const grievance = await prisma.grievance.create({
      data: {
        submitted_by: parent.user_id,
        category: category || 'GENERAL',
        subject,
        description,
        priority: priority || 'MEDIUM',
        status: 'PENDING',
        assigned_to: assignedTo
      }
    });

    res.status(201).json({
      grievance_id: grievance.grievance_id,
      status: grievance.status,
      reference_number: `GRV-${grievance.grievance_id}`,
      submitted_at: grievance.submitted_at
    });
  } catch (error) {
    logError('Error in submitGrievance:', error);
    res.status(500).json({ error: 'Failed to submit grievance' });
  }
};

exports.submitFeedback = async (req, res) => {
  try {
    const { category, subject, description, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    if (!(await assertStudentAccess(parentId, student_id))) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const receiverId = await getAdminReceiverId();
    if (!receiverId) {
      return res.status(404).json({ error: 'Feedback recipient not found' });
    }

    const studentContext = student_id ? ` Student ID: ${student_id}.` : '';
    const feedbackCategory = category || 'GENERAL';
    const { feedback, grievance } = await prisma.$transaction(async (tx) => {
      const createdFeedback = await tx.message.create({
        data: {
          sender_id: parent.user_id,
          receiver_id: receiverId,
          content: `[FEEDBACK - ${feedbackCategory}] ${subject}:${studentContext} ${description}`
        }
      });
      const createdGrievance = await tx.grievance.create({
        data: {
          submitted_by: parent.user_id,
          category: 'FEEDBACK',
          subject: `[${feedbackCategory}] ${subject}`,
          description: `${description}${studentContext}`,
          priority: 'LOW',
          status: 'PENDING',
          assigned_to: receiverId
        }
      });
      return { feedback: createdFeedback, grievance: createdGrievance };
    });

    res.status(201).json({
      feedback_id: feedback.message_id,
      grievance_id: grievance.grievance_id,
      reference_number: `GRV-${grievance.grievance_id}`,
      status: 'RECEIVED',
      submitted_at: feedback.timestamp
    });
  } catch (error) {
    logError('Error in submitFeedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
};

exports.trackGrievanceStatus = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    const grievances = await prisma.grievance.findMany({
      where: { submitted_by: parent.user_id },
      include: { assigned_to_user: { select: { full_name: true, role: true } } },
      orderBy: { submitted_at: 'desc' },
      take: 50
    });

    res.json({
      grievances: grievances.map((g) => mapGrievance(g, g.assigned_to_user))
    });
  } catch (error) {
    logError('Error in trackGrievanceStatus:', error);
    res.status(500).json({ error: 'Failed to track grievance status' });
  }
};

exports.getGrievanceDetails = async (req, res) => {
  try {
    const { grievanceId } = req.params;
    const parentId = await getParentId(req);
    const parent = await getParentUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    const grievance = await prisma.grievance.findFirst({
      where: {
        grievance_id: parseInt(grievanceId, 10),
        submitted_by: parent.user_id
      },
      include: { assigned_to_user: { select: { full_name: true, role: true } } }
    });

    if (!grievance) {
      return res.status(404).json({ error: 'Grievance not found' });
    }

    const mapped = mapGrievance(grievance, grievance.assigned_to_user);
    const responses = [];
    if (grievance.resolution) {
      responses.push({
        responder: grievance.assigned_to_user?.full_name || 'School Administration',
        message: grievance.resolution,
        timestamp: grievance.resolved_at || grievance.submitted_at
      });
    } else if (grievance.status !== 'PENDING') {
      responses.push({
        responder: grievance.assigned_to_user?.full_name || 'School Administration',
        message: `Your grievance is currently ${String(grievance.status).replace(/_/g, ' ').toLowerCase()}.`,
        timestamp: grievance.submitted_at
      });
    }

    res.json({
      grievance: {
        ...mapped,
        responses
      }
    });
  } catch (error) {
    logError('Error in getGrievanceDetails:', error);
    res.status(500).json({ error: 'Failed to fetch grievance details' });
  }
};
