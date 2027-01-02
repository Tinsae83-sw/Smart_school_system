const { logError } = require('./safeLog');
const { notifyChatMessage } = require('./communicationNotifications');
const { resolveNotificationLink } = require('./notificationLinks');

function emitNewNotification(io, notification) {
  if (!io || !Number.isInteger(notification?.user_id)) return;
  io.to(`user_${notification.user_id}`).emit('new_notification');
}

function emitNewNotifications(io, userIds) {
  if (!io || !Array.isArray(userIds)) return;
  for (const userId of userIds) {
    if (Number.isInteger(userId)) {
      io.to(`user_${userId}`).emit('new_notification');
    }
  }
}

async function createNotificationsForUsers(prisma, io, userIds, notification) {
  const recipients = [...new Set(userIds.filter(Number.isInteger))];
  if (recipients.length === 0) return 0;

  let roleMap = new Map();
  if (!notification.link_url && prisma.user?.findMany) {
    const users = await prisma.user.findMany({
      where: { user_id: { in: recipients } },
      select: { user_id: true, role: true },
    }).catch(() => []);
    roleMap = new Map(users.map((u) => [u.user_id, u.role]));
  }

  await prisma.notification.createMany({
    data: recipients.map((user_id) => ({
      user_id,
      type: notification.type,
      title: notification.title,
      content: notification.content,
      is_read: false,
      is_sent: false,
      metadata: notification.metadata || undefined,
      link_url: resolveNotificationLink({
        type: notification.type,
        metadata: notification.metadata,
        role: roleMap.get(user_id),
        existingLinkUrl: notification.link_url,
      }),
    })),
  });
  emitNewNotifications(io, recipients);
  return recipients.length;
}

async function createMessageNotification(prisma, io, { userId, content, messageId }) {
  return notifyChatMessage({
    recipientId: userId,
    content,
    messageId,
  });
}

async function notifyFinanceOfficerOfPurchaseDecision(prisma, io, request) {
  if (!Number.isInteger(request?.requested_by)) return;
  try {
    const recipient = await prisma.user.findFirst({
      where: {
        user_id: request.requested_by,
        role: 'FINANCIAL_OFFICER',
        is_active: true,
      },
      select: { user_id: true },
    });
    if (!recipient) return;

    const notification = await prisma.notification.create({
      data: {
        user_id: recipient.user_id,
        type: 'SYSTEM',
        title: `Purchase request ${String(request.status).toLowerCase()}`,
        content: `${request.item_name} (${request.request_number}) was ${String(request.status).toLowerCase()}.`,
        metadata: { kind: 'PURCHASE_REQUEST', request_id: request.request_id },
        link_url: resolveNotificationLink({
          type: 'SYSTEM',
          metadata: { kind: 'PURCHASE_REQUEST', request_id: request.request_id },
          role: 'FINANCIAL_OFFICER',
        }),
      },
    });
    emitNewNotification(io, notification);
  } catch (error) {
    logError('Purchase request notification delivery failed:', error);
  }
}

module.exports = {
  emitNewNotification,
  emitNewNotifications,
  createNotificationsForUsers,
  createMessageNotification,
  notifyFinanceOfficerOfPurchaseDecision,
};

