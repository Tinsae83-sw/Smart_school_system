const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for Principal
 * Verifies JWT and that the user is a Principal
 */
const authenticatePrincipal = createRoleAuth('PRINCIPAL');

module.exports = {
  authenticatePrincipal
};
