const { emitNewNotifications } = require('../utils/notificationEvents');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function findAvailableClass(tx, { gradeLevel, stream, preferredClassId, academicYear }) {
  if (preferredClassId) {
    const schoolClass = await tx.schoolClass.findUnique({
      where: { class_id: Number(preferredClassId) },
      include: { _count: { select: { students: true } } },
    });
    if (!schoolClass) throw httpError(404, 'The selected class does not exist.');
    if (schoolClass._count.students >= schoolClass.capacity) throw httpError(409, 'The selected class is full. Choose another class.');
    return schoolClass;
  }

  const where = {};
  if (Number.isInteger(Number(gradeLevel))) where.grade_level = Number(gradeLevel);
  if (academicYear) where.academic_year = academicYear;

  const candidates = await tx.schoolClass.findMany({
    where,
    include: { _count: { select: { students: true } } },
    orderBy: [{ academic_year: 'desc' }, { class_id: 'asc' }],
  });
  const matchingStream = stream
    ? candidates.filter((item) => item.stream === stream || !item.stream)
    : candidates;
  return matchingStream.find((item) =>
    item._count.students < item.capacity
  ) || null;
}

async function endActiveEnrollment(tx, studentId, reason, createdBy) {
  await tx.studentEnrollmentHistory.updateMany({
    where: { student_id: studentId, status: 'ACTIVE' },
    data: { status: 'ENDED', reason, end_date: new Date(), created_by: createdBy || null },
  });
}

// In-process fallback mutex per class_id for mock transactions without PostgreSQL $queryRaw.
const classLocks = new Map();

async function withClassLock(tx, classId, fn) {
  const id = Number(classId);
  if (typeof tx?.$queryRaw === 'function') {
    await tx.$queryRaw`SELECT class_id FROM classes WHERE class_id = ${id} FOR UPDATE`;
    return fn();
  }
  const prev = classLocks.get(id) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => { release = resolve; });
  classLocks.set(id, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (classLocks.get(id) === next) classLocks.delete(id);
  }
}

async function assignStudentToClass(tx, {
  studentId,
  classId,
  gradeLevel,
  stream,
  academicYear,
  createdBy,
  reason = 'Enrollment',
}) {
  const schoolClass = await findAvailableClass(tx, {
    gradeLevel,
    stream,
    preferredClassId: classId,
    academicYear,
  });
  if (!schoolClass) throw httpError(409, 'No class has capacity. Choose another class or leave the student unassigned.');

  return withClassLock(tx, schoolClass.class_id, async () => {
    const freshClass = await tx.schoolClass.findUnique({
      where: { class_id: schoolClass.class_id },
      include: { _count: { select: { students: true } } },
    });
    if (!freshClass) throw httpError(404, 'The selected class does not exist.');
    if (freshClass._count.students >= freshClass.capacity) {
      throw httpError(409, 'The selected class is full. Choose another class.');
    }

    await endActiveEnrollment(tx, studentId, reason, createdBy);
    await tx.student.update({
      where: { student_id: studentId },
      data: { current_class_id: freshClass.class_id, grade_level: gradeLevel || freshClass.grade_level || null },
    });
    const history = await tx.studentEnrollmentHistory.create({
      data: {
        student_id: studentId,
        class_id: freshClass.class_id,
        status: 'ACTIVE',
        reason,
        start_date: new Date(),
        created_by: createdBy || null,
      },
    });
    return {
      ...history,
      school_class: {
        class_id: freshClass.class_id,
        class_name: freshClass.class_name,
        grade_level: freshClass.grade_level,
        stream: freshClass.stream || null,
      },
    };
  });
}

async function unassignStudent(tx, { studentId, reason, createdBy }) {
  await endActiveEnrollment(tx, studentId, reason, createdBy);
  await tx.student.update({
    where: { student_id: studentId },
    data: { current_class_id: null },
  });
  await tx.studentEnrollmentHistory.create({
    data: {
      student_id: studentId,
      class_id: null,
      status: 'UNASSIGNED',
      reason,
      start_date: new Date(),
      created_by: createdBy || null,
    },
  });
}

async function enrollApprovedStudent(tx, { application, studentId, createdBy, io }) {
  const existing = await tx.student.findUnique({
    where: { student_id: studentId },
    select: { current_class_id: true, grade_level: true },
  });
  let enrolled = null;
  if (existing?.current_class_id) {
    const currentClass = await tx.schoolClass.findUnique({
      where: { class_id: existing.current_class_id },
      include: { _count: { select: { students: true } } },
    });
    if (currentClass && currentClass._count.students < currentClass.capacity) {
      await endActiveEnrollment(tx, studentId, 'Admission approved', createdBy);
      const history = await tx.studentEnrollmentHistory.create({
        data: { student_id: studentId, class_id: currentClass.class_id, status: 'ACTIVE', reason: 'Admission approved', created_by: createdBy || null },
      });
      enrolled = {
        ...history,
        school_class: {
          class_id: currentClass.class_id,
          class_name: currentClass.class_name,
          grade_level: currentClass.grade_level,
          stream: currentClass.stream || null,
        },
      };
    }
  }

  if (!enrolled) {
    const admissionYear = await tx.academicYear.findFirst({ where: { is_current: true }, select: { year_name: true } });
    const candidate = await findAvailableClass(tx, {
      gradeLevel: application.student?.grade_level || null,
      stream: null,
      academicYear: admissionYear?.year_name,
    });
    if (!candidate) {
      await tx.student.update({ where: { student_id: studentId }, data: { current_class_id: null } });
      await tx.studentEnrollmentHistory.create({
        data: { student_id: studentId, class_id: null, status: 'UNASSIGNED', reason: 'Admission approved; no class had capacity', created_by: createdBy || null },
      });
      const registrars = await tx.user.findMany({ where: { role: 'REGISTRAR', is_active: true }, select: { user_id: true } });
      if (registrars.length) {
        await tx.notification.createMany({
          data: registrars.map((user) => ({
            user_id: user.user_id,
            type: 'SYSTEM',
            title: 'Student requires class assignment',
            content: `An approved student is unassigned because no class has capacity.`,
            metadata: { kind: 'UNASSIGNED_STUDENT', student_id: studentId },
            link_url: `/registeral?tab=admissions&highlight=${studentId}`,
          })),
        });
        emitNewNotifications(io, registrars.map((user) => user.user_id));
      }
      return { classId: null, unassigned: true, assignedClass: null };
    }
    enrolled = await assignStudentToClass(tx, {
      studentId,
      classId: candidate.class_id,
      gradeLevel: existing?.grade_level,
      createdBy,
      reason: 'Admission approved',
    });
  }
  return {
    classId: enrolled.class_id,
    unassigned: false,
    assignedClass: enrolled.school_class || null,
  };
}

module.exports = {
  assignStudentToClass,
  enrollApprovedStudent,
  findAvailableClass,
  unassignStudent,
};
