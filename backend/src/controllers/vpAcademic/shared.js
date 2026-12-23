const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma');
const { sendCredentialsEmail, isEmailConfigured } = require('../../config/mailer');
const { generateEmployeeId } = require('../../utils/employeeId');
const { logError } = require('../../utils/safeLog');
const { notifyAudience } = require('../../utils/schoolCommunications');
const {
  ALLOWED_GENDERS,
  generateStrongPassword,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  normalizeTrimmedString,
  normalizeNamePart,
  validateSplitName,
  buildFullName,
  validatePhone,
  validateStaffBase,
  validateEmail,
  validatePassword,
} = require('../../utils/principalValidators');


/**
 * Normalize the active AcademicYear record into 2 explicit terms matching Principal settings.
 */
function buildNormalizedTerms(yearRow) {
  const startIso = yearRow?.start_date ? yearRow.start_date.toISOString().split('T')[0] : `${new Date().getFullYear()}-09-01`;
  const endIso = yearRow?.end_date ? yearRow.end_date.toISOString().split('T')[0] : `${new Date().getFullYear() + 1}-06-30`;
  const rawTerms = Array.isArray(yearRow?.terms)
    ? yearRow.terms
    : (typeof yearRow?.terms === 'string' ? (() => { try { return JSON.parse(yearRow.terms); } catch { return []; } })() : []);

  const defaultMidEnd = `${new Date(startIso).getFullYear() + 1}-01-20`;
  const defaultTerm2Start = `${new Date(startIso).getFullYear() + 1}-02-02`;
  const t1 = rawTerms.find((t) => Number(t?.term_number) === 1) || rawTerms[0] || {};
  const t2 = rawTerms.find((t) => Number(t?.term_number) === 2) || rawTerms[1] || {};

  return [
    {
      term_number: 1,
      name: t1.name || 'Term 1 (Semester 1)',
      start_date: (t1.start_date || startIso).split('T')[0],
      end_date: (t1.end_date || defaultMidEnd).split('T')[0],
      exam_start_date: (t1.exam_start_date || t1.end_date || defaultMidEnd).split('T')[0],
      exam_end_date: (t1.exam_end_date || t1.end_date || defaultMidEnd).split('T')[0],
      break_periods: t1.break_periods || '',
    },
    {
      term_number: 2,
      name: t2.name || 'Term 2 (Semester 2)',
      start_date: (t2.start_date || defaultTerm2Start).split('T')[0],
      end_date: (t2.end_date || endIso).split('T')[0],
      exam_start_date: (t2.exam_start_date || t2.end_date || endIso).split('T')[0],
      exam_end_date: (t2.exam_end_date || t2.end_date || endIso).split('T')[0],
      break_periods: t2.break_periods || '',
    },
  ];
}


function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}


function minutesToHHMM(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}


/**
 * VP ACADEMIC CONTROLLER
 * Comprehensive controller for VP Academic operations
 * Focus: Curriculum, timetable, teachers, students, examinations, academic monitoring
 */

// Helper function to get VP academic ID (with or without authentication)
async function getVPAcademicId(req) {
  // If authenticated, use the authenticated VP academic ID
  if (req.user_id) {
    return req.user_id;
  }
  
  // For development without authentication, use the first VP academic in the database
  const vpAcademic = await prisma.vPAcademic.findFirst({
    where: { user: { role: 'VP_ACADEMIC' } },
    include: { user: true }
  });
  
  if (!vpAcademic) {
    throw new Error('No VP academic found in database');
  }
  
  return vpAcademic.user_id;
}


/**
 * Check if two time windows [startMinA, startMinA + durA) and [startMinB, startMinB + durB) overlap.
 */
function examTimesOverlap(startA, durA, startB, durB) {
  if (startA === null || startB === null) return true;
  return startA < startB + durB && startB < startA + durA;
}


function getExamTimeMinutes(examTime) {
  if (!examTime) return 9 * 60;
  const d = new Date(examTime);
  if (Number.isNaN(d.getTime())) return 9 * 60;
  return d.getHours() * 60 + d.getMinutes();
}


/**
 * Detect class, room, or invigilator overlap on the same exam date.
 */
