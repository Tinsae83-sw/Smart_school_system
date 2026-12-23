const { prisma, logError, getVPAcademicId } = require('./shared');


// ==================== LESSON PLAN OVERSIGHT ====================

/**
 * View All Lesson Plans
 * GET /api/vp-academic/lesson-plans
 */
async function getAllLessonPlans(req, res) {
  try {
    const { status, teacher_id } = req.query;

    const where = {};
    if (status) where.status = status;
    if (teacher_id) where.teacher_id = parseInt(teacher_id);

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
      include: {
        teacher: {
          include: {
            user: true
          }
        },
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        },
        reviewer: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(lessonPlans);
  } catch (error) {
    logError('Get all lesson plans error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Review Pending Lesson Plans
 * GET /api/vp-academic/lesson-plans/pending
 */
async function getPendingLessonPlans(req, res) {
  try {
    const lessonPlans = await prisma.lessonPlan.findMany({
      where: { status: 'PENDING' },
      include: {
        teacher: {
          include: {
            user: true
          }
        },
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(lessonPlans);
  } catch (error) {
    logError('Get pending lesson plans error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve/Reject Lesson Plans
 * PUT /api/vp-academic/lesson-plans/:id/review
 */
async function reviewLessonPlan(req, res) {
  try {
    const { id } = req.params;
    const { status, review_comments } = req.body;

    const lessonPlan = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(id) },
      data: {
        status,
        review_comments,
        reviewed_by: await getVPAcademicId(req),
        reviewed_at: new Date()
      }
    });

    return res.json(lessonPlan);
  } catch (error) {
    logError('Review lesson plan error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Lesson Plan Statistics
 * GET /api/vp-academic/lesson-plans/statistics
 */
async function getLessonPlanStatistics(req, res) {
  try {
    const total = await prisma.lessonPlan.count();
    const approved = await prisma.lessonPlan.count({ where: { status: 'APPROVED' } });
    const rejected = await prisma.lessonPlan.count({ where: { status: 'REJECTED' } });
    const pending = await prisma.lessonPlan.count({ where: { status: 'PENDING' } });

    const byTeacher = await prisma.lessonPlan.groupBy({
      by: ['teacher_id'],
      _count: {
        teacher_id: true
      }
    });

    return res.json({
      total,
      approved,
      rejected,
      pending,
      approval_rate: total > 0 ? ((approved / total) * 100).toFixed(1) : 0,
      by_teacher: byTeacher
    });
  } catch (error) {
    logError('Get lesson plan statistics error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Export Lesson Plan Report
 * GET /api/vp-academic/lesson-plans/export
 */
async function exportLessonPlanReport(req, res) {
  try {
    const { start_date, end_date, format } = req.query;

    const where = {};
    if (start_date && end_date) {
      where.submitted_at = {
        gte: new Date(start_date),
        lte: new Date(end_date)
      };
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
      include: {
        teacher: {
          include: {
            user: true
          }
        },
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    return res.json({
      message: 'Lesson plan report export',
      data: lessonPlans,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export lesson plan report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAllLessonPlans,
  getPendingLessonPlans,
  reviewLessonPlan,
  getLessonPlanStatistics,
  exportLessonPlanReport,
};
