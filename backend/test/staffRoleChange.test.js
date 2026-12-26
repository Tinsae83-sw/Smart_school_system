const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ALLOWED_TRANSITIONS,
  isAllowedTransition,
} = require('../src/services/staffRoleChangeService');

test('only the approved role transitions are allowed', () => {
  assert.equal(isAllowedTransition('TEACHER', 'DEPARTMENT_HEAD'), true);
  assert.equal(isAllowedTransition('DEPARTMENT_HEAD', 'TEACHER'), true);
  assert.equal(isAllowedTransition('VP_ACADEMIC', 'VP_ADMINISTRATION'), true);
  assert.equal(isAllowedTransition('REGISTRAR', 'FINANCIAL_OFFICER'), true);
  assert.equal(isAllowedTransition('NON_ACADEMIC_STAFF', 'REGISTRAR'), true);

  assert.equal(isAllowedTransition('PRINCIPAL', 'ADMIN'), false);
  assert.equal(isAllowedTransition('STUDENT', 'TEACHER'), false);
  assert.equal(isAllowedTransition('PARENT', 'REGISTRAR'), false);
  assert.equal(isAllowedTransition('TEACHER', 'REGISTRAR'), false);
  assert.equal(isAllowedTransition('ADMIN', 'VP_ACADEMIC'), false);
});

test('allowed transition matrix has no protected-role escape', () => {
  for (const [fromRole, targets] of Object.entries(ALLOWED_TRANSITIONS)) {
    assert.doesNotMatch(fromRole, /^(PRINCIPAL|ADMIN|STUDENT|PARENT)$/);
    for (const target of targets) {
      assert.doesNotMatch(target, /^(PRINCIPAL|ADMIN|STUDENT|PARENT)$/);
    }
  }
});
