const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cancelPendingRepeatIfNowPassing,
  evaluatePromotionEligibility,
  isBlockingDisciplinaryHold,
  isEligibleForRepeat,
  isSequentialPromotion,
  isSupportedReturningRequest,
  needsPrincipalRepeatApprovalReason,
  preservesCurrentStream,
  resolveTargetStream,
  sanitizePromotionSnapshot,
} = require('../src/services/studentPromotionService');

const policy = {
  minimum_overall_average: 50,
  minimum_subject_mark: 50,
  semester_weights: { semester_1: 50, semester_2: 50 },
};

function finalGrade(id, subjectId, semester, result, status = 'APPROVED', version = 1) {
  return {
    subject_final_grade_id: id,
    class_subject_id: subjectId,
    semester,
    result,
    status,
    version,
    component_snapshot: { components: {} },
  };
}

test('promotion uses only the latest approved final grades and equal subject weighting', () => {
  const evaluated = evaluatePromotionEligibility({
    subjects: [
      { class_subject_id: 1, subject_id: 1, subject_name: 'Math' },
      { class_subject_id: 2, subject_id: 2, subject_name: 'English' },
    ],
    finalGrades: [
      finalGrade(1, 1, 1, 60),
      finalGrade(2, 1, 2, 60),
      finalGrade(3, 2, 1, 40),
      finalGrade(4, 2, 2, 70),
    ],
    policy,
  });

  assert.equal(evaluated.complete, true);
  assert.equal(evaluated.overall_average, 57.5);
  assert.equal(evaluated.subject_results[0].annual_mark, 60);
  assert.equal(evaluated.subject_results[1].annual_mark, 55);
  assert.equal(evaluated.passed, true);
});

test('latest rejected grade correction is incomplete and does not fall back to an older approval', () => {
  const evaluated = evaluatePromotionEligibility({
    subjects: [{ class_subject_id: 1, subject_id: 1, subject_name: 'Math' }],
    finalGrades: [
      finalGrade(1, 1, 1, 80),
      finalGrade(2, 1, 1, 70, 'REJECTED', 2),
      finalGrade(3, 1, 2, 80),
    ],
    policy,
  });

  assert.equal(evaluated.complete, false);
  assert.deepEqual(evaluated.missing_grades, [
    { subject: 'Math', semester: 1, status: 'REJECTED' },
  ]);
});

test('a disciplinary hold blocks promotion while attendance and pending payments are informational', () => {
  const passingGrades = [finalGrade(1, 1, 1, 80), finalGrade(2, 1, 2, 80)];
  const base = {
    subjects: [{ class_subject_id: 1, subject_id: 1, subject_name: 'Math' }],
    finalGrades: passingGrades,
    policy,
    attendance: { total_records: 20, present_records: 0, attendance_rate: 0, is_eligibility_blocker: false },
    pendingPayments: [{ payment_id: 7, amount: 100, currency: 'ETB', status: 'PENDING' }],
  };
  const noHold = evaluatePromotionEligibility(base);
  assert.equal(noHold.eligible_for_promotion, true);
  assert.equal(noHold.attendance.is_eligibility_blocker, false);
  assert.equal(noHold.attendance.attendance_rate, 0);
  assert.equal(noHold.pending_payment_warnings.length, 1);

  const withHold = evaluatePromotionEligibility({
    ...base,
    disciplinaryHolds: [{ action_id: 9, action_type: 'SUSPENSION', status: 'ACTIVE' }],
  });
  assert.equal(withHold.passed, true);
  assert.equal(withHold.eligible_for_promotion, false);
  assert.deepEqual(withHold.disciplinary_holds, [{ reason: 'DISCIPLINARY_HOLD' }]);
  assert.equal(withHold.pending_payment_warnings[0].status, 'PENDING');
  assert.equal(withHold.attendance.is_eligibility_blocker, false);
});

