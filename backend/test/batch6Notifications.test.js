const test = require('node:test');
const assert = require('node:assert/strict');
const {
  notifyChatMessage,
  notifyRecipient,
} = require('../src/utils/communicationNotifications');

test('chat notification rejects invalid recipients cleanly', async () => {
  const result = await notifyChatMessage({
    recipientId: null,
    senderId: 1,
    content: 'Hello',
    messageId: 42,
  });
  assert.deepEqual(result, { delivered: 0, reason: 'invalid_recipient' });
});

test('generic notification rejects missing recipients before dispatch', async () => {
  const result = await notifyRecipient({
    recipientId: 0,
    event: 'TEST_DECISION',
    title: 'Test',
    content: 'Test message',
  });
  assert.equal(result.delivered, 0);
  assert.equal(result.reason, 'invalid_recipient');
});
