const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma');
const mailer = require('../src/config/mailer');
const {
  encryptTemporaryPassword,
  decryptTemporaryPassword,
  sendAndRecordCredentials,
  sendAndRecordAdmissionApprovalEmail,
  getDeliverySummaryForUser,
  clearTemporaryPasswordIfExpired,
} = require('../src/services/credentialDeliveryService');

describe('Batch 1: credentialDeliveryService & encryption', () => {
  it('encrypts and decrypts temporary passwords with AES-256-GCM without exposing plaintext', () => {
    const prevKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    try {
      const plain = 'Temp!Pass#2026';
      const encrypted = encryptTemporaryPassword(plain, { required: true });
      assert.ok(encrypted && encrypted.startsWith('v1:'));
      assert.ok(!encrypted.includes(plain));
      const decrypted = decryptTemporaryPassword(encrypted);
      assert.equal(decrypted, plain);
    } finally {
      if (prevKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = prevKey;
    }
  });

  it('returns null (does not crash) when CREDENTIAL_ENCRYPTION_KEY is missing and required=false', () => {
    const prevKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    delete process.env.CREDENTIAL_ENCRYPTION_KEY;
    try {
      const result = encryptTemporaryPassword('Secret123!', { required: false });
      assert.equal(result, null);
    } finally {
      if (prevKey !== undefined) process.env.CREDENTIAL_ENCRYPTION_KEY = prevKey;
    }
  });

  it('records a FAILED CredentialDelivery row when SMTP is not configured', async () => {
    const prevHost = process.env.SMTP_HOST;
    const prevUrl = process.env.SMTP_URL;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_URL;

    const origModel = prisma.credentialDelivery;
    let capturedData = null;
    prisma.credentialDelivery = {
      create: async ({ data }) => {
        capturedData = data;
        return { delivery_id: 42, ...data, attempted_at: new Date('2026-12-31T00:00:00Z') };
      },
    };

    try {
      const result = await sendAndRecordCredentials({
        userId: 10,
        role: 'PRINCIPAL',
        email: 'principal@school.edu.et',
        fullName: 'Test Principal',
        password: 'DoNotLogThisPassword!',
        attemptedBy: 1,
      });

      assert.equal(result.status, 'FAILED');
      assert.equal(result.delivery_id, 42);
      assert.equal(result.reason, 'Email service is not configured.');
      assert.equal(capturedData.user_id, 10);
      assert.equal(capturedData.role, 'PRINCIPAL');
      assert.equal(capturedData.status, 'FAILED');
      assert.equal(capturedData.attempted_by, 1);
      assert.ok(!JSON.stringify(result).includes('DoNotLogThisPassword!'));
      assert.ok(!JSON.stringify(capturedData).includes('DoNotLogThisPassword!'));
    } finally {
      prisma.credentialDelivery = origModel;
      if (prevHost !== undefined) process.env.SMTP_HOST = prevHost;
      if (prevUrl !== undefined) process.env.SMTP_URL = prevUrl;
    }
  });

  it('records SENT and FAILED admission approval email attempts with the approval channel', async () => {
    const origModel = prisma.credentialDelivery;
    const origSend = mailer.sendAdmissionApprovedEmail;
    const captured = [];
    prisma.credentialDelivery = {
      create: async ({ data }) => {
        captured.push(data);
        return { delivery_id: captured.length, ...data, attempted_at: new Date('2026-12-31T00:00:00Z') };
      },
    };

    try {
      mailer.sendAdmissionApprovedEmail = async () => ({ accepted: ['student@school.edu.et'] });
      const sent = await sendAndRecordAdmissionApprovalEmail({
        userId: 20,
        role: 'STUDENT',
        email: 'student@school.edu.et',
        fullName: 'Test Student',
        attemptedBy: 3,
      });

      mailer.sendAdmissionApprovedEmail = async () => {
        throw new Error('SMTP is not configured');
      };
      const failed = await sendAndRecordAdmissionApprovalEmail({
        userId: 21,
        role: 'PARENT',
        email: 'parent@school.edu.et',
        fullName: 'Test Parent',
        attemptedBy: 3,
      });

      assert.equal(sent.status, 'SENT');
      assert.equal(sent.channel, 'APPROVAL');
      assert.equal(captured[0].channel, 'APPROVAL');
      assert.equal(captured[0].reason, null);
      assert.equal(failed.status, 'FAILED');
      assert.equal(failed.reason, 'Email service is not configured.');
      assert.equal(captured[1].status, 'FAILED');
      assert.equal(captured[1].reason, 'Email service is not configured.');
      assert.equal(captured[1].attempted_by, 3);
    } finally {
      prisma.credentialDelivery = origModel;
      mailer.sendAdmissionApprovedEmail = origSend;
    }
  });

  it('does not treat failed approval email as a failed credential delivery', async () => {
    const prevHost = process.env.SMTP_HOST;
    const prevUrl = process.env.SMTP_URL;
    process.env.SMTP_HOST = 'smtp.example.test';
    delete process.env.SMTP_URL;
    const origModel = prisma.credentialDelivery;
    prisma.credentialDelivery = {
      findMany: async () => [{
        delivery_id: 1,
        user_id: 20,
        role: 'STUDENT',
        email: 'student@school.edu.et',
        channel: 'APPROVAL',
        status: 'FAILED',
        reason: 'SMTP is not configured',
        attempted_at: new Date(),
      }],
    };
    try {
      const summary = await getDeliverySummaryForUser(20);
      assert.equal(summary.has_failed_attempt, false);
      assert.equal(summary.can_view_temporary_password, false);
    } finally {
      prisma.credentialDelivery = origModel;
      if (prevHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevHost;
      if (prevUrl === undefined) delete process.env.SMTP_URL;
      else process.env.SMTP_URL = prevUrl;
    }
  });

  it('clears temporary_password_encrypted when temporary_password_expires_at has passed', async () => {
    const origUpdateMany = prisma.user.updateMany;
    let capturedArgs = null;
    prisma.user.updateMany = async (args) => {
      capturedArgs = args;
      return { count: 1 };
    };

    try {
      await clearTemporaryPasswordIfExpired(55);
      assert.equal(capturedArgs.where.user_id, 55);
      assert.deepEqual(capturedArgs.data, { temporary_password_encrypted: null });
      assert.ok(capturedArgs.where.temporary_password_expires_at.lte instanceof Date);
    } finally {
      prisma.user.updateMany = origUpdateMany;
    }
  });

  it('authController clears temporary_password_encrypted on password change, reset, and expiry', () => {
    const authSource = fs.readFileSync(
      path.join(__dirname, '../src/controllers/authController.js'),
      'utf8',
    );
    const matches = authSource.match(/temporary_password_encrypted:\s*null/g) || [];
    // login expiry, verifyOtp expiry, resetPassword, changePassword
    assert.ok(matches.length >= 4, `Expected at least 4 clears in authController.js, found ${matches.length}`);
  });
});
