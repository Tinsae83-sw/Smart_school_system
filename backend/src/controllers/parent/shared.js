const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

async function getParentId(req) {
  return req.user.parent_id;
}

/** Name and current term from the school profile; null until the principal fills it in. */
async function getSchoolInfo() {
  const profile = await prisma.schoolProfile.findFirst({
    select: { school_name: true, current_term: true }
  });
  return {
    school_name: profile?.school_name || null,
    current_term: profile?.current_term || null
  };
}

/** Newest conduct grade a teacher gave the student (e.g. 'GOOD'), or null. */
async function getLatestConductGrade(studentId) {
  const conduct = await prisma.conductGrade.findFirst({
    where: { student_id: studentId },
    orderBy: { graded_at: 'desc' },
    select: { grade: true }
  });
  return conduct?.grade || null;
}

module.exports = { prisma, logError, getParentId, getLatestConductGrade, getSchoolInfo };
