const test = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const notificationController = require('../src/controllers/notificationController');
const sessionController = require('../src/controllers/sessionController');

function createRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    set(key, value) {
      this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('getNotificationById rejects invalid IDs and enforces authentication', async () => {
  const unauthRes = createRes();
  await notificationController.getNotificationById(
    { params: { notificationId: '1' }, user: null },
    unauthRes
  );
  assert.equal(unauthRes.statusCode, 401);

  for (const badId of ['0', '-5', 'abc']) {
    const badRes = createRes();
    await notificationController.getNotificationById(
      { params: { notificationId: badId }, user: { user_id: 10 } },
      badRes
    );
    assert.equal(badRes.statusCode, 400);
  }
});

test('getNotificationById scopes lookup to the owner and returns 404 for non-owners', async () => {
  const originalFindFirst = prisma.notification.findFirst;
  let capturedWhere = null;

  try {
    prisma.notification.findFirst = async (args) => {
      capturedWhere = args.where;
      return null;
    };
    const notFoundRes = createRes();
    await notificationController.getNotificationById(
      { params: { notificationId: '42' }, user: { user_id: 10 } },
      notFoundRes
    );
    assert.deepEqual(capturedWhere, { notification_id: 42, user_id: 10 });
    assert.equal(notFoundRes.statusCode, 404);

    const now = new Date('2026-01-01T10:00:00Z');
    prisma.notification.findFirst = async (args) => {
      capturedWhere = args.where;
      return {
        notification_id: 42,
        type: 'ANNOUNCEMENT',
        title: 'Full title',
        content: 'Full message body',
        is_read: false,
        sent_at: now,
        metadata: { ref: 1 },
        link_url: '/student/notifications',
      };
    };
    const okRes = createRes();
    await notificationController.getNotificationById(
      { params: { notificationId: '42' }, user: { user_id: 10 } },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.headers['Cache-Control'], 'no-store');
    assert.deepEqual(okRes.body, {
      id: 42,
      type: 'ANNOUNCEMENT',
      title: 'Full title',
      body: 'Full message body',
      read: false,
      createdAt: now,
      metadata: { ref: 1 },
      linkUrl: '/student/notifications',
    });
  } finally {
    prisma.notification.findFirst = originalFindFirst;
  }
});

test('listOwnSessions marks the current session and includes expires_at', async () => {
  const originalFindMany = prisma.userSession.findMany;
  const expiresAt = new Date('2026-12-31T23:59:59Z');
  try {
    prisma.userSession.findMany = async () => [
      {
        session_id: 101,
        user_id: 7,
        login_time: new Date(),
        last_activity: new Date(),
        expires_at: expiresAt,
        ip_address: '127.0.0.1',
        user_agent: 'Browser A',
      },
      {
        session_id: 102,
        user_id: 7,
        login_time: new Date(),
        last_activity: new Date(),
        expires_at: expiresAt,
        ip_address: '127.0.0.2',
        user_agent: 'Browser B',
      },
    ];
    const res = createRes();
    await sessionController.listOwnSessions(
      {
        query: {},
        user: { user_id: 7 },
        authSession: { session_id: 102 },
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 2);
    assert.equal(res.body[0].is_current, false);
    assert.equal(res.body[1].is_current, true);
    assert.equal(res.body[0].expires_at, expiresAt);
  } finally {
    prisma.userSession.findMany = originalFindMany;
  }
});

test('revokeOwn refuses to revoke the current session by ID', async () => {
  const res = createRes();
  await sessionController.revokeOwn(
    {
      params: { id: '102' },
      user: { user_id: 7 },
      authSession: { session_id: 102 },
      app: { get: () => null },
    },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /current session/i);
});

test('revokeOwn without ID revokes only other sessions and excludes current', async () => {
  const originalFindMany = prisma.userSession.findMany;
  const originalTransaction = prisma.$transaction;
  let capturedFindWhere = null;
  let capturedDeleteWhere = null;

  try {
    prisma.userSession.findMany = async (args) => {
      capturedFindWhere = args.where;
      return [{ session_id: 101 }];
    };
    prisma.$transaction = async (fn) => {
      const tx = {
        userSession: {
          deleteMany: async (args) => {
            capturedDeleteWhere = args.where;
            return { count: 1 };
          },
        },
        auditLog: {
          create: async () => ({}),
        },
      };
      return fn(tx);
    };

    const res = createRes();
    await sessionController.revokeOwn(
      {
        params: {},
        user: { user_id: 7 },
        authSession: { session_id: 102 },
        app: { get: () => null },
        ip: '127.0.0.1',
        get: () => 'test-agent',
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(capturedFindWhere, { user_id: 7, session_id: { not: 102 } });
    assert.deepEqual(capturedDeleteWhere, { user_id: 7, session_id: { not: 102 } });
    assert.equal(res.body.revoked, true);
    assert.equal(res.body.session_count, 1);
    assert.equal(res.body.excluded_current, true);
  } finally {
    prisma.userSession.findMany = originalFindMany;
    prisma.$transaction = originalTransaction;
  }
});
