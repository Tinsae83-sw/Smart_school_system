const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const prisma = require('../src/config/prisma');
const userLifecycleController = require('../src/controllers/userLifecycleController');
const admissionController = require('../src/controllers/admissionController');
const {
  decryptTemporaryPassword,
  encryptTemporaryPassword,
} = require('../src/services/credentialDeliveryService');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeReq({ role = 'REGISTRAR', body = {} } = {}) {
  return {
    params: { id: '31', userId: '42' },
    body,
    user: { user_id: 7, role },
    ip: '127.0.0.1',
    get: () => 'test-agent',
    app: { get: () => null },
  };
}

describe('Registrar active-student credential recovery', () => {
  it('stores a fresh password, records SMTP failure, and allows confirmed manual view', async () => {
    const previousEnv = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_URL: process.env.SMTP_URL,
      CREDENTIAL_ENCRYPTION_KEY: process.env.CREDENTIAL_ENCRYPTION_KEY,
    };
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_URL;
    process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');

    const original = {
      applicationFindUnique: prisma.admissionApplication.findUnique,
      userFindUnique: prisma.user.findUnique,
      transaction: prisma.$transaction,
      delivery: prisma.credentialDelivery,
      auditCreate: prisma.auditLog.create,
    };
    const auditEntries = [];
    let userUpdate = null;
    let deliveryData = null;
    let viewedUpdate = null;
    const application = {
      application_id: 31,
      status: 'ACTIVE',
      no_guardian_available: true,
      student: { user_id: 42, student_parents: [] },
    };
    let currentUser = {
      user_id: 42,
      role: 'STUDENT',
      email: 'student@example.org',
      full_name: 'Test Student',
      is_active: true,
      must_change_password: true,
      password_hash: 'expired-hash',
      temporary_password_expires_at: new Date(Date.now() - 60_000),
      temporary_password_encrypted: encryptTemporaryPassword('ExpiredTemp#88', { required: true }),
    };
    const oldDelivery = {
      delivery_id: 90,
      user_id: 42,
      role: 'STUDENT',
      email: 'student@example.org',
      channel: 'EMAIL',
      status: 'FAILED',
      reason: 'Earlier delivery failed.',
      attempted_at: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
      temp_password_viewed_at: null,
      temp_password_viewed_by: null,
    };

    prisma.admissionApplication.findUnique = async () => application;
    prisma.user.findUnique = async () => currentUser;
    prisma.$transaction = async (callback) => callback({
      user: {
        updateMany: async ({ data }) => {
          userUpdate = data;
          currentUser = { ...currentUser, ...data };
          return { count: 1 };
        },
        userSession: undefined,
      },
      userSession: { deleteMany: async () => ({ count: 0 }) },
      auditLog: {
        create: async ({ data }) => {
          auditEntries.push(data);
          return data;
        },
      },
    });
    prisma.credentialDelivery = {
      create: async ({ data }) => {
        deliveryData = data;
        return {
          delivery_id: 91,
          ...data,
          attempted_at: new Date(),
        };
      },
      findMany: async () => [
        {
          delivery_id: 91,
          user_id: 42,
          role: 'STUDENT',
          email: 'student@example.org',
          channel: 'EMAIL',
          status: 'FAILED',
          reason: 'Email service is not configured.',
          attempted_at: new Date(),
          temp_password_viewed_at: null,
          temp_password_viewed_by: null,
        },
        oldDelivery,
      ],
      update: async (args) => {
        viewedUpdate = args;
        return args;
      },
    };
    prisma.auditLog.create = async ({ data }) => {
      auditEntries.push(data);
      return data;
    };

    try {
      const resendRes = mockRes();
      await userLifecycleController.resendActiveStudentCredentials(makeReq(), resendRes);

      assert.equal(resendRes.statusCode, 502);
      assert.equal(resendRes.body.manual_view_available, true);
      assert.equal(userUpdate.must_change_password, true);
      assert.ok(userUpdate.temporary_password_encrypted.startsWith('v1:'));
      assert.ok(userUpdate.temporary_password_expires_at > new Date());
      assert.notEqual(decryptTemporaryPassword(userUpdate.temporary_password_encrypted), 'ExpiredTemp#88');
      assert.equal(deliveryData.channel, 'EMAIL');
      assert.equal(deliveryData.status, 'FAILED');
      assert.equal(deliveryData.attempted_by, 7);
      assert.equal(auditEntries[0].action, 'ACTIVE_STUDENT_CREDENTIAL_RECOVERY_REQUESTED');
      assert.equal(auditEntries[0].details.no_guardian_available, true);

      const viewRes = mockRes();
      await admissionController.viewAdmissionTemporaryPassword(
        makeReq({ body: { confirmed: true } }),
        viewRes
      );
      assert.equal(viewRes.statusCode, 200);
      assert.ok(viewRes.body.data.temporary_password);
      assert.equal(
        viewRes.body.data.temporary_password,
        decryptTemporaryPassword(userUpdate.temporary_password_encrypted)
      );
      assert.equal(viewedUpdate.where.delivery_id, 91);
      assert.equal(viewedUpdate.data.temp_password_viewed_by, 7);
      assert.equal(oldDelivery.temp_password_viewed_at, null);
      assert.ok(auditEntries.some((entry) => entry.action === 'TEMPORARY_PASSWORD_VIEWED'));
    } finally {
      prisma.admissionApplication.findUnique = original.applicationFindUnique;
      prisma.user.findUnique = original.userFindUnique;
      prisma.$transaction = original.transaction;
      prisma.credentialDelivery = original.delivery;
      prisma.auditLog.create = original.auditCreate;
      if (previousEnv.SMTP_HOST === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = previousEnv.SMTP_HOST;
      if (previousEnv.SMTP_URL === undefined) delete process.env.SMTP_URL;
      else process.env.SMTP_URL = previousEnv.SMTP_URL;
      if (previousEnv.CREDENTIAL_ENCRYPTION_KEY === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = previousEnv.CREDENTIAL_ENCRYPTION_KEY;
    }
  });

  it('requires an audited confirmation outside the no-guardian exception and rejects other roles', async () => {
    const originalFindUnique = prisma.admissionApplication.findUnique;
    prisma.admissionApplication.findUnique = async () => ({
      application_id: 31,
      status: 'ACTIVE',
      no_guardian_available: false,
      student: { user_id: 42 },
    });

    try {
      const missingConfirmation = mockRes();
      await userLifecycleController.resendActiveStudentCredentials(makeReq(), missingConfirmation);
      assert.equal(missingConfirmation.statusCode, 400);
      assert.equal(missingConfirmation.body.code, 'RECOVERY_CONFIRMATION_REQUIRED');

      const wrongRole = mockRes();
      await userLifecycleController.resendActiveStudentCredentials(
        makeReq({ role: 'PRINCIPAL' }),
        wrongRole
      );
      assert.equal(wrongRole.statusCode, 403);
    } finally {
      prisma.admissionApplication.findUnique = originalFindUnique;
    }
  });
});
