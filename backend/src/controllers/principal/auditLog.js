const { prisma, logError, parsePositiveInt, parseValidDate, formatAuditDetails } = require('./shared');


// ==================== AUDIT LOG ====================

/**
 * Get Full Audit Log
 * GET /api/principal/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const { user_id, action, start_date, end_date } = req.query;

    const where = {};
    const parsedUserId = parsePositiveInt(user_id);
    if (parsedUserId) where.user_id = parsedUserId;
    if (action && String(action).trim()) {
      where.action = { contains: String(action).trim(), mode: 'insensitive' };
    }
    if (start_date || end_date) {
      where.timestamp = {};
      const parsedStart = parseValidDate(start_date);
      const parsedEnd = parseValidDate(end_date);
      if (parsedStart) where.timestamp.gte = parsedStart;
      if (parsedEnd) where.timestamp.lte = parsedEnd;
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      include: {
        user: { select: { user_id: true, full_name: true, email: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: 150
    });

    return res.json(auditLogs.map(log => ({
      log_id: log.log_id,
      user_id: log.user_id,
      action: log.action,
      performed_by: log.user?.full_name || 'System',
      user_role: log.user?.role || 'SYSTEM',
      ip_address: log.ip_address || null,
      timestamp: log.timestamp,
      details: formatAuditDetails(log.details),
      raw_details: log.details
    })));
  } catch (error) {
    logError('Get audit log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAuditLog,
};
