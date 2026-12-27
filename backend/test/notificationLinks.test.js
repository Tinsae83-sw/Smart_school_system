const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveNotificationLink, isSafeRelativeLink } = require('../src/utils/notificationLinks');

test('isSafeRelativeLink allows only same-origin relative paths', () => {
  assert.equal(isSafeRelativeLink('/teacher/grades?highlight=42'), true);
  assert.equal(isSafeRelativeLink('/leave?highlight=9'), true);
  assert.equal(isSafeRelativeLink('https://evil.example/steal'), false);
  assert.equal(isSafeRelativeLink('//evil.example/steal'), false);
  assert.equal(isSafeRelativeLink('javascript:alert(1)'), false);
  assert.equal(isSafeRelativeLink('/\\evil.example'), false);
});

test('resolveNotificationLink returns role-aware URLs with record IDs', () => {
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'LEAVE_REQUEST', leave_id: 12 }, role: 'TEACHER' }),
    '/leave?highlight=12',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'LEAVE_REQUEST', leave_id: 12 }, role: 'PRINCIPAL' }),
    '/principal/staff?tab=leave&highlight=12',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'PURCHASE_REQUEST', request_id: 7 }, role: 'FINANCIAL_OFFICER' }),
    '/finance/requests?highlight=7',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'PURCHASE_REQUEST', request_id: 7 }, role: 'PRINCIPAL' }),
    '/principal/finance?tab=requests&highlight=7',
  );
  assert.equal(
    resolveNotificationLink({ type: 'ASSIGNMENT', metadata: { assignment_id: 99 }, role: 'STUDENT' }),
    '/student/assignments?highlight=99',
  );
  assert.equal(
    resolveNotificationLink({ type: 'ASSIGNMENT', metadata: { assignment_id: 99 }, role: 'PARENT' }),
    '/parent/assignments?highlight=99',
  );
  assert.equal(
    resolveNotificationLink({ type: 'GRADE', metadata: { approval_id: 5 }, role: 'DEPARTMENT_HEAD' }),
    '/department-head/grade-approvals?highlight=5',
  );
  assert.equal(
    resolveNotificationLink({ type: 'MESSAGE', metadata: { message_id: 44 }, role: 'TEACHER' }),
    '/teacher/messages?messageId=44',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'GUARDIANSHIP', request_id: 3 }, role: 'ADMIN' }),
    '/admin/guardianship?highlight=3',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: { kind: 'ADMISSION', application_id: 19 }, role: 'REGISTRAR' }),
    '/registeral?tab=admissions&highlight=19',
  );
});

test('resolveNotificationLink handles legacy null links and ignores unsafe existing links', () => {
  assert.equal(
    resolveNotificationLink({ type: 'EXAM', metadata: { exam_id: 8 }, role: 'STUDENT', existingLinkUrl: null }),
    '/student/exams?highlight=8',
  );
  assert.equal(
    resolveNotificationLink({ type: 'EXAM', metadata: { exam_id: 8 }, role: 'STUDENT', existingLinkUrl: 'https://evil.example' }),
    '/student/exams?highlight=8',
  );
  assert.equal(
    resolveNotificationLink({ type: 'SYSTEM', metadata: {}, role: 'STUDENT', existingLinkUrl: null }),
    null,
  );
});
