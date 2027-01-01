const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { JWT_SECRET } = require('../config/jwt');
const { withDbRetry } = require('./dbRetry');

const SESSION_ACTIVITY_INTERVAL_MS = 5 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function expiredSessionError() {
  const error = new Error('Session expired. Please log in again.');
  error.name = 'SessionExpiredError';
  error.code = 'SESSION_EXPIRED';
  return error;
}

async function createLoginSession(user, token, req) {
  const decoded = jwt.decode(token);
  if (!decoded?.exp) {
    throw new Error('The generated access token does not have an expiry');
  }

  const expiresAt = new Date(decoded.exp * 1000);

  return prisma.$transaction(async (tx) => {
    await tx.userSession.deleteMany({
      where: {
        user_id: user.user_id,
        expires_at: { lt: new Date() }
      }
    });

    await tx.user.update({
      where: { user_id: user.user_id },
      data: {
        last_login: new Date(),
        login_failed_attempts: 0,
        login_blocked_until: null
      },
      select: { user_id: true }
    });

    return tx.userSession.create({
      data: {
        user_id: user.user_id,
        token: hashToken(token),
        expires_at: expiresAt,
        ip_address: req.ip || null,
        user_agent: req.get('user-agent')?.substring(0, 1000) || null
      }
    });
  });
}

async function verifyAccessToken(token) {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  const user = await withDbRetry(() => prisma.user.findUnique({
    where: { user_id: decoded.userId }
  }));

  if (!user || !user.is_active) {
    const error = new Error('Invalid token or user not active');
    error.name = 'InvalidTokenError';
    throw error;
  }

  const session = await withDbRetry(() => prisma.userSession.findUnique({
    where: { token: hashToken(token) },
    select: {
      session_id: true,
      user_id: true,
      expires_at: true,
      last_activity: true
    }
  }));

  const isExpired = session?.expires_at && session.expires_at.getTime() <= Date.now();
  if (!session || session.user_id !== user.user_id || isExpired) {
    if (session && isExpired) {
      await prisma.userSession.deleteMany({
        where: { session_id: session.session_id }
      }).catch(() => null);
    }
    throw expiredSessionError();
  }

  if (Date.now() - session.last_activity.getTime() > SESSION_ACTIVITY_INTERVAL_MS) {
    await prisma.userSession.updateMany({
      where: {
        session_id: session.session_id,
        last_activity: { lt: new Date(Date.now() - SESSION_ACTIVITY_INTERVAL_MS) }
      },
      data: { last_activity: new Date() }
    }).catch(() => null);
  }

  return { decoded, user, session };
}

async function revokeSession(sessionId) {
  return prisma.userSession.deleteMany({
    where: { session_id: sessionId }
  });
}

async function revokeAllSessions(userId) {
  return prisma.userSession.deleteMany({
    where: { user_id: userId }
  });
}

module.exports = {
  createLoginSession,
  verifyAccessToken,
  revokeSession,
  revokeAllSessions
};
