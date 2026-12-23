const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

// Helper function to get teacher ID from authenticated request
async function getTeacherId(req) {
  if (!req.teacherId) {
    throw new Error('Teacher not authenticated');
  }

  console.log(`Using authenticated teacher_id: ${req.teacherId}`);
  return req.teacherId;
}

function calculateLetterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

// Standard max scores per assessment type, mirroring the teacher grade page defaults.
// Used to normalize student_marks into percentages for reports.
const ASSESSMENT_MAX_SCORES = {
  QUIZ: 10,
  TEST: 10,
  MID: 30,
  ASSIGNMENT: 20,
  FINAL: 50,
  ATTENDANCE: 100,
  OTHER: 100
};

function markToPercentage(mark) {
  const max = ASSESSMENT_MAX_SCORES[mark.type] || 100;
  const score = parseFloat(mark.score);
  if (isNaN(score)) return null;
  return Math.min(100, Math.max(0, (score / max) * 100));
}

function averageOf(values) {
  const nums = values.filter(v => v !== null && !isNaN(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

// Helper function
function getAcademicYearString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return month >= 8 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

module.exports = {
  prisma,
  logError,
  getTeacherId,
  calculateLetterGrade,
  markToPercentage,
  averageOf,
  getAcademicYearString
};
