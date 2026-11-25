// Shared rules for turning raw scores into percentages, averages and letters.
// Scores are stored out of different maximums (45 out of 50, 8 out of 10), so
// they can only be compared or averaged after they are turned into percentages.

// Standard max scores per assessment type, mirroring the teacher grade page
// defaults. student_marks does not store a maximum of its own.
const ASSESSMENT_MAX_SCORES = {
  QUIZ: 10,
  TEST: 10,
  MID: 30,
  ASSIGNMENT: 20,
  FINAL: 50,
  ATTENDANCE: 100,
  OTHER: 100
};

function calculateLetterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/** Percentage from 0 to 100, or null when the score or its maximum is unusable. */
function toPercentage(score, maxScore) {
  if (score === null || score === undefined || score === '') return null;
  const value = Number(score);
  const max = Number(maxScore);
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return null;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

function markToPercentage(mark) {
  return toPercentage(mark.score, ASSESSMENT_MAX_SCORES[mark.type] || 100);
}

/** Average of the usable values, or null when there is nothing to average. */
function averageOf(values) {
  const nums = values.filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/** Math.round that keeps "no data" as null instead of turning it into 0. */
function roundOrNull(value) {
  return value === null || value === undefined ? null : Math.round(value);
}

/**
 * Average per subject, best subject first.
 * @param {{subject: string, percent: number|null}[]} items
 */
function averageBySubject(items) {
  const bySubject = new Map();
  for (const item of items) {
    if (item.percent === null || item.percent === undefined) continue;
    if (!bySubject.has(item.subject)) bySubject.set(item.subject, []);
    bySubject.get(item.subject).push(item.percent);
  }
  return [...bySubject.entries()]
    .map(([subject, percents]) => ({
      subject,
      average: averageOf(percents),
      assessments: percents.length
    }))
    .sort((a, b) => b.average - a.average);
}

/**
 * Average score of each month that has graded work, oldest first.
 * Months without grades are left out, so a gap never looks like a zero.
 * @param {{date: Date|string, percent: number|null}[]} items
 */
function monthlyAverages(items, limit = 6) {
  const byMonth = new Map();
  for (const item of items) {
    const date = new Date(item.date);
    if (item.percent === null || item.percent === undefined || Number.isNaN(date.getTime())) continue;
    const period = date.toISOString().slice(0, 7);
    if (!byMonth.has(period)) byMonth.set(period, []);
    byMonth.get(period).push(item.percent);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-limit)
    .map(([period, percents]) => ({
      period,
      month: new Date(`${period}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      score: Math.round(averageOf(percents))
    }));
}

module.exports = {
  ASSESSMENT_MAX_SCORES,
  averageBySubject,
  averageOf,
  calculateLetterGrade,
  markToPercentage,
  monthlyAverages,
  roundOrNull,
  toPercentage
};
