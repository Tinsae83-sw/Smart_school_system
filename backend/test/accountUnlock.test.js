const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const bcrypt = require('bcrypt');

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    cookie() {},
    clearCookie() {},
    on() {},
  };
}

function makeMockEnv({ threshold = 3, durationMinutes = 15 } = {}) {
  const users = new Map();
  const auditLogs = [];

  const prismaMock = {
    user: {
      findUnique: async ({ where }) => {
        for (const user of users.values()) {
          if (where.email && user.email === where.email) return { ...user };
          if (where.user_id && user.user_id === where.user_id) return { ...user };
        }
        return null;
      },
      update: async ({ where, data }) => {
        const user = users.get(where.user_id);
        if (!user) throw new Error('User not found');
        if (data.login_failed_attempts && typeof data.login_failed_attempts === 'object' && data.login_failed_attempts.increment) {
          user.login_failed_attempts += data.login_failed_attempts.increment;
        } else if (data.login_failed_attempts !== undefined) {
          user.login_failed_attempts = data.login_failed_attempts;
        }
        if (data.login_blocked_until !== undefined) user.login_blocked_until = data.login_blocked_until;
        return { ...user };
      },
    },
    auditLog: {
      create: async ({ data }) => { auditLogs.push(data); return data; },
    },
    $transaction: async (fn) => fn(prismaMock),
  };

  const replaceModule = (relativePath, exportsObj) => {
    const resolved = require.resolve(relativePath);
    const previous = require.cache[resolved];
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: exportsObj };
    return () => {
      if (previous) require.cache[resolved] = previous;
      else delete require.cache[resolved];
    };
  };

  const restores = [
    replaceModule('../src/config/prisma', prismaMock),
    replaceModule('../src/utils/systemSettings', {
      getSetting: async (key) => {
        if (key === 'lockout_threshold') return { attempts: threshold };
        if (key === 'lockout_duration_minutes') return { minutes: durationMinutes };
        if (key === 'otp_policy') return { enabled: false, ttl_minutes: 5, attempts: 3 };
        return {};
      },
    }),
    replaceModule('../src/utils/authSession', {
      createLoginSession: async () => ({ session_id: 1 }),
      verifyAccessToken: async () => ({ user: null }),
      revokeSession: async () => {},
    }),
    replaceModule('../src/utils/authCookies', {
      setSessionCookie: () => {},
      clearSessionCookie: () => {},
      getRequestTokens: () => [],
    }),
    replaceModule('../src/config/jwt', { JWT_SECRET: 'test-secret-key-for-unit-test-only', JWT_EXPIRES_IN: '1h' }),
    replaceModule('../src/config/mailer', {
      sendOtpEmail: async () => {},
      sendTemporaryPasswordEmail: async () => {},
      sendCredentialsEmail: async () => {},
    }),
    replaceModule('../src/services/passwordRecoveryService', {
      requestTemporaryPassword: async () => ({ status: 200 }),
    }),
  ];

  // Clear controller/route cache so mocks are injected
  for (const mod of ['../src/controllers/authController', '../src/controllers/userLifecycleController', '../src/routes/authRoutes']) {
    delete require.cache[require.resolve(mod)];
  }

  const authController = require('../src/controllers/authController');
  const userLifecycleController = require('../src/controllers/userLifecycleController');
  const authRoutes = require('../src/routes/authRoutes');

  return {
    users,
    auditLogs,
    authController,
    userLifecycleController,
    authRoutes,
    cleanup() {
      for (const restore of restores) restore();
      for (const mod of ['../src/controllers/authController', '../src/controllers/userLifecycleController', '../src/routes/authRoutes']) {
        delete require.cache[require.resolve(mod)];
      }
    },
  };
}

test('lock -> unlock -> immediate sign-in uses database as single source of truth', async () => {
  const env = makeMockEnv({ threshold: 3, durationMinutes: 15 });
  try {
    assert.equal(env.authRoutes.resetLoginLimiter, undefined);
    const passwordHash = await bcrypt.hash('ValidPass123!', 4);
    env.users.set(42, {
      user_id: 42,
      email: 'teacher@school.edu',
      full_name: 'Test Teacher',
      phone_number: '+251911000000',
      password_hash: passwordHash,
      role: 'TEACHER',
      is_active: true,
      must_change_password: false,
      temporary_password_expires_at: null,
      login_failed_attempts: 0,
      login_blocked_until: null,
    });

    const baseReq = { ip: '127.0.0.1', get: () => 'node-test' };

    // 1. Two wrong passwords leave 1 attempt remaining
    for (let i = 1; i <= 2; i++) {
      const res = makeRes();
      await env.authController.login({ ...baseReq, body: { email: 'teacher@school.edu', password: 'wrong' } }, res);
      assert.equal(res.statusCode, 401);
      assert.equal(res.body.attemptsLeft, 3 - i);
    }

    // 2. Third wrong password locks the account in DB
    const lockRes = makeRes();
    await env.authController.login({ ...baseReq, body: { email: 'teacher@school.edu', password: 'wrong' } }, lockRes);
    assert.equal(lockRes.statusCode, 429);
    assert.equal(lockRes.body.code, 'LOGIN_BLOCKED');
    assert.ok(lockRes.body.unlockAt);
    assert.ok(env.users.get(42).login_blocked_until > new Date());

    // 3. Even correct password fails while locked
    const blockedRes = makeRes();
    await env.authController.login({ ...baseReq, body: { email: 'teacher@school.edu', password: 'ValidPass123!' } }, blockedRes);
    assert.equal(blockedRes.statusCode, 429);
    assert.equal(blockedRes.body.code, 'LOGIN_BLOCKED');

    // 4. Admin unlocks -> clears counter and lock immediately
    const unlockRes = makeRes();
    await env.userLifecycleController.unlockUser(
      { params: { id: '42' }, user: { user_id: 1, role: 'ADMIN' }, ip: '127.0.0.1', get: () => 'node-test' },
      unlockRes
    );
    assert.equal(unlockRes.statusCode, 200);
    assert.equal(env.users.get(42).login_failed_attempts, 0);
    assert.equal(env.users.get(42).login_blocked_until, null);

    // 5. Immediate sign-in succeeds
    const loginRes = makeRes();
    await env.authController.login({ ...baseReq, body: { email: 'teacher@school.edu', password: 'ValidPass123!' } }, loginRes);
    assert.equal(loginRes.statusCode, 200);
    assert.ok(loginRes.body.token);
  } finally {
    env.cleanup();
  }
});

