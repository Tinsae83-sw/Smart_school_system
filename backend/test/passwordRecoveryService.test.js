const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { requestTemporaryPassword, getRecoveryRestriction } = require('../src/services/passwordRecoveryService');
const { createForgotPasswordEmailLimiter } = require('../src/routes/authRoutes');

function recoveryDb(user, { updateCount = 1 } = {}) {
  const updates = [];
  const revokedSessions = [];
  return {
    updates,
    revokedSessions,
    user: {
      findUnique: async () => user,
    },
    $transaction: async (callback) => callback({
      user: {
        updateMany: async (args) => {
          updates.push(args);
          return { count: updateCount };
        },
      },
      userSession: {
        deleteMany: async (args) => revokedSessions.push(args),
      },
    }),
  };
}

function activeUser(overrides = {}) {
  return {
    user_id: 20,
    email: 'person@example.test',
    full_name: 'Test Person',
    password_hash: 'old-password-hash',
    is_active: true,
    role: 'TEACHER',
    login_blocked_until: null,
    student: null,
    parent: null,
    ...overrides,
  };
}

test('temporary password recovery emails first, then forces a password change and revokes sessions', async () => {
  const db = recoveryDb(activeUser());
  const expiresAt = new Date('2035-01-02T03:04:05.000Z');
  const sent = [];
  const result = await requestTemporaryPassword({
    db,
    email: 'person@example.test',
    sendEmail: async (...args) => sent.push(args),
    now: () => new Date('2035-01-01T03:04:05.000Z'),
    generatePassword: () => 'Temporary123!',
    getExpiry: () => expiresAt,
  });

  assert.equal(result.code, 'TEMPORARY_PASSWORD_SENT');
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1], 'Temporary123!');
  assert.equal(db.updates.length, 1);
  assert.equal(db.updates[0].data.must_change_password, true);
  assert.equal(db.updates[0].data.temporary_password_expires_at, expiresAt);
  assert.equal(db.updates[0].data.login_failed_attempts, 0);
  assert.equal(db.revokedSessions.length, 1);
  assert.equal(await bcrypt.compare('Temporary123!', db.updates[0].data.password_hash), true);
});

test('mail failure leaves the existing password untouched', async () => {
  const db = recoveryDb(activeUser());
  const result = await requestTemporaryPassword({
    db,
    email: 'person@example.test',
    sendEmail: async () => { throw new Error('SMTP unavailable'); },
  });

  assert.equal(result.code, 'EMAIL_DELIVERY_FAILED');
  assert.equal(result.status, 502);
  assert.equal(db.updates.length, 0);
  assert.equal(db.revokedSessions.length, 0);
});

test('recovery distinguishes unregistered, pending, deactivated and locked accounts', () => {
  assert.equal(getRecoveryRestriction(null).code, 'ACCOUNT_NOT_REGISTERED');
  assert.equal(getRecoveryRestriction(activeUser({
    is_active: false,
    role: 'STUDENT',
    student: { admission_application: { status: 'PENDING_APPROVAL' } },
  })).code, 'ADMISSION_PENDING');
  assert.equal(getRecoveryRestriction(activeUser({ is_active: false })).code, 'ACCOUNT_DEACTIVATED');

  const retryAt = new Date(Date.now() + 60_000);
  const locked = getRecoveryRestriction(activeUser({ login_blocked_until: retryAt }));
  assert.equal(locked.code, 'ACCOUNT_LOCKED');
  assert.equal(locked.retryAt, retryAt.toISOString());
});

test('email limiter counts case-insensitive addresses and resets after its window', () => {
  let timestamp = 1000;
  const middleware = createForgotPasswordEmailLimiter({
    limit: 2,
    windowMs: 1000,
    now: () => timestamp,
  });
  const call = (email) => {
    let nextCalled = false;
    const response = {
      headers: {},
      statusCode: 200,
      set(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    middleware({ body: { email } }, response, () => { nextCalled = true; });
    return { response, nextCalled };
  };

  assert.equal(call(' Person@example.test ').nextCalled, true);
  assert.equal(call('person@example.test').nextCalled, true);
  const limited = call('PERSON@example.test');
  assert.equal(limited.nextCalled, false);
  assert.equal(limited.response.statusCode, 429);
  assert.equal(limited.response.headers['Retry-After'], '1');

  timestamp += 1000;
  assert.equal(call('person@example.test').nextCalled, true);
});
