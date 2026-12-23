const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 9. COMMUNICATION WITH SCHOOL ADMINISTRATION (WRITE)
// ============================================

exports.sendMessageToPrincipal = async (req, res) => {
  try {
    const { subject, content, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Find Principal user
    const principal = await prisma.principal.findFirst();
    if (!principal) {
      return res.status(404).json({ error: 'Principal not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id,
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
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Find VP Admin user
    const vpAdmin = await prisma.vPAdministration.findFirst();
    if (!vpAdmin) {
      return res.status(404).json({ error: 'VP Administration not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id,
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
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Create grievance record (using Message table for simplicity)
    const grievance = await prisma.message.create({
      data: {
        sender_id,
        receiver_id: 1, // Would be VP Academic or Admin
        content: `[GRIEVANCE - ${category}] ${subject}: ${description}`
      }
    });

    res.json({
      grievance_id: grievance.message_id,
      status: 'PENDING',
      reference_number: `GRV-2025-${grievance.message_id}`,
      submitted_at: grievance.timestamp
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
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const feedback = await prisma.message.create({
      data: {
        sender_id,
        receiver_id: 1,
        content: `[FEEDBACK - ${category}] ${subject}: ${description}`
      }
    });

    res.json({
      feedback_id: feedback.message_id,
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
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const grievances = await prisma.message.findMany({
      where: {
        sender_id,
        content: {
          contains: '[GRIEVANCE'
        }
      },
      orderBy: { timestamp: 'desc' }
    });

    res.json({
      grievances: grievances.map(g => ({
        grievance_id: g.message_id,
        reference_number: `GRV-2025-${g.message_id}`,
        category: g.content.match(/\[GRIEVANCE - ([^\]]+)\]/)?.[1] || 'GENERAL',
        subject: g.content.split(']:')[1]?.split(':')[0] || 'General',
        status: g.is_read ? 'IN_PROGRESS' : 'PENDING',
        submitted_at: g.timestamp,
        updated_at: g.timestamp,
        response: g.is_read ? 'Your grievance is being reviewed.' : null
      }))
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
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    const grievance = await prisma.message.findFirst({
      where: {
        message_id: parseInt(grievanceId),
        sender_id
      }
    });

    if (!grievance) {
      return res.status(404).json({ error: 'Grievance not found' });
    }

    res.json({
      grievance: {
        grievance_id: grievance.message_id,
        reference_number: `GRV-2025-${grievance.message_id}`,
        category: grievance.content.match(/\[GRIEVANCE - ([^\]]+)\]/)?.[1] || 'GENERAL',
        subject: grievance.content.split(']:')[1]?.split(':')[0] || 'General',
        description: grievance.content.split(':').slice(2).join(':').trim(),
        status: grievance.is_read ? 'IN_PROGRESS' : 'PENDING',
        priority: 'HIGH',
        submitted_at: grievance.timestamp,
        responses: grievance.is_read ? [
          {
            responder: 'VP Academic',
            message: 'Your grievance is being reviewed...',
            timestamp: grievance.timestamp
          }
        ] : []
      }
    });
  } catch (error) {
    logError('Error in getGrievanceDetails:', error);
    res.status(500).json({ error: 'Failed to fetch grievance details' });
  }
};
