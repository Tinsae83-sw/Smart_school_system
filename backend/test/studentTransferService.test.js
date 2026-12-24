const test = require('node:test');
const assert = require('node:assert/strict');
const { clearanceForStudent, transferOutOfSchool } = require('../src/services/studentTransferService');

test('Batch 3 transfer returns unpaid and disciplinary blockers', async () => {
  const tx = {
    student: { findUnique: async () => ({
      student_id: 9,
      student_number: 'STU-2026-0009',
      user: { user_id: 91, full_name: 'Transfer Student' },
      current_class: { class_id: 12, class_name: 'Grade 9A', class_subjects: [] },
    }) },
    payment: { findMany: async () => [{ payment_id: 1, amount: 100, status: 'PENDING' }] },
    disciplinaryAction: { findMany: async () => [{ action_id: 2, action_type: 'SUSPENSION', reason: 'Hold', status: 'ACTIVE' }] },
  };
  const result = await clearanceForStudent(tx, 9);
  assert.equal(result.blockers.some((blocker) => blocker.code === 'UNPAID_FEES'), true);
  assert.equal(result.blockers.some((blocker) => blocker.code === 'DISCIPLINARY_HOLD'), true);
});

test('Batch 3 duplicate transfer is blocked', async () => {
  const tx = {
    studentTransfer: { findFirst: async () => ({ transfer_id: 1, status: 'COMPLETED' }) },
  };
  await assert.rejects(
    transferOutOfSchool(tx, {
      studentId: 9,
      toSchool: 'Other School',
      reason: 'Family relocation',
      transferDate: '2026-12-24',
      overrideRequested: false,
      overrideReason: '',
      actor: { user_id: 1, role: 'REGISTRAR' },
    }),
    /already been transferred/i,
  );
});
