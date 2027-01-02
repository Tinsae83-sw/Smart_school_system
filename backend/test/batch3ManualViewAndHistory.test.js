const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const prisma = require('../src/config/prisma');
const {
  encryptTemporaryPassword,
  revealTemporaryPassword,
} = require('../src/services/credentialDeliveryService');

describe('Batch 3 & 4: manual temporary password view & audit', () => {
  it('blocks manual view when SMTP is configured and no FAILED attempt exists', async () => {
    const prevHost = process.env.SMTP_HOST;
    process.env.SMTP_HOST = 'smtp.example.com';
    const origFindUnique = prisma.user.findUnique;
    const origDelivery = prisma.credentialDelivery;

    prisma.user.findUnique = async () => ({
      user_id: 21,
      role: 'PRINCIPAL',
      email: 'p@school.edu.et',
      is_active: true,
      must_change_password: true,
      temporary_password_expires_at: new Date(Date.now() + 60 * 60 * 1000),
      temporary_password_encrypted: 'v1:00:00:00',
    });
    prisma.credentialDelivery = {
      findMany: async () => [{ delivery_id: 1, status: 'SENT', attempted_at: new Date() }],
    };

    try {
      await assert.rejects(
        () => revealTemporaryPassword({ userId: 21, viewerUserId: 1, req: {}, writeAuditLog: async () => {} }),
        (err) => err.status === 403 && err.code === 'MANUAL_VIEW_NOT_ALLOWED',
      );
    } finally {
      prisma.user.findUnique = origFindUnique;
      prisma.credentialDelivery = origDelivery;
      if (prevHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevHost;
    }
  });

  it('reveals password after a FAILED attempt, marks temp_password_viewed_at/by, and audits without logging plaintext', async () => {
    const prevKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    const prevHost = process.env.SMTP_HOST;
    process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    process.env.SMTP_HOST = 'smtp.example.com';

    const origFindUnique = prisma.user.findUnique;
    const origDelivery = prisma.credentialDelivery;
    let markedUpdate = null;
    let auditEntry = null;

    prisma.user.findUnique = async () => ({
      user_id: 22,
      role: 'PRINCIPAL',
      email: 'failed@school.edu.et',
      is_active: true,
      must_change_password: true,
      temporary_password_expires_at: new Date(Date.now() + 60 * 60 * 1000),
      temporary_password_encrypted: encryptTemporaryPassword('SecretTemp!42'),
    });
    prisma.credentialDelivery = {
      findMany: async () => [{ delivery_id: 50, status: 'FAILED', reason: 'SMTP timeout', attempted_at: new Date() }],
      update: async (args) => {
        markedUpdate = args;
        return args;
      },
    };

    try {
      const result = await revealTemporaryPassword({
        userId: 22,
        viewerUserId: 9,
        req: {},
        writeAuditLog: async (entry) => { auditEntry = entry; },
      });

      assert.equal(result.temporary_password, 'SecretTemp!42');
      assert.equal(markedUpdate.where.delivery_id, 50);
      assert.equal(markedUpdate.data.temp_password_viewed_by, 9);
      assert.ok(markedUpdate.data.temp_password_viewed_at instanceof Date);
      assert.equal(auditEntry.action, 'TEMPORARY_PASSWORD_VIEWED');
      assert.ok(!JSON.stringify(auditEntry).includes('SecretTemp!42'));
    } finally {
      prisma.user.findUnique = origFindUnique;
      prisma.credentialDelivery = origDelivery;
      if (prevKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = prevKey;
      if (prevHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevHost;
    }
  });
});
