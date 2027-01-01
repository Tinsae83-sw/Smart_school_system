const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const prisma = require('../src/config/prisma');
const { JWT_SECRET } = require('../src/config/jwt');

function loadParentAuthWithMockedSession(mockVerifyAccessToken) {
  const authSessionPath = require.resolve('../src/utils/authSession');
  const authMiddlewarePath = require.resolve('../src/middleware/authMiddleware');
  const parentAuthPath = require.resolve('../src/middleware/parentAuth');

  const origSession = require(authSessionPath);
  require.cache[authSessionPath] = {
    id: authSessionPath,
    filename: authSessionPath,
    loaded: true,
    exports: { ...origSession, verifyAccessToken: mockVerifyAccessToken },
  };
  delete require.cache[authMiddlewarePath];
  delete require.cache[parentAuthPath];

  const parentAuth = require(parentAuthPath);
  return {
    parentAuth,
    restore() {
      require.cache[authSessionPath] = {
        id: authSessionPath,
        filename: authSessionPath,
        loaded: true,
        exports: origSession,
      };
      delete require.cache[authMiddlewarePath];
      delete require.cache[parentAuthPath];
    },
  };
}

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(k, v) { this.headers[k] = v; return this; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

describe('Batch 9: dual staff/parent access via parentAuth', () => {
  it('allows a TEACHER with a linked Parent profile to access /api/parent while keeping TEACHER role', async () => {
    const origFindUnique = prisma.parent.findUnique;
    const { parentAuth, restore } = loadParentAuthWithMockedSession(async () => ({
      user: { user_id: 77, full_name: 'Abebe Teacher', email: 'abebe@school.edu.et', role: 'TEACHER', must_change_password: false },
      session: { session_id: 1 },
    }));
    prisma.parent.findUnique = async ({ where }) => {
      assert.equal(where.user_id, 77);
      return {
        parent_id: 901,
        student_parents: [
          { student_id: 10, student: { user_id: 200, admission_application: { status: 'ACTIVE' } } },
        ],
      };
    };

    try {
      const token = jwt.sign({ userId: 77, role: 'TEACHER' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` }, params: { childId: '10' } };
      const res = mockRes();
      let nextCalled = false;

      await new Promise((resolve) => {
        parentAuth(req, res, () => {
          nextCalled = true;
          resolve();
        });
        setTimeout(resolve, 100);
      });

      assert.equal(nextCalled, true);
      assert.equal(req.user.role, 'TEACHER');
      assert.equal(req.user.is_dual_role_parent, true);
      assert.equal(req.user.parent_id, 901);
      assert.deepEqual(req.user.approved_student_ids, [10]);
    } finally {
      prisma.parent.findUnique = origFindUnique;
      restore();
    }
  });

  it('rejects a TEACHER without a linked Parent profile with 403', async () => {
    const origFindUnique = prisma.parent.findUnique;
    const { parentAuth, restore } = loadParentAuthWithMockedSession(async () => ({
      user: { user_id: 88, full_name: 'No Kids', email: 'nokids@school.edu.et', role: 'TEACHER', must_change_password: false },
      session: { session_id: 2 },
    }));
    prisma.parent.findUnique = async () => null;

    try {
      const token = jwt.sign({ userId: 88, role: 'TEACHER' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` }, params: {} };
      const res = mockRes();
      let nextCalled = false;

      await new Promise((resolve) => {
        parentAuth(req, res, () => {
          nextCalled = true;
          resolve();
        });
        setTimeout(resolve, 100);
      });

      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 403);
    } finally {
      prisma.parent.findUnique = origFindUnique;
      restore();
    }
  });

  it('rejects a linked staff member requesting a child outside their active Parent links', async () => {
    const origFindUnique = prisma.parent.findUnique;
    const { parentAuth, restore } = loadParentAuthWithMockedSession(async () => ({
      user: { user_id: 99, full_name: 'Parent Teacher', email: 'parentteacher@school.edu.et', role: 'TEACHER', must_change_password: false },
      session: { session_id: 3 },
    }));
    prisma.parent.findUnique = async () => ({
      parent_id: 902,
      student_parents: [
        { student_id: 10, student: { user_id: 201, admission_application: { status: 'ACTIVE' } } },
      ],
    });

    try {
      const token = jwt.sign({ userId: 99, role: 'TEACHER' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` }, params: { childId: '11' } };
      const res = mockRes();
      let nextCalled = false;

      await new Promise((resolve) => {
        parentAuth(req, res, () => {
          nextCalled = true;
          resolve();
        });
        setTimeout(resolve, 100);
      });

      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 403);
      assert.deepEqual(req.user.approved_student_ids, [10]);
    } finally {
      prisma.parent.findUnique = origFindUnique;
      restore();
    }
  });
});
