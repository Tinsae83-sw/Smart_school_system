const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Conduct
 * GET /api/student/conduct
 */
async function getStudentConduct(req, res) {
  try {
    const studentId = await getStudentId(req);

    const conductGrades = await prisma.conductGrade.findMany({
      where: {
        student_id: studentId
      },
      orderBy: {
        graded_at: 'desc'
      },
      take: 1
    });

    const conduct = conductGrades.map(grade => ({
      conduct_id: grade.conduct_id,
      conduct: grade.grade,
      notes: grade.comments,
      rating: grade.rating ? parseFloat(grade.rating) : null,
      term: grade.term,
      academic_year: grade.academic_year,
      graded_at: grade.graded_at
    }));

    res.json(conduct);
  } catch (error) {
    logError('Error fetching student conduct:', error);
    res.status(500).json({ error: 'Failed to fetch conduct' });
  }
}


/**
 * Get Student Conduct History
 * GET /api/student/conduct/history
 */
async function getStudentConductHistory(req, res) {
  try {
    const studentId = await getStudentId(req);

    const conductGrades = await prisma.conductGrade.findMany({
      where: {
        student_id: studentId
      },
      orderBy: {
        graded_at: 'desc'
      },
      take: 10
    });

    const history = conductGrades.map(grade => ({
      conduct_id: grade.conduct_id,
      grade: grade.grade,
      rating: grade.rating ? parseFloat(grade.rating) : null,
      term: grade.term,
      academic_year: grade.academic_year,
      graded_at: grade.graded_at
    }));

    res.json(history);
  } catch (error) {
    logError('Error fetching student conduct history:', error);
    res.status(500).json({ error: 'Failed to fetch conduct history' });
  }
}

module.exports = {
  getStudentConduct,
  getStudentConductHistory,
};
