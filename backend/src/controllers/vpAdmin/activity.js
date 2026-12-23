const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Activities (Recent Activity)
exports.getActivities = async (req, res) => {
  try {
    // Get recent audit logs as activities
    const auditLogs = await prisma.auditLog.findMany({
      include: {
        user: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 20,
    });

    const activities = auditLogs.map(log => ({
      id: log.log_id,
      type: log.action,
      description: `${log.user?.full_name || 'Unknown'} ${log.action.toLowerCase()}`,
      timestamp: log.timestamp,
    }));

    res.json(activities);
  } catch (error) {
    logError('Get activities error:', error);
    res.status(500).json({ error: 'Failed to fetch activities' });
  }
};


// Notifications
exports.getNotifications = async (req, res) => {
  try {
    const notifications = [];

    // Real user notifications (e.g. school announcements & urgent alerts fanned out to this user)
    const userId = req.user_id || req.user?.user_id;
    if (userId) {
      const realNotifications = await prisma.notification.findMany({
        where: { user_id: userId },
        orderBy: { sent_at: 'desc' },
        take: 20,
      });
      realNotifications.forEach((n) => {
        notifications.push({
          id: `notif-${n.notification_id}`,
          type: n.type || 'SYSTEM',
          message: n.title ? `${n.title}: ${n.content}` : n.content,
          title: n.title,
          priority: 'MEDIUM',
          timestamp: n.sent_at,
          read: Boolean(n.is_read),
        });
      });
    }

    // Check for pending requests
    const pendingPurchaseRequests = await prisma.purchaseRequest.count({ where: { status: 'PENDING' } });
    if (pendingPurchaseRequests > 0) {
      notifications.push({
        id: Date.now(),
        type: 'PURCHASE_REQUEST',
        message: `${pendingPurchaseRequests} pending purchase request(s)`,
        priority: 'MEDIUM',
        timestamp: new Date(),
      });
    }

    // Check for pending maintenance
    const pendingMaintenance = await prisma.facilityMaintenance.count({ where: { status: 'PENDING' } });
    if (pendingMaintenance > 0) {
      notifications.push({
        id: Date.now() + 1,
        type: 'MAINTENANCE',
        message: `${pendingMaintenance} pending maintenance request(s)`,
        priority: 'HIGH',
        timestamp: new Date(),
      });
    }

    // Check for open incidents
    const openIncidents = await prisma.incident.count({ where: { status: { not: 'CLOSED' } } });
    if (openIncidents > 0) {
      notifications.push({
        id: Date.now() + 2,
        type: 'INCIDENT',
        message: `${openIncidents} open incident(s)`,
        priority: 'HIGH',
        timestamp: new Date(),
      });
    }

    res.json(notifications);
  } catch (error) {
    logError('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};
