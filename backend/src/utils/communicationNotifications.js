const notificationService = require('../services/notificationService');
const { logError } = require('./safeLog');

async function notifyRecipient({ recipientId, event, title, content, linkPath, actorId, dedupeKey, urgency = 'ROUTINE' }) {
  if (!Number.isInteger(Number(recipientId)) || Number(recipientId) <= 0) return { delivered: 0, reason: 'invalid_recipient' };
  try {
    return await notificationService.dispatchNotification({
      event,
      recipients: [{ userId: Number(recipientId) }],
      actorId,
      urgency,
      dedupeKey,
      data: {
        title: String(title || event).slice(0, 200),
        content: String(content || '').slice(0, 500),
        summary: String(content || '').slice(0, 500),
        sendEmail: false,
        linkPath,
        metadata: {
          kind: event,
          dedupe_key: dedupeKey || null,
        },
      },
    });
  } catch (error) {
    logError('Communication notification dispatch failed:', error);
    return { delivered: 0, reason: 'dispatch_failed' };
  }
}

async function notifyChatMessage({ recipientId, senderId, content, messageId }) {
  return notifyRecipient({
    recipientId,
    actorId: senderId,
    event: 'CHAT_MESSAGE_RECEIVED',
    title: 'New message',
    content: String(content || '').slice(0, 500) || 'You received a new message.',
    linkPath: `/messages?message=${Number(messageId)}`,
    dedupeKey: `chat-message-${Number(messageId)}-${Number(recipientId)}`,
  });
}

async function notifyDecision({ recipientId, actorId, event, title, content, linkPath, recordId, urgency = 'IMPORTANT' }) {
  return notifyRecipient({
    recipientId,
    actorId,
    event,
    title,
    content,
    linkPath,
    urgency,
    dedupeKey: `${event}-${Number(recordId)}-${Number(recipientId)}`,
  });
}

async function notifySubmission({ recipientId, actorId, event, title, content, linkPath, recordId }) {
  return notifyRecipient({
    recipientId,
    actorId,
    event,
    title,
    content,
    linkPath,
    urgency: 'IMPORTANT',
    dedupeKey: `${event}-${Number(recordId)}-${Number(recipientId)}`,
  });
}

module.exports = {
  notifyChatMessage,
  notifyDecision,
  notifyRecipient,
  notifySubmission,
};