test('an unresolved discipline hold does not block an otherwise eligible repeat', () => {
  const evaluated = evaluatePromotionEligibility({
    subjects: [{ class_subject_id: 1, subject_id: 1, subject_name: 'Math' }],
    finalGrades: [finalGrade(1, 1, 1, 40), finalGrade(2, 1, 2, 40)],
    policy,
    disciplinaryHolds: [{ status: 'ACTIVE', action_id: 99, action_type: 'SUSPENSION' }],
  });
  assert.equal(evaluated.eligible_for_promotion, false);
  assert.equal(isEligibleForRepeat(evaluated), true);
});

test('promotion snapshots hide disciplinary action identifiers and details', () => {
  const sanitized = sanitizePromotionSnapshot({
    disciplinary_holds: [{ action_id: 99, action_type: 'SUSPENSION', status: 'ACTIVE' }],
  });
  assert.deepEqual(sanitized.disciplinary_holds, [{ reason: 'DISCIPLINARY_HOLD' }]);
});

test('only current pending, approved, and active disciplinary records block promotion', () => {
  const now = new Date('2026-01-10T12:00:00Z');
  const current = { start_date: new Date('2026-01-01'), end_date: new Date('2026-01-20') };
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'PENDING' }, now), true);
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'ACTIVE' }, now), true);
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'APPROVED' }, now), true);
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'RESOLVED' }, now), false);
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'COMPLETED' }, now), false);
  assert.equal(isBlockingDisciplinaryHold({ ...current, status: 'CANCELLED' }, now), false);
  assert.equal(isBlockingDisciplinaryHold({
    status: 'ACTIVE',
    start_date: new Date('2025-12-01'),
    end_date: new Date('2026-01-09'),
  }, now), false);
  assert.equal(isBlockingDisciplinaryHold({
    status: 'PENDING',
    start_date: new Date('2026-01-11'),
    end_date: null,
  }, now), false);
});

test('a failed subject prevents promotion even when the overall average passes', () => {
  const evaluated = evaluatePromotionEligibility({
    subjects: [
      { class_subject_id: 1, subject_id: 1, subject_name: 'Math' },
      { class_subject_id: 2, subject_id: 2, subject_name: 'English' },
    ],
    finalGrades: [
      finalGrade(1, 1, 1, 40),
      finalGrade(2, 1, 2, 40),
      finalGrade(3, 2, 1, 100),
      finalGrade(4, 2, 2, 100),
    ],
    policy,
  });
  assert.equal(evaluated.overall_average, 70);
  assert.equal(evaluated.passed, false);
  assert.deepEqual(evaluated.failed_subjects, [{ subject: 'Math', mark: 40 }]);
});

test('overall threshold is independently enforced using configurable policy', () => {
  const evaluated = evaluatePromotionEligibility({
    subjects: [{ class_subject_id: 1, subject_id: 1, subject_name: 'Math' }],
    finalGrades: [finalGrade(1, 1, 1, 45), finalGrade(2, 1, 2, 45)],
    policy: {
      ...policy,
      minimum_overall_average: 50,
      minimum_subject_mark: 40,
    },
  });
  assert.equal(evaluated.failed_subjects.length, 0);
  assert.equal(evaluated.overall_average, 45);
  assert.equal(evaluated.passed, false);
  assert.equal(isEligibleForRepeat(evaluated), true);
});

test('only consecutive grades 9→10, 10→11, and 11→12 are allowed', () => {
  assert.equal(isSequentialPromotion(9, 10), true);
  assert.equal(isSequentialPromotion(10, 11), true);
  assert.equal(isSequentialPromotion(11, 12), true);
  assert.equal(isSequentialPromotion(9, 11), false);
  assert.equal(isSequentialPromotion(12, 13), false);
});

test('repeat eligibility covers grades 9–12, while grade 12 cannot be promoted', () => {
  for (const grade of [9, 10, 11, 12]) {
    assert.equal(isSupportedReturningRequest(grade, 'REPEAT'), true);
  }
  assert.equal(isSupportedReturningRequest(12, 'PROMOTION'), false);
  assert.equal(isSupportedReturningRequest(11, 'PROMOTION'), true);
  assert.equal(isSupportedReturningRequest(8, 'REPEAT'), false);
});

