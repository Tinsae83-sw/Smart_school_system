const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');



/**
 * Get Student Dashboard
 * GET /api/student/dashboard
 */
async function getStudentDashboard(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Get student's current class
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: {
        current_class: true,
        user: true
      }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get upcoming assignments – use raw SQL to avoid Prisma ORM timeout
    const upcomingAssignments = await prisma.$queryRaw`
      SELECT
        a.assignment_id,
        a.title,
        a.due_date,
        a.max_score::float AS max_score,
        subj.subject_name
      FROM assignments a
      JOIN class_subject cs  ON cs.class_subject_id = a.class_subject_id
      JOIN subjects      subj ON subj.subject_id     = cs.subject_id
      WHERE cs.class_id = ${student.current_class_id}
        AND (a.student_id IS NULL OR a.student_id = ${studentId})
        AND a.due_date >= NOW()
      ORDER BY a.due_date ASC
      LIMIT 10
    `;

    // Get recent submissions with grades
    const recentSubmissions = await prisma.submission.findMany({
      where: {
        student_id: studentId
      },
      include: {
        assignment: {
          include: {
            class_subject: {
              include: { subject: true }
            }
          }
        },
        grade: true
      },
      orderBy: { submitted_at: 'desc' },
      take: 10
    });

    // Get attendance summary
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: studentId,
        date: { gte: new Date(new Date().setMonth(new Date().getMonth() - 3)) }
      }
    });

    const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const totalCount = attendanceRecords.length;
    const attendanceRate = totalCount > 0 ? ((presentCount / totalCount) * 100).toFixed(1) : 0;

    // Get conduct grades
    const conductGrades = await prisma.conductGrade.findMany({
      where: { student_id: studentId },
      orderBy: { graded_at: 'desc' },
      take: 1
    });

    const recentGrades = recentSubmissions.map(sub => ({
      submission_id: sub.submission_id,
      assignment_title: sub.assignment.title,
      subject: sub.assignment.class_subject.subject.subject_name,
      score: sub.grade?.score,
      grade: sub.grade?.letter_grade
    }));

    res.json({
      upcoming_assignments: upcomingAssignments.map(a => ({
        assignment_id: a.assignment_id,
        title: a.title,
        subject: a.subject_name,
        due_date: a.due_date,
        max_score: a.max_score
      })),
      recent_grades: recentGrades,
      attendance_summary: {
        present: presentCount,
        total: totalCount,
        percentage: parseFloat(attendanceRate)
      },
      conduct: conductGrades.length > 0 ? {
        grade: conductGrades[0].grade,
        notes: conductGrades[0].rating ? `Rating: ${conductGrades[0].rating}` : null
      } : null
    });
  } catch (error) {
    logError('Error fetching student dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard' });
  }
}

module.exports = {
  getStudentDashboard,
};
