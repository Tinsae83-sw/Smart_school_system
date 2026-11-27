const prisma = require('../config/prisma');
const {
  averageBySubject,
  averageOf,
  markToPercentage,
  toPercentage
} = require('../utils/scores');

const ATTENDANCE_MONTHS = 3;

/**
 * Everything a student was graded on, as percentages: marked assignments,
 * teacher marks (quiz, mid, final...) and results of approved exams.
 * The attendance mark is left out because it does not measure school work.
 */
async function getGradedWork(studentId) {
  const bySubject = { include: { subject: { select: { subject_name: true } } } };
  const [grades, marks, examResults] = await Promise.all([
    prisma.grade.findMany({
      where: { submission: { student_id: studentId } },
      include: { submission: { include: { assignment: { include: { class_subject: bySubject } } } } }
    }),
    prisma.studentMark.findMany({
      where: { student_id: studentId, type: { not: 'ATTENDANCE' } },
      include: { class_subject: bySubject }
    }),
    prisma.examResult.findMany({
      where: { student_id: studentId, exam: { status: { in: ['APPROVED', 'COMPLETED'] } } },
      include: { exam: { include: { class_subject: bySubject } } }
    })
  ]);

  return [
    ...grades.map(({ score, graded_at, submission: { assignment } }) => ({
      kind: 'ASSIGNMENT',
      title: assignment.title,
      subject: assignment.class_subject.subject.subject_name,
      percent: toPercentage(score, assignment.max_score),
      date: graded_at
    })),
    ...marks.map((mark) => ({
      kind: 'MARK',
      title: mark.type,
      subject: mark.class_subject.subject.subject_name,
      percent: markToPercentage(mark),
      date: mark.graded_at
    })),
    ...examResults.map(({ score, graded_at, exam }) => ({
      kind: 'EXAM',
      title: exam.title,
      subject: exam.class_subject.subject.subject_name,
      percent: toPercentage(score, exam.total_marks),
      date: graded_at
    }))
  ];
}

/** Subject averages and the overall average (each subject counts once), or null without grades. */
function summarizeWork(work) {
  const subjects = averageBySubject(work);
  return { subjects, average: averageOf(subjects.map((subject) => subject.average)) };
}

async function getRecentAttendance(studentId, months = ATTENDANCE_MONTHS) {
  const since = new Date();
  since.setMonth(since.getMonth() - months);
  return prisma.attendanceRecord.findMany({
    where: { student_id: studentId, date: { gte: since } },
    orderBy: { date: 'desc' }
  });
}

/** Share of days marked present, or null when no attendance was taken. */
function attendanceRateOf(records) {
  if (records.length === 0) return null;
  return (records.filter((record) => record.status === 'PRESENT').length / records.length) * 100;
}

module.exports = {
  attendanceRateOf,
  getGradedWork,
  getRecentAttendance,
  summarizeWork
};
