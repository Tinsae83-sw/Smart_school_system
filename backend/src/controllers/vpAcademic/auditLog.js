const { prisma, logError } = require('./shared');


// ==================== AUDIT LOG ====================

/**
 * View Academic Audit Log
 * GET /api/vp-academic/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const { start_date, end_date, action } = req.query;

    const where = {};
    if (start_date && end_date) {
      where.timestamp = {
        gte: new Date(start_date),
        lte: new Date(end_date)
      };
    }
    if (action) {
      where.action = { contains: action };
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      include: {
        user: true
      },
      orderBy: { timestamp: 'desc' },
      take: 100
    });

    return res.json(auditLogs);
  } catch (error) {
    logError('Get audit log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAuditLog,
};
