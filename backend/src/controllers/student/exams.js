const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');



/**
 * Get Student Exam Schedule
 * GET /api/student/exams/schedule
 */
async function getStudentExamSchedule(req, res) {
  try {
    const studentId = await getStudentId(req);
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const exams = await prisma.exam.findMany({
      where: {
        class_subject: {
          class_id: student.current_class_id
        }
      },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true,
            teacher: { include: { user: true } }
          }
        }
      },
      orderBy: { exam_date: 'asc' }
    });

    res.json(exams.map(exam => ({
      exam_id: exam.exam_id,
      title: exam.title,
      type: exam.exam_type,
      subject_name: exam.class_subject?.subject?.subject_name || 'General',
      subject_code: exam.class_subject?.subject?.subject_code || '',
      class_name: exam.class_subject?.school_class?.class_name || '',
      teacher_name: exam.class_subject?.teacher?.user?.full_name || '',
      exam_date: exam.exam_date,
      exam_time: exam.exam_time,
      duration_minutes: exam.duration_minutes,
      total_marks: parseFloat(exam.total_marks || 100),
      room: exam.room || 'Main Hall',
      status: exam.status,
      coordinator: exam.coordinator || ''
    })));
  } catch (error) {
    logError('Error fetching exam schedule:', error);
    res.status(500).json({ error: 'Failed to fetch exam schedule' });
  }
}


/**
 * Get Student Exam Results
 * GET /api/student/exams/results
 */
async function getStudentExamResults(req, res) {
  try {
    const studentId = await getStudentId(req);

    // 1. Fetch official ExamResults
    const examResults = await prisma.examResult.findMany({
      where: { student_id: studentId },
      include: {
        exam: {
          include: {
            class_subject: {
              include: {
                subject: true,
                school_class: true,
                teacher: { include: { user: true } }
              }
            }
          }
        }
      },
      orderBy: { graded_at: 'desc' }
    });

    // 2. Fetch marks with type FINAL, MID, or TEST from student_marks
    const examMarks = await prisma.studentMark.findMany({
      where: { student_id: studentId, type: { in: ['FINAL', 'MID', 'TEST'] } },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true,
            teacher: { include: { user: true } }
          }
        }
      },
      orderBy: { graded_at: 'desc' }
    });

    const formattedExamResults = examResults.map(r => {
      const score = parseFloat(r.score);
      const totalMarks = r.exam?.total_marks ? parseFloat(r.exam.total_marks) : 100;
      const percentage = totalMarks > 0 ? parseFloat(((score / totalMarks) * 100).toFixed(1)) : score;
      return {
        result_id: `exam_${r.result_id}`,
        title: r.exam?.title || 'Exam',
        type: r.exam?.exam_type || 'EXAM',
        subject_name: r.exam?.class_subject?.subject?.subject_name || 'Subject',
        subject_code: r.exam?.class_subject?.subject?.subject_code || '',
        class_name: r.exam?.class_subject?.school_class?.class_name || '',
        teacher_name: r.exam?.class_subject?.teacher?.user?.full_name || 'Teacher',
        score,
        max_score: totalMarks,
        percentage,
        letter_grade: r.letter_grade || (percentage >= 90 ? 'A' : percentage >= 80 ? 'B' : percentage >= 70 ? 'C' : percentage >= 60 ? 'D' : 'F'),
        remarks: r.remarks || '',
        graded_at: r.graded_at,
        source: 'EXAM_RESULT'
      };
    });

    const formattedMarks = examMarks.map(m => {
      const score = parseFloat(m.score);
      const maxScore = m.max_score ? parseFloat(m.max_score) : 100;
      const percentage = maxScore > 0 ? parseFloat(((score / maxScore) * 100).toFixed(1)) : score;
      return {
        result_id: `mark_${m.mark_id}`,
        title: `${m.type} Examination`,
        type: m.type,
        subject_name: m.class_subject?.subject?.subject_name || 'Subject',
        subject_code: m.class_subject?.subject?.subject_code || '',
        class_name: m.class_subject?.school_class?.class_name || '',
        teacher_name: m.class_subject?.teacher?.user?.full_name || 'Teacher',
        score,
        max_score: maxScore,
        percentage,
        letter_grade: m.letter_grade || (percentage >= 90 ? 'A' : percentage >= 80 ? 'B' : percentage >= 70 ? 'C' : percentage >= 60 ? 'D' : 'F'),
        remarks: m.remarks || '',
        term: m.term,
        academic_year: m.academic_year,
        graded_at: m.graded_at,
        source: 'STUDENT_MARK'
      };
    });

    // Merge without exact duplicates
    const combined = [...formattedExamResults, ...formattedMarks];
    res.json(combined);
  } catch (error) {
    logError('Error fetching exam results:', error);
    res.status(500).json({ error: 'Failed to fetch exam results' });
  }
}

module.exports = {
  getStudentExamSchedule,
  getStudentExamResults,
};
