/**
 * Role protection helpers.
 *
 * Administrator (System Administrator) accounts may only be modified through
 * the ADMIN-only /api/admin/users endpoints. Every staff-management path
 * (principal, VP Academic, VP Administration, admissions) must reject them.
 */

const PROTECTED_ROLE = 'ADMIN';

function isAdminUser(user) {
  return Boolean(user) && user.role === PROTECTED_ROLE;
}

/**
 * Returns true when the target user may be mutated by a non-admin staff
 * endpoint. `allowedRoles` is the endpoint's own role whitelist.
 */
function canStaffEndpointMutate(user, allowedRoles) {
  if (!user || isAdminUser(user)) return false;
  return allowedRoles.includes(user.role);
}

module.exports = { PROTECTED_ROLE, isAdminUser, canStaffEndpointMutate };
