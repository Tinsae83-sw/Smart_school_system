const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * VP Administration Authentication Middleware
 * Verifies JWT, checks VP_ADMINISTRATION role, and attaches VP Administration profile
 */
const authenticateVPAdmin = createRoleAuth('VP_ADMINISTRATION', async (req, res) => {
  const vpAdmin = await prisma.vPAdministration.findUnique({
    where: { user_id: req.user.user_id }
  });

  if (!vpAdmin) {
    res.status(403).json({ error: 'VP Administration profile not found' });
    return false;
  }

  req.user.vp_admin_id = vpAdmin.vp_admin_id;
  req.user.employee_id = vpAdmin.employee_id;
  return true;
});

module.exports = { authenticateVPAdmin };
