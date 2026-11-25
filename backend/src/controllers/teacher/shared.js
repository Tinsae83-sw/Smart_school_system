const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { averageOf, calculateLetterGrade, markToPercentage } = require('../../utils/scores');

// Helper function to get teacher ID from authenticated request
async function getTeacherId(req) {
  if (!req.teacherId) {
    throw new Error('Teacher not authenticated');
  }

  console.log(`Using authenticated teacher_id: ${req.teacherId}`);
  return req.teacherId;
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
