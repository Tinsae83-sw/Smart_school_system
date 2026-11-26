const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for VP Academic
 * Verifies JWT and that the user is a VP Academic
 */
const authenticateVPAcademic = createRoleAuth('VP_ACADEMIC');

module.exports = {
  authenticateVPAcademic
};