test('grade 11 and 12 repeats and grade 11 to 12 promotion retain the current stream', () => {
  assert.equal(resolveTargetStream({
    requestType: 'PROMOTION',
    sourceGrade: 10,
    targetGrade: 11,
    targetStream: 'natural_science',
    currentStream: null,
  }), 'NATURAL_SCIENCE');
  assert.equal(resolveTargetStream({
    requestType: 'PROMOTION',
    sourceGrade: 11,
    targetGrade: 12,
    currentStream: 'SOCIAL_SCIENCE',
  }), 'SOCIAL_SCIENCE');
  for (const grade of [11, 12]) {
    assert.equal(resolveTargetStream({
      requestType: 'REPEAT',
      sourceGrade: grade,
      targetGrade: grade,
      currentStream: 'NATURAL_SCIENCE',
    }), 'NATURAL_SCIENCE');
    assert.equal(preservesCurrentStream({
      request_type: 'REPEAT',
      source_grade: grade,
      target_stream: 'NATURAL_SCIENCE',
    }, 'NATURAL_SCIENCE'), true);
  }
  assert.equal(resolveTargetStream({
    requestType: 'REPEAT',
    sourceGrade: 10,
    targetGrade: 10,
    currentStream: null,
  }), null);
});

test('second and later repeats require a Principal reason only on approval', () => {
  const secondRepeat = { request_type: 'REPEAT', second_repeat_flag: true };
  assert.equal(needsPrincipalRepeatApprovalReason(secondRepeat, 'APPROVE', ''), true);
  assert.equal(needsPrincipalRepeatApprovalReason(secondRepeat, 'APPROVE', 'Because'), false);
  assert.equal(needsPrincipalRepeatApprovalReason(secondRepeat, 'REJECT', ''), false);
  assert.equal(needsPrincipalRepeatApprovalReason({ ...secondRepeat, second_repeat_flag: false }, 'APPROVE', ''), false);
});

test('approved grade correction cancels a pending repeat only when promotion becomes eligible', async () => {
  const calls = { updates: [], audits: [] };
  const client = {
    student: {
      findUnique: async () => ({
        student_id: 4,
        current_class_id: 5,
        current_class: { class_id: 5, academic_year: '2025-2026' },
      }),
    },
    classSubject: {
      findMany: async () => [{
        class_subject_id: 6,
        subject: { subject_id: 7, subject_name: 'Mathematics' },
      }],
    },
    subjectFinalGrade: {
      findMany: async () => [finalGrade(1, 6, 1, 70), finalGrade(2, 6, 2, 70)],
    },
    disciplinaryAction: { findMany: async () => [] },
    attendanceRecord: { findMany: async () => [] },
    payment: { findMany: async () => [] },
    studentPromotionRequest: {
      findMany: async () => [{ promotion_request_id: 8 }],
      updateMany: async (query) => {
        calls.updates.push(query);
        return { count: 1 };
      },
    },
    auditLog: { create: async ({ data }) => calls.audits.push(data) },
  };
  const req = { user: { user_id: 3 }, ip: '127.0.0.1', get: () => 'test-agent' };
  const cancelled = await cancelPendingRepeatIfNowPassing({
    client,
    req,
    studentId: 4,
    academicYear: '2025-2026',
    actorId: 3,
    policy,
  });
  assert.equal(cancelled, 1);
  assert.equal(calls.updates[0].data.status, 'CANCELLED');
  assert.equal(calls.audits[0].action, 'STUDENT_REPEAT_REQUEST_CANCELLED_AFTER_GRADE_CORRECTION');

  client.disciplinaryAction.findMany = async () => [{
    status: 'ACTIVE',
    start_date: new Date(Date.now() - 1000),
    end_date: null,
  }];
  calls.updates.length = 0;
  const blocked = await cancelPendingRepeatIfNowPassing({
    client,
    req,
    studentId: 4,
    academicYear: '2025-2026',
    actorId: 3,
    policy,
  });
  assert.equal(blocked, 0);
  assert.equal(calls.updates.length, 0);
});
