const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Audit Logs
exports.getAuditLogs = async (req, res) => {
  try {
    const { user, action, date_from, date_to } = req.query;

    const where = {};
    if (user) where.user_id = parseInt(user);
    if (action) where.action = { contains: action };
    if (date_from || date_to) {
      where.timestamp = {};
      if (date_from) where.timestamp.gte = new Date(date_from);
      if (date_to) where.timestamp.lte = new Date(date_to);
    }

    const logs = await prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    const formatted = logs.map(log => ({
      log_id: log.log_id,
      user_name: log.user?.full_name || 'System',
      action: log.action,
      timestamp: log.timestamp,
      ip_address: log.ip_address,
      details: log.details,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get audit logs error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};
