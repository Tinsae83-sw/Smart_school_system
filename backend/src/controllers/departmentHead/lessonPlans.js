const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');
const { notifyDecision } = require('../../utils/communicationNotifications');

// ==================== LESSON PLAN MANAGEMENT ====================

/**
 * Get Pending Lesson Plans
 * GET /api/department-head/lesson-plans
 */
async function getLessonPlans(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { status } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {
      teacher: { department: deptHead.department }
    };

    if (status) {
      where.status = status;
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where,
      include: {
        teacher: { include: { user: true } },
        class_subject: {
          include: { subject: true, school_class: true }
        },
        reviewer: { select: { full_name: true } }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(lessonPlans.map(lp => ({
      plan_id: lp.lesson_plan_id,
      teacher_name: lp.teacher.user.full_name,
      teacher_id: lp.teacher_id,
      subject: lp.class_subject.subject.subject_name,
      class: lp.class_subject.school_class.class_name,
      title: lp.title,
      objectives: lp.objectives,
      materials: lp.materials,
      activities: lp.activities,
      assessment: lp.assessment,
      status: lp.status,
      submitted_date: lp.submitted_at,
      reviewed_at: lp.reviewed_at,
      reviewed_by: lp.reviewer?.full_name,
      review_comments: lp.review_comments,
      week_number: lp.week_number,
      term: lp.term
    })));
  } catch (error) {
    logError('Error getting lesson plans:', error);
    res.status(500).json({ error: 'Failed to get lesson plans' });
  }
}

/**
 * Approve/Reject Lesson Plan
 * PUT /api/department-head/lesson-plans/:id
 */
async function reviewLessonPlan(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { status, review_comments } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be APPROVED or REJECTED' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const lessonPlan = await prisma.lessonPlan.findUnique({
      where: { lesson_plan_id: parseInt(id) },
      include: { teacher: true }
    });

    if (!lessonPlan || lessonPlan.teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Lesson plan not found in your department' });
    }

    const updated = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(id) },
      data: {
        status,
        review_comments,
        reviewed_by: user_id,
        reviewed_at: new Date()
      },
      include: {
        teacher: { include: { user: true } },
        class_subject: { include: { subject: true } }
      }
    });

    await notifyDecision({
      recipientId: updated.teacher?.user_id,
      actorId: req.user?.user_id,
      event: status === 'APPROVED' ? 'LESSON_PLAN_APPROVED' : 'LESSON_PLAN_RETURNED',
      title: status === 'APPROVED' ? 'Lesson plan approved' : 'Lesson plan returned for revision',
      content: `Your lesson plan for ${updated.class_subject?.subject?.subject_name || 'Subject'} was ${status.toLowerCase()}.${review_comments ? ` Reason: ${review_comments}` : ''}`,
      linkPath: '/teacher/lesson-plans',
      recordId: updated.lesson_plan_id,
    });

    res.json({
      message: `Lesson plan ${status.toLowerCase()}`,
      lesson_plan: updated
    });
  } catch (error) {
    logError('Error reviewing lesson plan:', error);
    res.status(500).json({ error: 'Failed to review lesson plan' });
  }
}

module.exports = {
  getLessonPlans,
  reviewLessonPlan,
};
