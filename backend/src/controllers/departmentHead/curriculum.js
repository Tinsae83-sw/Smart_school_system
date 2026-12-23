const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== CURRICULUM MANAGEMENT ====================

/**
 * Get Curriculum Maps
 * GET /api/department-head/curriculum
 */
async function getCurriculumMaps(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { subject_id, grade_level, term } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {};
    if (subject_id) where.subject_id = parseInt(subject_id);
    if (grade_level) where.grade_level = parseInt(grade_level);
    if (term) where.term = term;

    const curriculumMaps = await prisma.curriculumMap.findMany({
      where,
      include: {
        subject: true,
        creator: { select: { full_name: true } }
      },
      orderBy: [{ grade_level: 'asc' }, { term: 'asc' }]
    });

    res.json(curriculumMaps);
  } catch (error) {
    logError('Error getting curriculum maps:', error);
    res.status(500).json({ error: 'Failed to get curriculum maps' });
  }
}

/**
 * Create Curriculum Map
 * POST /api/department-head/curriculum
 */
async function createCurriculumMap(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { subject_id, grade_level, term, topics, learning_objectives, alignment_standards } = req.body;

    const curriculumMap = await prisma.curriculumMap.create({
      data: {
        subject_id: parseInt(subject_id),
        grade_level: parseInt(grade_level),
        term,
        topics,
        learning_objectives,
        alignment_standards,
        created_by: user_id
      },
      include: {
        subject: true
      }
    });

    res.status(201).json({ message: 'Curriculum map created', curriculumMap });
  } catch (error) {
    logError('Error creating curriculum map:', error);
    res.status(500).json({ error: 'Failed to create curriculum map' });
  }
}

module.exports = {
  getCurriculumMaps,
  createCurriculumMap,
};
