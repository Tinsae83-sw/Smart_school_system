const { prisma, logError, getVPAcademicId } = require('./shared');


// ==================== DEPARTMENT HEAD & TEACHER SUPERVISION ====================

/**
 * View All Department Heads
 * GET /api/vp-academic/department-heads
 */
async function getAllDepartmentHeads(req, res) {
  try {
    const departmentHeads = await prisma.departmentHead.findMany({
      include: {
        user: true
      }
    });

    return res.json(departmentHeads);
  } catch (error) {
    logError('Get all department heads error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Department Heads
 * POST /api/vp-academic/department-heads
 */
async function assignDepartmentHead(req, res) {
  try {
    const { user_id, department, employee_id } = req.body;

    const deptHead = await prisma.departmentHead.create({
      data: {
        user_id: parseInt(user_id),
        department,
        employee_id,
        appointment_date: new Date()
      }
    });

    return res.json(deptHead);
  } catch (error) {
    logError('Assign department head error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Department Performance
 * GET /api/vp-academic/department-performance
 */
async function getDepartmentPerformance(req, res) {
  try {
    const { department } = req.query;

    const teachers = await prisma.teacher.findMany({
      where: department ? { department } : {},
      include: {
        user: true,
        class_subjects: {
          include: {
            subject: true
          }
        }
      }
    });

    const performance = teachers.map(teacher => ({
      teacher: teacher.user.full_name,
      department: teacher.department,
      subjects_taught: teacher.class_subjects.length
    }));

    return res.json(performance);
  } catch (error) {
    logError('Get department performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Conduct Teacher Evaluation
 * POST /api/vp-academic/teacher-evaluations
 */
async function createTeacherEvaluation(req, res) {
  try {
    const { teacher_id, rating, comments, term } = req.body;

    const teacherId = parseInt(teacher_id);
    const numericRating = Number(rating);
    if (!teacherId || isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Valid teacher_id and rating (1-5) are required.' });
    }
    if (!comments || typeof comments !== 'string' || comments.trim().length < 3) {
      return res.status(400).json({ error: 'Evaluation comments are required.' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: { select: { user_id: true, full_name: true } } }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found.' });
    }

    const now = new Date();
    const academicYear = `${now.getFullYear()}-${now.getFullYear() + 1}`;
    const ratingLabels = { 5: 'EXCELLENT', 4: 'GOOD', 3: 'SATISFACTORY' };
    const overallRating = ratingLabels[Math.round(numericRating)] || 'NEEDS_IMPROVEMENT';

    const performance = await prisma.staffPerformance.create({
      data: {
        user_id: teacher.user_id,
        academic_year: academicYear,
        term: String(term || 'Term 1').slice(0, 20),
        overall_rating: overallRating,
        metrics: { rating: numericRating, source: 'VP_ACADEMIC' },
        strengths: [],
        areas_for_improvement: [],
        goals: [],
        reviewed_by: await getVPAcademicId(req),
        review_date: now,
        comments: comments.trim()
      }
    });

    return res.status(201).json(performance);
  } catch (error) {
    logError('Create teacher evaluation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAllDepartmentHeads,
  assignDepartmentHead,
  getDepartmentPerformance,
  createTeacherEvaluation,
};
