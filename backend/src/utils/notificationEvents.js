const { logError } = require('./safeLog');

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

  await prisma.notification.createMany({
    data: recipients.map((user_id) => ({
      user_id,
      type: notification.type,
      title: notification.title,
      content: notification.content,
      is_read: false,
      is_sent: false,
      metadata: notification.metadata || undefined,
    })),
  });
  emitNewNotifications(io, recipients);
  return recipients.length;
}

async function createMessageNotification(prisma, io, { userId, content, messageId }) {
  try {
    const notification = await prisma.notification.create({
      data: {
        user_id: userId,
        type: 'MESSAGE',
        title: 'New message',
        content: String(content || '').slice(0, 500) || 'You received a new message.',
        metadata: { message_id: messageId },
      },
    });
    emitNewNotification(io, notification);
    return notification;
  } catch (error) {
    logError('Failed to create message notification:', error);
    return null;
  }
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

