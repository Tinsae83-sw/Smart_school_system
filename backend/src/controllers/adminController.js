const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');

async function getDashboard(req, res) {
  try {
    const [
      student_count,
      teacher_count,
      parent_count,
      admin_count,
      disabled_count,
      active_users,
      pending_students,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.user.count({ where: { role: 'TEACHER' } }),
      prisma.user.count({ where: { role: 'PARENT' } }),
      prisma.user.count({ where: { role: 'ADMIN' } }),
      prisma.user.count({ where: { is_active: false } }),
      prisma.user.count({
        where: {
          is_active: true,
          role: { in: ['STUDENT', 'TEACHER', 'PARENT'] },
        },
      }),
      prisma.user.count({ where: { role: 'STUDENT', is_active: false } }),
    ]);

    res.json({
      student_count,
      teacher_count,
      parent_count,
      admin_count,
      disabled_count,
      active_users,
      pending_students,
    });
  } catch (error) {
    logError('Admin dashboard error', error);
    res.status(500).json({ error: 'Unable to fetch dashboard metrics.' });
  }
}

async function getAnalytics(req, res) {
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [accountsByRole, accountsByStatus, loginLogs, activeSessions, lockedAccounts] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { user_id: true } }),
      prisma.user.groupBy({ by: ['is_active'], _count: { user_id: true } }),
      prisma.auditLog.findMany({
        where: { action: { in: ['LOGIN_SUCCESS', 'LOGIN_FAILED'] }, timestamp: { gte: since } },
        select: { action: true, timestamp: true },
      }),
      prisma.userSession.count({ where: { OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }] } }),
      prisma.user.count({ where: { login_blocked_until: { gt: new Date() } } }),
    ]);
    const loginsByDay = {};
    for (const log of loginLogs) {
      const day = log.timestamp.toISOString().slice(0, 10);
      loginsByDay[day] ||= { date: day, success: 0, failed: 0 };
      if (log.action === 'LOGIN_SUCCESS') loginsByDay[day].success += 1;
      if (log.action === 'LOGIN_FAILED') loginsByDay[day].failed += 1;
    }
    res.json({
      accountsByRole: accountsByRole.map((row) => ({ role: row.role, count: row._count.user_id })),
      accountsByStatus: accountsByStatus.map((row) => ({ status: row.is_active ? 'ACTIVE' : 'INACTIVE', count: row._count.user_id })),
      loginActivity: Object.values(loginsByDay).sort((a, b) => a.date.localeCompare(b.date)),
      activeSessions,
      lockedAccounts,
    });
  } catch (error) {
    logError('Admin analytics error', error);
    res.status(500).json({ error: 'Unable to fetch analytics.' });
  }
}

module.exports = { getDashboard, getAnalytics };
