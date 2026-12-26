const test = require('node:test');
const assert = require('node:assert/strict');

const { isAdminUser, canStaffEndpointMutate, PROTECTED_ROLE } = require('../src/utils/roleProtection');
const { PRINCIPAL_STAFF_ROLES, NON_ACADEMIC_ROLES } = require('../src/controllers/principal/shared');

// The Principal must never deactivate, delete or edit an ADMIN account.

test('ADMIN role is the protected role', () => {
  assert.equal(PROTECTED_ROLE, 'ADMIN');
});

test('isAdminUser detects administrator accounts only', () => {
  assert.equal(isAdminUser({ role: 'ADMIN' }), true);
  assert.equal(isAdminUser({ role: 'PRINCIPAL' }), false);
  assert.equal(isAdminUser({ role: 'TEACHER' }), false);
  assert.equal(isAdminUser(null), false);
  assert.equal(isAdminUser({}), false);
});

test('canStaffEndpointMutate always rejects ADMIN regardless of whitelist', () => {
  const allRoles = ['ADMIN', 'PRINCIPAL', 'TEACHER', 'REGISTRAR'];
  assert.equal(canStaffEndpointMutate({ role: 'ADMIN' }, allRoles), false);
  assert.equal(canStaffEndpointMutate({ role: 'ADMIN' }, ['ADMIN']), false);
  assert.equal(canStaffEndpointMutate({ role: 'TEACHER' }, allRoles), true);
  assert.equal(canStaffEndpointMutate({ role: 'REGISTRAR' }, allRoles), true);
  assert.equal(canStaffEndpointMutate({ role: 'STUDENT' }, allRoles), false);
});

test('principal staff role lists never include ADMIN', () => {
  assert.ok(!PRINCIPAL_STAFF_ROLES.includes('ADMIN'));
  assert.ok(!NON_ACADEMIC_ROLES.includes('ADMIN'));
});
