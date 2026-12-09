const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 18. SUPPORT & HELP
// ============================================

exports.getUserGuide = async (req, res) => {
  try {
    // Mock user guide
    const guide = {
      sections: [
        {
          title: 'Getting Started',
          content: 'Welcome to the Parent Portal. This guide will help you navigate the system...'
        },
        {
          title: 'Viewing Grades',
          content: 'To view your child\'s grades, navigate to the Grades section from the dashboard...'
        },
        {
          title: 'Checking Attendance',
          content: 'Attendance records can be found in the Attendance section...'
        }
      ]
    };

    res.json({ guide });
  } catch (error) {
    logError('Error in getUserGuide:', error);
    res.status(500).json({ error: 'Failed to fetch user guide' });
  }
};

exports.submitHelpRequest = async (req, res) => {
  try {
    const { category, subject, description, priority } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    if (!parent) {
      return res.status(404).json({ error: 'Parent not found' });
    }

    const admin = await prisma.user.findFirst({
      where: {
        role: { in: ['ADMIN', 'PRINCIPAL'] },
        is_active: true
      },
      orderBy: { user_id: 'asc' },
      select: { user_id: true }
    });
    if (!admin) {
      return res.status(404).json({ error: 'Support recipient not found' });
    }

    const { message, grievance } = await prisma.$transaction(async (tx) => {
      const createdMessage = await tx.message.create({
        data: {
          sender_id: parent.user_id,
          receiver_id: admin.user_id,
          content: `[HELP REQUEST - ${category || 'GENERAL'}] [${priority || 'MEDIUM'}] ${subject}: ${description}`
        }
      });
      const createdGrievance = await tx.grievance.create({
        data: {
          submitted_by: parent.user_id,
          category: 'SUPPORT',
          subject: `[${category || 'GENERAL'}] ${subject}`,
          description: `[${priority || 'MEDIUM'}] ${description}`,
          priority: priority || 'MEDIUM',
          status: 'PENDING',
          assigned_to: admin.user_id
        }
      });
      return { message: createdMessage, grievance: createdGrievance };
    });

    res.status(201).json({
      request_id: message.message_id,
      grievance_id: grievance.grievance_id,
      reference_number: `GRV-${grievance.grievance_id}`,
      status: 'SUBMITTED',
      submitted_at: message.timestamp
    });
  } catch (error) {
    logError('Error in submitHelpRequest:', error);
    res.status(500).json({ error: 'Failed to submit help request' });
  }
};

exports.getTroubleshootingTips = async (req, res) => {
  try {
    // Mock troubleshooting tips
    const tips = [
      {
        issue: 'Cannot view grades',
        solution: 'Ensure your child is linked to your account. Contact the school administration if needed.'
      },
      {
        issue: 'Notifications not working',
        solution: 'Check your notification preferences in the Settings section.'
      },
      {
        issue: 'Login issues',
        solution: 'Ensure you are using the correct email and password. Use the "Forgot Password" link if needed.'
      }
    ];

    res.json({ tips });
  } catch (error) {
    logError('Error in getTroubleshootingTips:', error);
    res.status(500).json({ error: 'Failed to fetch troubleshooting tips' });
  }
};

exports.getSupportContact = async (req, res) => {
  try {
    // Mock support contact information
    const contact = {
      phone: '+251911000000',
      email: 'support@smartschool.edu.et',
      hours: 'Monday-Friday, 8:00-17:00',
      emergency_contact: '+251911111111'
    };

    res.json({ contact });
  } catch (error) {
    logError('Error in getSupportContact:', error);
    res.status(500).json({ error: 'Failed to fetch support contact' });
  }
};

// ============================================
// NOTIFICATIONS
// ============================================

exports.getNotifications = async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { user_id: req.user.user_id },
      orderBy: { sent_at: 'desc' },
      take: 50
    });

    // Return array format for frontend
    res.json(notifications.map(n => ({
      id: n.notification_id,
      type: n.type,
      title: n.title || n.content.split(':')[0] || 'Notification',
      body: n.content,
      read: n.is_read,
      created_at: n.sent_at
    })));
  } catch (error) {
    logError('Error in getNotifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

/** Marks one notification as read, or every unread one when notificationId is 'all'. */
exports.markNotificationRead = async (req, res) => {
  try {
    const { notificationId } = req.body;
    const userId = req.user.user_id;
    const all = notificationId === 'all';
    if (!all && !notificationId) {
      return res.status(400).json({ error: 'notificationId must be "all" or a positive integer' });
    }

    const { count } = await prisma.notification.updateMany({
      where: all
        ? { user_id: userId, is_read: false }
        : { user_id: userId, notification_id: Number(notificationId) },
      data: { is_read: true }
    });
    if (!all && count === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    // Keeps the notification bell in the page header in step
    const room = req.app.get('io')?.to(`user_${userId}`);
    if (all) room?.emit('notifications_read_all');
    else room?.emit('notification_read', { notificationId: Number(notificationId) });

    res.json({ success: true, updated: count });
  } catch (error) {
    logError('Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
};
