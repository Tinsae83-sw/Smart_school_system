const test = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluatePromotionEligibility,
  isSequentialPromotion,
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
    attendance: { total_records: 20, present_records: 18, is_eligibility_blocker: false },
    pendingPayments: [{ payment_id: 7, amount: 100, currency: 'ETB', status: 'PENDING' }],
  };
  const noHold = evaluatePromotionEligibility(base);
  assert.equal(noHold.eligible_for_promotion, true);
  assert.equal(noHold.attendance.is_eligibility_blocker, false);
  assert.equal(noHold.pending_payment_warnings.length, 1);

  const withHold = evaluatePromotionEligibility({
    ...base,
    disciplinaryHolds: [{ action_id: 9, action_type: 'SUSPENSION', status: 'ACTIVE' }],
  });
  assert.equal(withHold.passed, true);
  assert.equal(withHold.eligible_for_promotion, false);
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

test('only consecutive grades 9→10, 10→11, and 11→12 are allowed', () => {
  assert.equal(isSequentialPromotion(9, 10), true);
  assert.equal(isSequentialPromotion(10, 11), true);
  assert.equal(isSequentialPromotion(11, 12), true);
  assert.equal(isSequentialPromotion(9, 11), false);
  assert.equal(isSequentialPromotion(12, 13), false);
});
