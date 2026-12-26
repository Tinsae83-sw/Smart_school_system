const prisma = require('../config/prisma');
const { writeAuditLog } = require('../utils/auditLog');
const { getSetting } = require('../utils/systemSettings');
const notificationService = require('./notificationService');

const COMPONENT_MAXIMUMS = Object.freeze({
  QUIZ: 10,
  TEST: 10,
  ASSIGNMENT: 20,
  MID: 30,
  FINAL: 50,
});
const COMPONENT_TYPES = Object.keys(COMPONENT_MAXIMUMS);

function serviceError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

function calculateSemesterFinalMark(marks, weights) {
  const missing = COMPONENT_TYPES.filter((type) => marks[type] === undefined || marks[type] === null || marks[type] === '');
  if (missing.length) {
    return { complete: false, missing };
  }

  const components = {};
  let result = 0;
  for (const type of COMPONENT_TYPES) {
    const score = Number(marks[type]);
    const maximum = COMPONENT_MAXIMUMS[type];
    if (!Number.isFinite(score) || score < 0 || score > maximum) {
      throw serviceError(400, `${type} score must be between 0 and ${maximum}.`);
    }

    const normalized = (score / maximum) * 100;
    const weight = weights[type];
    components[type] = {
      score,
      maximum,
      normalized,
      weight,
      weighted_mark: normalized * (weight / 100),
    };
    result += components[type].weighted_mark;
  }

  return { complete: true, result, components };
}

function calculateAnnualSubjectMark(semesterOne, semesterTwo, semesterWeights) {
  const result = semesterOne * (semesterWeights.semester_1 / 100) +
    semesterTwo * (semesterWeights.semester_2 / 100);
  return Number(result.toFixed(2));
}

