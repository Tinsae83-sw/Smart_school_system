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

/**
 * Filter for the assignments a student has to do: those for the whole class and
 * those given to this student alone. Work given to another student is private.
 */
function assignmentsForStudent({ student_id, current_class_id }) {
  if (!current_class_id) return { student_id };
  return {
    class_subject: { class_id: current_class_id },
    OR: [{ student_id: null }, { student_id }]
  };
}

module.exports = {
  prisma,
  logError,
  assignmentsForStudent,
  getParentId,
  getLatestConductGrade,
  getSchoolInfo
};
