const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');

function loadAuthControllerWithMockedSession(mockVerifyAccessToken) {
  const authSessionPath = require.resolve('../src/utils/authSession');
  const authControllerPath = require.resolve('../src/controllers/authController');
  const originalAuthSession = require(authSessionPath);
  const originalAuthController = require.cache[authControllerPath];

  require.cache[authSessionPath] = {
    id: authSessionPath,
    filename: authSessionPath,
    loaded: true,
    exports: { ...originalAuthSession, verifyAccessToken: mockVerifyAccessToken },
  };
  delete require.cache[authControllerPath];

  return {
    controller: require(authControllerPath),
    restore() {
      require.cache[authSessionPath] = {
        id: authSessionPath,
        filename: authSessionPath,
        loaded: true,
        exports: originalAuthSession,
      };
      if (originalAuthController) {
        require.cache[authControllerPath] = originalAuthController;
      } else {
        delete require.cache[authControllerPath];
      }
    },
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

describe('dual-role parent status in token verification', () => {
  it('returns the linked profile status for the verified staff user', async () => {
    const originalFindUnique = prisma.parent.findUnique;
    const { controller, restore } = loadAuthControllerWithMockedSession(async () => ({
      user: {
        user_id: 77,
        email: 'teacher@school.edu.et',
        full_name: 'Teacher',
        role: 'TEACHER',
        must_change_password: false,
      },
    }));
    prisma.parent.findUnique = async ({ where, select }) => {
      assert.deepEqual(where, { user_id: 77 });
      assert.deepEqual(select, { parent_id: true });
      return { parent_id: 901 };
    };

    try {
      const res = mockRes();
      await controller.verifyToken({ headers: { authorization: 'Bearer test-token' } }, res);

      assert.equal(res.body.valid, true);
      assert.equal(res.body.user.has_parent_profile, true);
      assert.equal(res.body.user.is_dual_role_parent, true);
    } finally {
      prisma.parent.findUnique = originalFindUnique;
      restore();
    }
  });

  it('returns false for a staff user without a linked Parent profile', async () => {
    const originalFindUnique = prisma.parent.findUnique;
    const { controller, restore } = loadAuthControllerWithMockedSession(async () => ({
      user: {
        user_id: 88,
        email: 'teacher@school.edu.et',
        full_name: 'Teacher',
        role: 'TEACHER',
        must_change_password: false,
      },
    }));
    prisma.parent.findUnique = async () => null;

    try {
      const res = mockRes();
      await controller.verifyToken({ headers: { authorization: 'Bearer test-token' } }, res);

      assert.equal(res.body.user.has_parent_profile, false);
      assert.equal(res.body.user.is_dual_role_parent, false);
    } finally {
      prisma.parent.findUnique = originalFindUnique;
      restore();
    }
  });
});
