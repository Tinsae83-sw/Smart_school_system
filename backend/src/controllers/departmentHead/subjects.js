const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

/**
 * Get All Subjects
 * GET /api/department-head/subjects
 */
async function getSubjectsByGrade(req, res) {
  try {
    const subjects = await prisma.subject.findMany({
      orderBy: { subject_name: 'asc' }
    });

    res.json(subjects);
  } catch (error) {
    logError('Error fetching subjects:', error);
    res.status(500).json({ error: 'Failed to fetch subjects' });
  }
}

module.exports = {
  getSubjectsByGrade,
};
