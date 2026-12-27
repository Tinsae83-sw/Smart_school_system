const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { resolveNotificationLink } = require('../utils/notificationLinks');

async function getNotifications(req, res) {
  try {
    const userId = req.user?.user_id;
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { user_id: userId },
        orderBy: { sent_at: 'desc' },
        take: 30,
        select: {
          notification_id: true,
          type: true,
          title: true,
          content: true,
          is_read: true,
          sent_at: true,
          metadata: true,
          link_url: true,
        },
      }),
      prisma.notification.count({
        where: { user_id: userId, is_read: false },
      }),
    ]);

    res.set('Cache-Control', 'no-store');
    res.json({
      unreadCount,
      notifications: notifications.map((notification) => ({
        id: notification.notification_id,
        type: notification.type,
        title: notification.title || notification.type,
        body: notification.content,
        read: notification.is_read,
        createdAt: notification.sent_at,
        metadata: notification.metadata,
        linkUrl: resolveNotificationLink({
          type: notification.type,
          metadata: notification.metadata,
          role: req.user?.role,
          existingLinkUrl: notification.link_url,
        }),
      })),
    });
  } catch (error) {
    logError('Error fetching user notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
}

async function markNotificationRead(req, res) {
  try {
    const userId = req.user?.user_id;
    const notificationId = Number(req.params.notificationId);
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ error: 'Invalid notification ID' });
    }

    const result = await prisma.notification.updateMany({
      where: { notification_id: notificationId, user_id: userId },
      data: { is_read: true, is_sent: true },
    });
    if (result.count === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    req.app.get('io')?.to(`user_${userId}`).emit('notification_read', { notificationId });
    res.json({ success: true });
  } catch (error) {
    logError('Error marking user notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    const userId = req.user?.user_id;
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    await prisma.notification.updateMany({
      where: { user_id: userId, is_read: false },
      data: { is_read: true, is_sent: true },
    });
    req.app.get('io')?.to(`user_${userId}`).emit('notifications_read_all');
    res.json({ success: true });
  } catch (error) {
    logError('Error marking all user notifications as read:', error);
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
}

function serializeNotification(notification, role) {
  return {
    id: notification.notification_id,
    type: notification.type,
    title: notification.title || notification.type,
    body: notification.content,
    read: notification.is_read,
    createdAt: notification.sent_at,
    metadata: notification.metadata,
    linkUrl: resolveNotificationLink({
      type: notification.type,
      metadata: notification.metadata,
      role,
      existingLinkUrl: notification.link_url,
    }),
  };
}

async function getNotificationById(req, res) {
  try {
    const userId = req.user?.user_id;
    const notificationId = Number(req.params.notificationId);
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ error: 'Invalid notification ID' });
    }

    const notification = await prisma.notification.findFirst({
      where: { notification_id: notificationId, user_id: userId },
      select: {
        notification_id: true,
        type: true,
        title: true,
        content: true,
        is_read: true,
        sent_at: true,
        metadata: true,
        link_url: true,
      },
    });
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.set('Cache-Control', 'no-store');
    res.json(serializeNotification(notification, req.user?.role));
  } catch (error) {
    logError('Error fetching user notification:', error);
    res.status(500).json({ error: 'Failed to fetch notification' });
  }
}

module.exports = {
  getNotifications,
  getNotificationById,
  markNotificationRead,
  markAllNotificationsRead,
};
