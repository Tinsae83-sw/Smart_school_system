const test = require('node:test');
const assert = require('node:assert/strict');
const { rolesForAudience } = require('../src/utils/schoolCommunications');

test('Phase 7 exact role audiences map to their real roles', () => {
  assert.deepEqual(rolesForAudience('TEACHER'), ['TEACHER']);
  assert.deepEqual(rolesForAudience('STUDENT'), ['STUDENT']);
  assert.deepEqual(rolesForAudience('PARENT'), ['PARENT']);
  assert.deepEqual(rolesForAudience('PRINCIPAL'), ['PRINCIPAL']);
});

test('Phase 7 group audiences retain existing role mappings', () => {
  assert.deepEqual(rolesForAudience('TEACHERS'), ['TEACHER']);
  assert.deepEqual(rolesForAudience('PARENTS'), ['PARENT']);
  assert.equal(rolesForAudience('ALL'), null);
});