async function submitSemesterFinalGrades({
  client = prisma,
  req,
  classSubjectId,
  semester,
  teacherId,
  actorId,
}) {
  if (![1, 2].includes(Number(semester))) {
    throw serviceError(400, 'Semester must be 1 or 2.');
  }
  const setting = await getSetting('promotion_policy');

  const result = await client.$transaction(async (tx) => {
    const classSubject = await tx.classSubject.findUnique({
      where: { class_subject_id: Number(classSubjectId) },
      include: {
        school_class: true,
        subject: true,
        teacher: { include: { user: { select: { full_name: true, is_active: true } } } },
      },
    });
    if (!classSubject || classSubject.teacher_id !== teacherId) {
      throw serviceError(403, 'You are not authorized to submit final grades for this subject.');
    }

    const departmentHead = await tx.departmentHead.findFirst({
      where: {
        department: classSubject.teacher.department,
        user: { is_active: true },
      },
      select: { user_id: true },
    });
    if (!departmentHead) {
      throw serviceError(409, 'No active Department Head is assigned to this teacher’s department.');
    }

    const students = await tx.student.findMany({
      where: { current_class_id: classSubject.class_id },
      select: { student_id: true },
      orderBy: { student_id: 'asc' },
    });
    if (!students.length) throw serviceError(409, 'There are no enrolled students in this class.');

    if (Number(semester) === 2) {
      const semesterOne = await tx.subjectFinalGrade.findMany({
        where: {
          student_id: { in: students.map((student) => student.student_id) },
          class_subject_id: classSubject.class_subject_id,
          academic_year: classSubject.school_class.academic_year,
          semester: 1,
        },
        orderBy: { version: 'desc' },
      });
      const latestByStudent = new Map();
      for (const grade of semesterOne) {
        if (!latestByStudent.has(grade.student_id)) latestByStudent.set(grade.student_id, grade);
      }
      const notApproved = students
        .filter((student) => latestByStudent.get(student.student_id)?.status !== 'APPROVED')
        .map((student) => student.student_id);
      if (notApproved.length) {
        throw serviceError(409, 'Semester 1 final grades must be approved before Semester 2 marks can be saved.', {
          student_ids: notApproved,
        });
      }
    }

    const marks = await tx.studentMark.findMany({
      where: {
        student_id: { in: students.map((student) => student.student_id) },
        class_subject_id: classSubject.class_subject_id,
        type: { in: COMPONENT_TYPES },
      },
      select: { student_id: true, type: true, score: true },
    });
    const marksByStudent = new Map();
    for (const mark of marks) {
      if (!marksByStudent.has(mark.student_id)) marksByStudent.set(mark.student_id, {});
      marksByStudent.get(mark.student_id)[mark.type] = Number(mark.score);
    }

    const computed = students.map((student) => {
      const calculation = calculateSemesterFinalMark(marksByStudent.get(student.student_id) || {}, setting.component_weights);
      return { studentId: student.student_id, calculation };
    });
    const incomplete = computed
      .filter(({ calculation }) => !calculation.complete)
      .map(({ studentId, calculation }) => ({ student_id: studentId, missing: calculation.missing }));
    if (incomplete.length) {
      throw serviceError(409, 'Final grades cannot be submitted while required components are missing.', incomplete);
    }

    const existing = await tx.subjectFinalGrade.findMany({
      where: {
        student_id: { in: students.map((student) => student.student_id) },
        class_subject_id: classSubject.class_subject_id,
        academic_year: classSubject.school_class.academic_year,
        semester: Number(semester),
      },
      orderBy: { version: 'desc' },
    });
    const latestByStudent = new Map();
    for (const grade of existing) {
      if (!latestByStudent.has(grade.student_id)) latestByStudent.set(grade.student_id, grade);
    }
    const pending = computed.filter(({ studentId }) => latestByStudent.get(studentId)?.status === 'SUBMITTED');
    if (pending.length) {
      throw serviceError(409, 'A final-grade submission is already pending review for one or more students.', {
        student_ids: pending.map(({ studentId }) => studentId),
      });
    }

    const saved = [];
    for (const item of computed) {
      const previous = latestByStudent.get(item.studentId);
      const snapshot = {
        component_weights: setting.component_weights,
        semester_weights: setting.semester_weights,
        components: item.calculation.components,
      };
      saved.push(await tx.subjectFinalGrade.create({
        data: {
          student_id: item.studentId,
          class_subject_id: classSubject.class_subject_id,
          academic_year: classSubject.school_class.academic_year,
          semester: Number(semester),
          version: (previous?.version || 0) + 1,
          component_snapshot: snapshot,
          result: item.calculation.result,
          status: 'SUBMITTED',
          submitted_by: actorId,
          submitted_at: new Date(),
        },
      }));
    }

    await writeAuditLog({
      client: tx,
      req,
      action: 'SUBJECT_FINAL_GRADES_SUBMITTED',
      targetType: 'ClassSubject',
      targetId: classSubject.class_subject_id,
      details: {
        academic_year: classSubject.school_class.academic_year,
        semester: Number(semester),
        count: saved.length,
      },
    });
    return { classSubject, departmentHead, grades: saved };
  }, { isolationLevel: 'Serializable' });

  await notificationService.dispatchNotification({
    event: 'SUBJECT_FINAL_GRADE_SUBMITTED',
    recipients: [{ userId: result.departmentHead.user_id }],
    actorId,
    data: {
      title: 'Subject final grades submitted for approval',
      content: `${result.classSubject.school_class.class_name} — ${result.classSubject.subject.subject_name}; semester ${semester}; ${result.grades.length} student records.`,
      summary: 'A teacher submitted subject final grades for review.',
      sendEmail: false,
      linkPath: '/department-head/grade-approvals',
      department: result.classSubject.teacher.department,
      metadata: {
        type: 'SUBJECT_FINAL_GRADE_APPROVAL',
        class_id: result.classSubject.class_id,
        class_name: result.classSubject.school_class.class_name,
        subject_name: result.classSubject.subject.subject_name,
        class_subject_id: result.classSubject.class_subject_id,
        teacher_id: teacherId,
        academic_year: result.classSubject.school_class.academic_year,
        semester: Number(semester),
        subject_final_grade_ids: result.grades.map((grade) => grade.subject_final_grade_id),
        student_count: result.grades.length,
        status: 'PENDING',
      },
    },
    dedupeKey: `subject-final-grade-submit-${result.classSubject.class_subject_id}-${result.classSubject.school_class.academic_year}-${semester}-${result.grades.map((grade) => grade.version).join('-')}`,
  });

  return result.grades;
}

module.exports = {
  COMPONENT_MAXIMUMS,
  COMPONENT_TYPES,
  calculateAnnualSubjectMark,
  calculateSemesterFinalMark,
  submitSemesterFinalGrades,
};
