const { test } = require('node:test');
const assert = require('node:assert/strict');
const { writeAuditLog } = require('../src/utils/auditLog');

test('audit logs store the authenticated actor and redact secrets in details', async () => {
  let savedData;
  const client = {
    auditLog: {
      async create({ data }) {
        savedData = data;
        return data;
      },
    },
  };
  const req = {
    user: { user_id: 42 },
    ip: '192.0.2.10',
    get: (name) => (name === 'user-agent' ? 'test-agent' : undefined),
  };

  await writeAuditLog({
    client,
    req,
    action: 'RESET_PASSWORD',
    targetType: 'user',
    targetId: 7,
    details: { password: 'never-store-this', changed: true },
  });

  assert.equal(savedData.user_id, 42);
  assert.equal(savedData.target_type, 'user');
  assert.equal(savedData.target_id, '7');
  assert.equal(savedData.ip_address, '192.0.2.10');
  assert.equal(savedData.user_agent, 'test-agent');
  assert.equal(savedData.details.password, '[REDACTED]');
});

test('audit log rejects writes without an authenticated actor', async () => {
  await assert.rejects(
    writeAuditLog({
      client: { auditLog: { create: async () => null } },
      req: { user: { user_id: 0 }, get: () => undefined },
      action: 'UPDATE_USER',
    }),
    /authenticated actor is required/,
  );
});
