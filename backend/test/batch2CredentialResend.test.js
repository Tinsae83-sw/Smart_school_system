const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const prisma = require('../src/config/prisma');
const mailer = require('../src/config/mailer');
const { encryptTemporaryPassword } = require('../src/services/credentialDeliveryService');

function loadUserLifecycleControllerWithMockedMailer(sendCredentialsEmailImpl) {
  const mailerPath = require.resolve('../src/config/mailer');
  const servicePath = require.resolve('../src/services/credentialDeliveryService');
  const controllerPath = require.resolve('../src/controllers/userLifecycleController');
  const origMailer = require(mailerPath);

  require.cache[mailerPath] = {
    id: mailerPath,
    filename: mailerPath,
    loaded: true,
    exports: { ...origMailer, isEmailConfigured: () => true, sendCredentialsEmail: sendCredentialsEmailImpl },
  };
  delete require.cache[servicePath];
  delete require.cache[controllerPath];

  const controller = require(controllerPath);
  return {
    controller,
    restore() {
      require.cache[mailerPath] = {
        id: mailerPath,
        filename: mailerPath,
        loaded: true,
        exports: origMailer,
      };
      delete require.cache[servicePath];
      delete require.cache[controllerPath];
    },
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

describe('Batch 2: resend credentials', () => {
  it('reuses the valid encrypted temp password without regenerating', async () => {
    const prevKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    const origFindFirst = prisma.user.findFirst;
    const origDelivery = prisma.credentialDelivery;
    const origAudit = prisma.auditLog.create;

    let sentPassword = null;
    let deliveryRows = 0;

    const { controller, restore } = loadUserLifecycleControllerWithMockedMailer(async (_e, _n, pw) => {
      sentPassword = pw;
    });

    prisma.user.findFirst = async () => ({
      user_id: 5,
      email: 'p@school.edu.et',
      full_name: 'Principal One',
      is_active: true,
      must_change_password: true,
      password_hash: 'hash-old',
      temporary_password_expires_at: new Date(Date.now() + 60 * 60 * 1000),
      temporary_password_encrypted: encryptTemporaryPassword('ValidTemp#99'),
      principal: { employee_id: 'PRN-2026-0001' },
    });
    prisma.credentialDelivery = {
      create: async ({ data }) => {
        deliveryRows += 1;
        return { delivery_id: 100 + deliveryRows, ...data, attempted_at: new Date() };
      },
    };
    prisma.auditLog.create = async () => ({});

    try {
      const req = { params: { id: '5' }, user: { user_id: 1 }, ip: '127.0.0.1', get: () => '' };
      const res = mockRes();
      await controller.resendCredentials(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(sentPassword, 'ValidTemp#99');
      assert.equal(res.body.password_regenerated, false);
      assert.equal(deliveryRows, 1);
    } finally {
      prisma.user.findFirst = origFindFirst;
      prisma.credentialDelivery = origDelivery;
      prisma.auditLog.create = origAudit;
      restore();
      if (prevKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = prevKey;
    }
  });

  it('regenerates a new password when the previous temp password has expired', async () => {
    const prevKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    const origFindFirst = prisma.user.findFirst;
    const origDelivery = prisma.credentialDelivery;
    const origTx = prisma.$transaction;

    let sentPassword = null;
    let updatedHash = null;

    const { controller, restore } = loadUserLifecycleControllerWithMockedMailer(async (_e, _n, pw) => {
      sentPassword = pw;
    });

    prisma.user.findFirst = async () => ({
      user_id: 6,
      email: 'p2@school.edu.et',
      full_name: 'Principal Two',
      is_active: true,
      must_change_password: true,
      password_hash: 'hash-old',
      temporary_password_expires_at: new Date(Date.now() - 60 * 1000),
      temporary_password_encrypted: encryptTemporaryPassword('ExpiredTemp#11'),
      principal: { employee_id: 'PRN-2026-0002' },
    });
    prisma.credentialDelivery = {
      create: async ({ data }) => ({ delivery_id: 101, ...data, attempted_at: new Date() }),
    };
    prisma.$transaction = async (fn) => fn({
      user: {
        updateMany: async ({ data }) => {
          updatedHash = data.password_hash;
          return { count: 1 };
        },
      },
      userSession: { deleteMany: async () => ({ count: 0 }) },
      auditLog: { create: async () => ({}) },
    });

    try {
      const req = {
        params: { id: '6' },
        user: { user_id: 1 },
        ip: '127.0.0.1',
        get: () => '',
        app: { get: () => null },
      };
      const res = mockRes();
      await controller.resendCredentials(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.password_regenerated, true);
      assert.notEqual(sentPassword, 'ExpiredTemp#11');
      assert.ok(updatedHash);
    } finally {
      prisma.user.findFirst = origFindFirst;
      prisma.credentialDelivery = origDelivery;
      prisma.$transaction = origTx;
      restore();
      if (prevKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = prevKey;
    }
  });

  it('rejects resend with 409 if account is already active with changed password', async () => {
    const origFindFirst = prisma.user.findFirst;
    const { controller, restore } = loadUserLifecycleControllerWithMockedMailer(async () => {});
    prisma.user.findFirst = async () => ({
      user_id: 7,
      email: 'active@school.edu.et',
      full_name: 'Already Active',
      is_active: true,
      must_change_password: false,
      principal: { employee_id: 'PRN-2026-0003' },
    });

    try {
      const res = mockRes();
      await controller.resendCredentials({ params: { id: '7' }, user: { user_id: 1 } }, res);
      assert.equal(res.statusCode, 409);
      assert.equal(res.body.code, 'PASSWORD_ALREADY_CHANGED');
    } finally {
      prisma.user.findFirst = origFindFirst;
      restore();
    }
  });

  it('blocks resend with 503 when SMTP is not configured', async () => {
    const origHost = process.env.SMTP_HOST;
    const origUrl = process.env.SMTP_URL;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_URL;

    const origFindFirst = prisma.user.findFirst;
    const controller = require('../src/controllers/userLifecycleController');
    prisma.user.findFirst = async () => ({
      user_id: 8,
      email: 'no-smtp@school.edu.et',
      full_name: 'No SMTP',
      is_active: true,
      must_change_password: true,
      principal: { employee_id: 'PRN-2026-0004' },
    });

    try {
      assert.equal(mailer.isEmailConfigured(), false);
      const res = mockRes();
      await controller.resendCredentials({ params: { id: '8' }, user: { user_id: 1 } }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.body.code, 'EMAIL_NOT_CONFIGURED');
    } finally {
      prisma.user.findFirst = origFindFirst;
      if (origHost !== undefined) process.env.SMTP_HOST = origHost;
      if (origUrl !== undefined) process.env.SMTP_URL = origUrl;
    }
  });
});