test('successful login clears prior partial failed attempts', async () => {
  const env = makeMockEnv({ threshold: 3, durationMinutes: 15 });
  try {
    const passwordHash = await bcrypt.hash('ValidPass123!', 4);
    env.users.set(7, {
      user_id: 7,
      email: 'parent@school.edu',
      full_name: 'Test Parent',
      phone_number: '+251911000001',
      password_hash: passwordHash,
      role: 'PARENT',
      is_active: true,
      must_change_password: false,
      temporary_password_expires_at: null,
      login_failed_attempts: 2,
      login_blocked_until: null,
    });

    const res = makeRes();
    await env.authController.login(
      { ip: '127.0.0.1', get: () => 'node-test', body: { email: 'parent@school.edu', password: 'ValidPass123!' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(env.users.get(7).login_failed_attempts, 0);
    assert.equal(env.users.get(7).login_blocked_until, null);
  } finally {
    env.cleanup();
  }
});

test('inactive and expired temporary password accounts report exact reason, not locked', async () => {
  const env = makeMockEnv({ threshold: 3, durationMinutes: 15 });
  try {
    const passwordHash = await bcrypt.hash('ValidPass123!', 4);
    env.users.set(10, {
      user_id: 10,
      email: 'inactive@school.edu',
      full_name: 'Inactive User',
      phone_number: '+251911000010',
      password_hash: passwordHash,
      role: 'TEACHER',
      is_active: false,
      must_change_password: false,
      temporary_password_expires_at: null,
      login_failed_attempts: 0,
      login_blocked_until: null,
    });
    env.users.set(11, {
      user_id: 11,
      email: 'expired@school.edu',
      full_name: 'Expired User',
      phone_number: '+251911000011',
      password_hash: passwordHash,
      role: 'TEACHER',
      is_active: true,
      must_change_password: true,
      temporary_password_expires_at: new Date(Date.now() - 60 * 1000),
      login_failed_attempts: 0,
      login_blocked_until: null,
    });

    const inactiveRes = makeRes();
    await env.authController.login(
      { ip: '127.0.0.1', get: () => 'node-test', body: { email: 'inactive@school.edu', password: 'ValidPass123!' } },
      inactiveRes
    );
    assert.equal(inactiveRes.statusCode, 403);
    assert.equal(inactiveRes.body.code, 'ACCOUNT_DISABLED');
    assert.match(inactiveRes.body.error, /disabled/i);

    const expiredRes = makeRes();
    await env.authController.login(
      { ip: '127.0.0.1', get: () => 'node-test', body: { email: 'expired@school.edu', password: 'ValidPass123!' } },
      expiredRes
    );
    assert.equal(expiredRes.statusCode, 401);
    assert.equal(expiredRes.body.code, 'TEMPORARY_PASSWORD_EXPIRED');
    assert.match(expiredRes.body.error, /expired/i);
  } finally {
    env.cleanup();
  }
});

test('IP login limiter skips successful logins and blocks repeated failures from one IP', async () => {
  const env = makeMockEnv({ threshold: 3, durationMinutes: 15 });
  try {
    const app = express();
    app.use(express.json());
    const limiter = env.authRoutes.createLoginIpLimiter({ limit: 3, windowMinutes: 15 });
    app.post('/login', limiter, (req, res) => {
      if (req.body.ok) return res.status(200).json({ token: 'ok' });
      return res.status(401).json({ error: 'Invalid email or password' });
    });

    const server = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    const postLogin = async (payload) => {
      const response = await fetch(`http://127.0.0.1:${port}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return { status: response.status, body: await response.json() };
    };

    try {
      // Many successful logins from one shared IP are never blocked
      for (let i = 0; i < 10; i++) {
        const result = await postLogin({ ok: true });
        assert.equal(result.status, 200);
      }

      // Repeated failures up to the configured limit are allowed to return 401
      for (let i = 0; i < 3; i++) {
        const result = await postLogin({ ok: false });
        assert.equal(result.status, 401);
      }

      // Next request from the same IP is rate limited
      const blocked = await postLogin({ ok: false });
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.code, 'LOGIN_IP_RATE_LIMITED');
      assert.match(blocked.body.error, /network/i);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    env.cleanup();
  }
});
