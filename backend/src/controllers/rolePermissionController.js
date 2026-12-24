const prisma = require('../config/prisma');
const {
  ALL_USER_ROLES,
  CORE_ADMIN_PERMISSIONS,
  PERMISSION_CATALOG,
  isForbiddenAdminPermission,
  isKnownPermission,
} = require('../utils/permissions');
const { writeAuditLog } = require('../utils/auditLog');

async function listRolePermissions(req, res) {
  try {
    const rows = await prisma.rolePermission.findMany({
      orderBy: [{ role: 'asc' }, { permission: 'asc' }],
    });
    res.json({
      catalog: PERMISSION_CATALOG,
      roles: ALL_USER_ROLES,
      grants: rows,
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to list role permissions.' });
  }
}

async function updateRolePermissions(req, res) {
  const role = String(req.params.role || '').toUpperCase();
  const permissions = req.body?.permissions;
  if (!ALL_USER_ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  if (!Array.isArray(permissions) || permissions.some((permission) => typeof permission !== 'string')) {
    return res.status(400).json({ error: 'permissions must be an array.' });
  }

  const uniquePermissions = [...new Set(permissions)];
  if (uniquePermissions.some((permission) => !isKnownPermission(permission))) {
    return res.status(400).json({ error: 'Unknown permission.' });
  }
  if (role === 'ADMIN' && uniquePermissions.some(isForbiddenAdminPermission)) {
    return res.status(403).json({ error: 'ADMIN cannot receive academic, admission, or financial permissions.' });
  }
  if (role === 'ADMIN') {
    const missingCore = CORE_ADMIN_PERMISSIONS.filter((permission) => !uniquePermissions.includes(permission));
    if (missingCore.length) {
      return res.status(409).json({ error: `Cannot remove core ADMIN permissions: ${missingCore.join(', ')}` });
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { role } });
      if (uniquePermissions.length) {
        await tx.rolePermission.createMany({
          data: uniquePermissions.map((permission) => ({ role, permission })),
        });
      }
      await writeAuditLog({
        client: tx,
        req,
        action: 'ROLE_PERMISSIONS_UPDATED',
        targetType: 'Role',
        targetId: role,
        details: { role, permissions: uniquePermissions },
      });
    });
    res.json({ role, permissions: uniquePermissions });
  } catch (error) {
    res.status(500).json({ error: 'Unable to update role permissions.' });
  }
}

module.exports = { listRolePermissions, updateRolePermissions };
