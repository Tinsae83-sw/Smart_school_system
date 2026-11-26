const prisma = require('../config/prisma');
const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for Parent
 * Verifies JWT, checks PARENT role, and attaches parent_id
 */
const parentAuth = createRoleAuth('PARENT', async (req, res) => {
  const parent = await prisma.parent.findUnique({
    where: { user_id: req.user.user_id },
    select: { parent_id: true }
  });

  if (!parent) {
    res.status(403).json({ error: 'Parent profile not found' });
    return false;
  }

  req.user.parent_id = parent.parent_id;
  return true;
});

module.exports = parentAuth;