async function checkExamConflicts({ classId, className, parsedDate, startMin, duration, cleanRoom, invigilatorIds, excludeExamId = null }) {
  const sameDayExams = await prisma.exam.findMany({
    where: {
      exam_date: parsedDate,
      ...(excludeExamId ? { exam_id: { not: excludeExamId } } : {})
    },
    include: { class_subject: { include: { school_class: true, subject: true } }, exam_invigilators: true }
  });

  for (const existing of sameDayExams) {
    const exStartMin = getExamTimeMinutes(existing.exam_time);
    if (!examTimesOverlap(startMin, duration, exStartMin, existing.duration_minutes)) continue;

    if (classId && existing.class_subject.class_id === classId) {
      return `Schedule conflict: ${className || existing.class_subject.school_class.class_name} already has "${existing.title}" at an overlapping time on ${parsedDate.toISOString().split('T')[0]}.`;
    }
    if (cleanRoom && existing.room && existing.room.toLowerCase() === cleanRoom.toLowerCase()) {
      return `Room conflict: "${cleanRoom}" is already booked for "${existing.title}" at an overlapping time.`;
    }
    if (Array.isArray(invigilatorIds) && invigilatorIds.length > 0) {
      const normalizedIds = invigilatorIds.map(Number);
      const conflictTeacher = existing.exam_invigilators.find((inv) =>
        normalizedIds.includes(inv.teacher_id)
      );
      if (conflictTeacher) {
        return `Invigilator conflict: selected teacher is already assigned to "${existing.title}" at an overlapping time.`;
      }
    }
  }
  return null;
}


/**
 * Collect normalized score entries (0-100%) from student marks,
 * assignment grades, and exam results.
 */
async function collectScoreEntries() {
  const entries = [];

  const marks = await prisma.studentMark.findMany({
    include: {
      student: { include: { current_class: true } },
      class_subject: {
        include: {
          subject: true,
          school_class: true
        }
      }
    }
  });
  marks.forEach((m) => {
    entries.push({
      className:
        m.class_subject?.school_class?.class_name ||
        m.student?.current_class?.class_name ||
        'Unassigned',
      subjectName: m.class_subject?.subject?.subject_name || 'Unknown',
      score: Number(m.score),
      studentId: m.student_id
    });
  });

  const grades = await prisma.grade.findMany({
    include: {
      submission: {
        include: {
          student: { include: { current_class: true } },
          assignment: {
            include: {
              class_subject: {
                include: {
                  subject: true,
                  school_class: true
                }
              }
            }
          }
        }
      }
    }
  });
  grades.forEach((g) => {
    const maxScore = Number(g.submission?.assignment?.max_score) || 0;
    const rawScore = Number(g.score);
    const pct = maxScore > 0 ? (rawScore / maxScore) * 100 : rawScore;
    entries.push({
      className:
        g.submission?.assignment?.class_subject?.school_class?.class_name ||
        g.submission?.student?.current_class?.class_name ||
        'Unassigned',
      subjectName:
        g.submission?.assignment?.class_subject?.subject?.subject_name || 'Unknown',
      score: pct,
      studentId: g.submission?.student_id ?? g.submission?.student?.student_id
    });
  });

  const examResults = await prisma.examResult.findMany({
    include: {
      student: { include: { current_class: true } },
      exam: {
        include: {
          class_subject: {
            include: {
              subject: true,
              school_class: true
            }
          }
        }
      }
    }
  });
  examResults.forEach((r) => {
    const maxScore = Number(r.exam?.total_marks) || 0;
    const rawScore = Number(r.score);
    const pct = maxScore > 0 ? (rawScore / maxScore) * 100 : rawScore;
    entries.push({
      className:
        r.exam?.class_subject?.school_class?.class_name ||
        r.student?.current_class?.class_name ||
        'Unassigned',
      subjectName: r.exam?.class_subject?.subject?.subject_name || 'Unknown',
      score: pct,
      studentId: r.student_id
    });
  });

  return entries;
}

module.exports = {
  bcrypt,
  prisma,
  sendCredentialsEmail,
  isEmailConfigured,
  generateEmployeeId,
  logError,
  notifyAudience,
  ALLOWED_GENDERS,
  generateStrongPassword,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  normalizeTrimmedString,
  normalizeNamePart,
  validateSplitName,
  buildFullName,
  validatePhone,
  validateStaffBase,
  validateEmail,
  validatePassword,
  buildNormalizedTerms,
  parseTimeToMinutes,
  minutesToHHMM,
  getVPAcademicId,
  examTimesOverlap,
  getExamTimeMinutes,
  checkExamConflicts,
  collectScoreEntries,
};
