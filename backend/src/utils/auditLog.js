const prisma = require('../config/prisma');
const { sanitize } = require('./safeLog');

async function writeAuditLog({
  client = prisma,
  req,
  action,
  targetType = null,
  targetId = null,
  details,
}) {
  const actorId = req?.user?.user_id;
  if (!Number.isInteger(actorId) || actorId <= 0) {
    throw new TypeError('An authenticated actor is required to write an audit log.');
  }
  if (typeof action !== 'string' || !action.trim()) {
    throw new TypeError('An audit action is required.');
  }

  const data = {
    user_id: actorId,
    action: action.trim(),
    target_type: targetType === null ? null : String(targetType),
    target_id: targetId === null ? null : String(targetId),
    ip_address: req.ip || null,
    user_agent: req.get('user-agent') || null,
  };
  if (details !== undefined) data.details = sanitize(details);

  return client.auditLog.create({ data });
}

module.exports = { writeAuditLog };
