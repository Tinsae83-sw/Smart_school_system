const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get Department Head Dashboard Metrics
 * GET /api/department-head/dashboard
 */
async function getDashboardMetrics(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    // Get department head info
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id },
      include: { user: true }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get total teachers in department
    const totalTeachers = await prisma.teacher.count({
      where: { department }
    });

    // Get total students in department subjects
    const departmentSubjects = await prisma.subject.findMany({
      where: {
        class_subjects: {
          some: {
            teacher: { department }
          }
        }
      }
    });

    const subjectIds = departmentSubjects.map(s => s.subject_id);
    
    const classSubjectIds = await prisma.classSubject.findMany({
      where: { subject_id: { in: subjectIds } },
      select: { class_subject_id: true }
    });

    const classIds = await prisma.classSubject.findMany({
      where: { subject_id: { in: subjectIds } },
      select: { class_id: true },
      distinct: ['class_id']
    });

    const totalStudents = await prisma.student.count({
      where: { current_class_id: { in: classIds.map(cs => cs.class_id) } }
    });

    // Get pending lesson plans
    const pendingLessonPlans = await prisma.lessonPlan.count({
      where: {
        teacher: { department },
        status: 'PENDING'
      }
    });

    // Calculate department performance (average grades)
    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department }
            }
          }
        }
      },
      select: { score: true }
    });

    const avgScore = grades.length > 0 
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length 
      : 0;
    const departmentPerformance = Math.round((avgScore / 100) * 100);

    // Get upcoming evaluations
    const upcomingEvaluations = await prisma.peerEvaluation.count({
      where: {
        evaluator: { department },
        submitted_at: { gte: new Date() }
      }
    });

    // Get pending resource requests
    const resourceRequests = await prisma.resourceRequest.count({
      where: {
        requester: { user_id },
        status: 'PENDING'
      }
    });

    res.json({
      total_teachers: totalTeachers,
      total_students: totalStudents,
      pending_lesson_plans: pendingLessonPlans,
      department_performance: departmentPerformance,
      upcoming_evaluations: upcomingEvaluations,
      resource_requests: resourceRequests
    });
  } catch (error) {
    logError('Error getting dashboard metrics:', error);
    res.status(500).json({ error: 'Failed to get dashboard metrics' });
  }
}

/**
 * Get Recent Activity Feed
 * GET /api/department-head/activity
 */
async function getActivityFeed(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const department = deptHead.department;

    // Get recent lesson plan submissions
    const recentLessonPlans = await prisma.lessonPlan.findMany({
      where: { teacher: { department } },
      include: {
        teacher: { include: { user: true } },
        class_subject: { include: { subject: true } }
      },
      orderBy: { submitted_at: 'desc' },
      take: 10
    });

    const activities = recentLessonPlans.map(lp => ({
      type: 'LESSON_PLAN',
      message: `${lp.teacher.user.full_name} submitted lesson plan for ${lp.class_subject.subject.subject_name}`,
      timestamp: lp.submitted_at,
      status: lp.status
    }));

    res.json(activities);
  } catch (error) {
    logError('Error getting activity feed:', error);
    res.status(500).json({ error: 'Failed to get activity feed' });
  }
}

module.exports = {
  getDashboardMetrics,
  getActivityFeed,
};
