const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Lesson Plans for the Student's Class
 * GET /api/student/lesson-plans
 */
async function getStudentLessonPlans(req, res) {
  try {
    const studentId = await getStudentId(req);
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student || !student.current_class_id) {
      return res.json([]);
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where: {
        class_subject: {
          class_id: student.current_class_id
        }
      },
      include: {
        teacher: {
          include: {
            user: {
              select: {
                full_name: true,
                email: true,
                profile_picture_url: true
              }
            }
          }
        },
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      },
      orderBy: [
        { week_number: 'asc' },
        { submitted_at: 'desc' }
      ]
    });

    const formatted = lessonPlans.map(lp => ({
      lesson_plan_id: lp.lesson_plan_id,
      title: lp.title,
      subject_name: lp.class_subject?.subject?.subject_name || 'Subject',
      subject_code: lp.class_subject?.subject?.subject_code || '',
      class_name: lp.class_subject?.school_class?.class_name || '',
      teacher_name: lp.teacher?.user?.full_name || 'Teacher',
      teacher_avatar: lp.teacher?.user?.profile_picture_url || null,
      term: lp.term,
      week_number: lp.week_number,
      objectives: Array.isArray(lp.objectives) ? lp.objectives : [],
      materials: Array.isArray(lp.materials) ? lp.materials : [],
      activities: Array.isArray(lp.activities) ? lp.activities : [],
      assessment: lp.assessment,
      status: lp.status,
      submitted_at: lp.submitted_at
    }));

    res.json(formatted);
  } catch (error) {
    logError('Error fetching student lesson plans:', error);
    res.status(500).json({ error: 'Failed to fetch lesson plans' });
  }
}

module.exports = {
  getStudentLessonPlans,
};
