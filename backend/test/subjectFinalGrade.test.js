const test = require('node:test');
const assert = require('node:assert/strict');
const {
  COMPONENT_MAXIMUMS,
  calculateAnnualSubjectMark,
  calculateSemesterFinalMark,
} = require('../src/services/subjectFinalGradeService');

const COMPONENT_WEIGHTS = {
  QUIZ: 10,
  TEST: 10,
  ASSIGNMENT: 10,
  MID: 20,
  FINAL: 50,
};

test('semester final marks normalize fixed components and apply configured weights', () => {
  const result = calculateSemesterFinalMark({
    QUIZ: 5,
    TEST: 10,
    ASSIGNMENT: 10,
    MID: 15,
    FINAL: 25,
    ATTENDANCE: 0,
    OTHER: 0,
  }, COMPONENT_WEIGHTS);

  assert.equal(result.complete, true);
  assert.equal(result.result, 55);
  assert.equal(result.components.QUIZ.normalized, 50);
  assert.equal(result.components.FINAL.weight, 50);
  assert.deepEqual(Object.keys(COMPONENT_MAXIMUMS), ['QUIZ', 'TEST', 'ASSIGNMENT', 'MID', 'FINAL']);
});

test('a missing required component is incomplete and is not treated as zero', () => {
  const result = calculateSemesterFinalMark({
    QUIZ: 10,
    TEST: 10,
    ASSIGNMENT: 20,
    MID: 30,
  }, COMPONENT_WEIGHTS);

  assert.equal(result.complete, false);
  assert.deepEqual(result.missing, ['FINAL']);
});

test('component scores outside their configured maximum are rejected, not capped', () => {
  assert.throws(
    () => calculateSemesterFinalMark({
      QUIZ: 11,
      TEST: 10,
      ASSIGNMENT: 20,
      MID: 30,
      FINAL: 50,
    }, COMPONENT_WEIGHTS),
    (error) => error.status === 400 && /QUIZ score/.test(error.message),
  );
  assert.throws(
    () => calculateSemesterFinalMark({
      QUIZ: -1,
      TEST: 10,
      ASSIGNMENT: 20,
      MID: 30,
      FINAL: 50,
    }, COMPONENT_WEIGHTS),
    (error) => error.status === 400,
  );
});

test('annual subject mark applies semester weights and rounds only the final result', () => {
  assert.equal(
    calculateAnnualSubjectMark(74.995, 75.005, { semester_1: 50, semester_2: 50 }),
    75,
  );
  assert.equal(
    calculateAnnualSubjectMark(80, 60, { semester_1: 25, semester_2: 75 }),
    65,
  );
});
