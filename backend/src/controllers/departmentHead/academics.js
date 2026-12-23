const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== ACADEMIC MONITORING ====================

/**
 * Get Department Grades
 * GET /api/department-head/academics/grades
 */
async function getDepartmentGrades(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { class_id, subject_id } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const where = {
      submission: {
        assignment: {
          class_subject: {
            teacher: { department: deptHead.department }
          }
        }
      }
    };

    if (class_id) {
      where.submission.assignment.class_subject.class_id = parseInt(class_id);
    }

    if (subject_id) {
      where.submission.assignment.class_subject.subject_id = parseInt(subject_id);
    }

    const grades = await prisma.grade.findMany({
      where,
      include: {
        submission: {
          include: {
            student: { include: { user: true } },
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true, school_class: true }
                }
              }
            }
          }
        },
        teacher: { include: { user: true } }
      }
    });

    res.json(grades.map(g => ({
      grade_id: g.grade_id,
      student_name: g.submission.student.user.full_name,
      student_id: g.submission.student.student_id,
      subject: g.submission.assignment.class_subject.subject.subject_name,
      class: g.submission.assignment.class_subject.school_class.class_name,
      teacher: g.teacher.user.full_name,
      score: Number(g.score),
      letter_grade: g.letter_grade,
      feedback: g.feedback,
      graded_at: g.graded_at
    })));
  } catch (error) {
    logError('Error getting department grades:', error);
    res.status(500).json({ error: 'Failed to get department grades' });
  }
}

/**
 * Get Grade Distribution
 * GET /api/department-head/academics/grade-distribution
 */
async function getGradeDistribution(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      select: { score: true, letter_grade: true }
    });

    const bucketFor = (g) => {
      const letter = (g.letter_grade || '').trim().toUpperCase();
      if (['A', 'B', 'C', 'D', 'F'].includes(letter)) return letter;
      const score = Number(g.score);
      if (score >= 90) return 'A';
      if (score >= 80) return 'B';
      if (score >= 70) return 'C';
      if (score >= 60) return 'D';
      return 'F';
    };

    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    grades.forEach(g => {
      distribution[bucketFor(g)] += 1;
    });

    const total = grades.length;
    const percentages = {};
    for (const [grade, count] of Object.entries(distribution)) {
      percentages[grade] = total > 0 ? Math.round((count / total) * 100) : 0;
    }

    res.json({
      distribution,
      percentages,
      total
    });
  } catch (error) {
    logError('Error getting grade distribution:', error);
    res.status(500).json({ error: 'Failed to get grade distribution' });
  }
}

/**
 * Get Subject-wise Performance
 * GET /api/department-head/academics/subject-performance
 */
async function getSubjectPerformance(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Current period = last 90 days, previous period = 90-180 days ago
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const oneHundredEightyDaysAgo = new Date();
    oneHundredEightyDaysAgo.setDate(oneHundredEightyDaysAgo.getDate() - 180);

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true }
                }
              }
            }
          }
        }
      }
    });

    const average = (scores) =>
      scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 0;

    // Group grades by subject and period
    const subjectData = {};
    grades.forEach(g => {
      const subjectName = g.submission.assignment.class_subject.subject.subject_name;
      if (!subjectData[subjectName]) {
        subjectData[subjectName] = { all: [], recent: [], previous: [] };
      }
      const score = Number(g.score);
      const gradedAt = g.graded_at ? new Date(g.graded_at) : null;
      subjectData[subjectName].all.push(score);
      if (gradedAt && gradedAt >= ninetyDaysAgo) {
        subjectData[subjectName].recent.push(score);
      } else if (gradedAt && gradedAt >= oneHundredEightyDaysAgo) {
        subjectData[subjectName].previous.push(score);
      }
    });

    const performance = Object.keys(subjectData).map(subject => {
      const data = subjectData[subject];
      // Prefer the recent period; fall back to all-time when nothing is recent
      const displayScores = data.recent.length > 0 ? data.recent : data.all;
      const currentAvg = average(displayScores);
      const previousAvg = average(data.previous);

      let trend = "0%";
      if (data.recent.length > 0 && data.previous.length > 0 && previousAvg > 0) {
        const change = ((currentAvg - previousAvg) / previousAvg) * 100;
        trend = change >= 0 ? `+${Math.round(change)}%` : `${Math.round(change)}%`;
      }

      return {
        subject,
        avg: Math.round(currentAvg),
        trend
      };
    });

    res.json(performance);
  } catch (error) {
    logError('Error getting subject performance:', error);
    res.status(500).json({ error: 'Failed to get subject performance' });
  }
}

/**
 * Get Attendance Trends
 * GET /api/department-head/academics/attendance-trends
 */
async function getAttendanceTrends(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get attendance records for the last 6 months
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        date: { gte: sixMonthsAgo },
        school_class: {
          class_subjects: {
            some: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      select: {
        date: true,
        status: true
      }
    });

    // Group by month dynamically
    const monthlyData = {};
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    // Generate the last 6 months dynamically
    const months = [];
    const currentDate = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentDate);
      d.setMonth(d.getMonth() - i);
      months.push(monthNames[d.getMonth()]);
    }
    
    attendanceRecords.forEach(record => {
      const recordDate = new Date(record.date);
      const monthName = monthNames[recordDate.getMonth()];
      if (!monthlyData[monthName]) {
        monthlyData[monthName] = { present: 0, total: 0 };
      }
      monthlyData[monthName].total++;
      if (record.status === 'PRESENT' || record.status === 'LATE') {
        monthlyData[monthName].present++;
      }
    });

    const trends = months.map(month => {
      const data = monthlyData[month] || { present: 0, total: 0 };
      const rate = data.total > 0 ? Math.round((data.present / data.total) * 100) : 0;
      return {
        month,
        rate
      };
    });

    res.json(trends);
  } catch (error) {
    logError('Error getting attendance trends:', error);
    res.status(500).json({ error: 'Failed to get attendance trends' });
  }
}

module.exports = {
  getDepartmentGrades,
  getGradeDistribution,
  getSubjectPerformance,
  getAttendanceTrends,
};
