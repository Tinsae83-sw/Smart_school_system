const { createRoleAuth } = require('./authMiddleware');

/**
 * Authentication Middleware for SIC (School Improvement Committee) Member
 * Verifies JWT and that the user is a SIC Member
 */
const authenticateSIC = createRoleAuth('SIC_MEMBER');

module.exports = {
  authenticateSIC
};
