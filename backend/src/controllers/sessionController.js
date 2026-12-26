const prisma = require('../config/prisma');
const { writeAuditLog } = require('../utils/auditLog');

const sessionSelect = {
  session_id: true,
  user_id: true,
  login_time: true,
  last_activity: true,
  ip_address: true,
  user_agent: true,
  expires_at: true,
  user: {
    select: { full_name: true, email: true, role: true },
  },
};

async function listSessions(req, res) {
  const requestedUserId = Number(req.query.user_id);
  const includeAll = req.permissionScope === 'all';
  const userId = includeAll && Number.isInteger(requestedUserId) && requestedUserId > 0
    ? requestedUserId
    : req.user.user_id;
  const currentSessionId = req.authSession?.session_id ?? null;

  try {
    const sessions = await prisma.userSession.findMany({
      where: includeAll && userId ? { user_id: userId } : { user_id: req.user.user_id },
      select: sessionSelect,
      orderBy: [{ last_activity: 'desc' }, { login_time: 'desc' }],
    });
    res.set('Cache-Control', 'no-store').json(
      sessions.map((session) => ({
        ...session,
        is_current: currentSessionId !== null && session.session_id === currentSessionId,
      }))
    );
  } catch (error) {
    res.status(500).json({ error: 'Unable to list sessions.' });
  }
}

async function revokeOne(req, res) {
  const sessionId = Number(req.params.id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    return res.status(400).json({ error: 'Invalid session ID.' });
  }

  if (req.excludeCurrentSession && req.authSession?.session_id === sessionId) {
    return res.status(400).json({ error: 'Cannot revoke the current session. Use Sign out instead.' });
  }

  try {
    const session = await prisma.userSession.findUnique({
      where: { session_id: sessionId },
      select: { session_id: true, user_id: true },
    });
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (req.permissionScope !== 'all' && session.user_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.userSession.deleteMany({ where: { session_id: sessionId } });
      await writeAuditLog({
        client: tx,
        req,
        action: 'SESSION_REVOKED',
        targetType: 'UserSession',
        targetId: String(sessionId),
        details: { session_id: sessionId, user_id: session.user_id },
      });
    });
    req.app.get('io')?.to(`session_${sessionId}`).disconnectSockets(true);
    res.json({ revoked: true, session_id: sessionId });
  } catch (error) {
    res.status(500).json({ error: 'Unable to revoke session.' });
  }
}

async function revokeUser(req, res) {
  const userId = req.permissionScope === 'all'
    ? Number(req.params.userId)
    : req.user.user_id;
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }

  const excludedSessionId = req.excludeCurrentSession && Number.isInteger(req.authSession?.session_id)
    ? req.authSession.session_id
    : null;
  const whereClause = excludedSessionId !== null
    ? { user_id: userId, session_id: { not: excludedSessionId } }
    : { user_id: userId };

  try {
    const activeSessions = await prisma.userSession.findMany({
      where: whereClause,
      select: { session_id: true },
    });
    await prisma.$transaction(async (tx) => {
      await tx.userSession.deleteMany({ where: whereClause });
      await writeAuditLog({
        client: tx,
        req,
        action: excludedSessionId !== null ? 'OTHER_USER_SESSIONS_REVOKED' : 'USER_SESSIONS_REVOKED',
        targetType: 'User',
        targetId: String(userId),
        details: {
          user_id: userId,
          session_count: activeSessions.length,
          ...(excludedSessionId !== null && { kept_session_id: excludedSessionId }),
        },
      });
    });
    const io = req.app.get('io');
    for (const session of activeSessions) {
      io?.to(`session_${session.session_id}`).disconnectSockets(true);
    }
    res.json({
      revoked: true,
      user_id: userId,
      session_count: activeSessions.length,
      excluded_current: excludedSessionId !== null,
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to revoke user sessions.' });
  }
}

async function listOwnSessions(req, res) {
  req.permissionScope = 'self';
  return listSessions(req, res);
}

async function revokeOwn(req, res) {
  req.permissionScope = 'self';
  req.excludeCurrentSession = true;
  if (req.params.userId) req.params.userId = String(req.user.user_id);
  if (req.params.id) return revokeOne(req, res);
  return revokeUser(req, res);
}

module.exports = { listSessions, revokeOne, revokeUser, listOwnSessions, revokeOwn };
