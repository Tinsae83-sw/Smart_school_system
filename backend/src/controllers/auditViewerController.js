const prisma = require('../config/prisma');

function positiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

async function listAuditLogs(req, res) {
  const page = positiveInt(req.query.page, 1);
  const limit = Math.min(100, positiveInt(req.query.limit, 25));
  const actor = String(req.query.actor || '').trim();
  const action = String(req.query.action || '').trim();
  const target = String(req.query.target || '').trim();
  const dateFrom = String(req.query.dateFrom || '').trim();
  const dateTo = String(req.query.dateTo || '').trim();

  const where = {};
  if (actor) {
    const actorId = Number(actor);
    where.user = Number.isInteger(actorId) && actorId > 0
      ? { OR: [{ user_id: actorId }, { full_name: { contains: actor, mode: 'insensitive' } }] }
      : { full_name: { contains: actor, mode: 'insensitive' } };
  }
  if (action) where.action = { contains: action, mode: 'insensitive' };
  if (target) {
    where.OR = [
      { target_type: { contains: target, mode: 'insensitive' } },
      { target_id: { contains: target, mode: 'insensitive' } },
    ];
  }
  if (dateFrom || dateTo) {
    where.timestamp = {};
    if (dateFrom) {
      const parsed = new Date(dateFrom);
      if (Number.isNaN(parsed.getTime())) return res.status(400).json({ error: 'Invalid dateFrom.' });
      where.timestamp.gte = parsed;
    }
    if (dateTo) {
      const parsed = new Date(`${dateTo}T23:59:59.999Z`);
      if (Number.isNaN(parsed.getTime())) return res.status(400).json({ error: 'Invalid dateTo.' });
      where.timestamp.lte = parsed;
    }
  }

  try {
    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { user_id: true, full_name: true, email: true, role: true } } },
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    res.set('Cache-Control', 'no-store').json({
      logs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to fetch audit logs.' });
  }
}

module.exports = { listAuditLogs };
