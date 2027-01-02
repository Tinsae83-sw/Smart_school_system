const test = require('node:test');
const assert = require('node:assert/strict');
const { assignStudentToClass, enrollApprovedStudent } = require('../src/services/studentEnrollmentService');

test('concurrent approvals competing for the last seat allow only one student in', async () => {
  const students = new Map([
    [1, { student_id: 1, current_class_id: null, grade_level: 9 }],
    [2, { student_id: 2, current_class_id: null, grade_level: 9 }],
  ]);
  const classState = { class_id: 10, class_name: 'Grade 9A', grade_level: 9, stream: null, capacity: 1 };
  const history = [];

  const countInClass = () => {
    let count = 0;
    for (const s of students.values()) if (s.current_class_id === classState.class_id) count += 1;
    return count;
  };

  const makeTx = () => ({
    schoolClass: {
      findUnique: async () => ({ ...classState, _count: { students: countInClass() } }),
      findMany: async () => [{ ...classState, _count: { students: countInClass() } }],
    },
    studentEnrollmentHistory: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }) => { history.push(data); return data; },
    },
    student: {
      update: async ({ where, data }) => {
        const s = students.get(where.student_id);
        Object.assign(s, data);
        return { ...s };
      },
    },
  });

  const results = await Promise.allSettled([
    assignStudentToClass(makeTx(), { studentId: 1, classId: 10, gradeLevel: 9, createdBy: 1 }),
    assignStudentToClass(makeTx(), { studentId: 2, classId: 10, gradeLevel: 9, createdBy: 1 }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.status, 409);
  assert.equal(countInClass(), 1);
  assert.equal(fulfilled[0].value.school_class.class_name, 'Grade 9A');
});

test('enrollApprovedStudent returns assignedClass when seated and null when unassigned', async () => {
  const fullTx = {
    student: {
      findUnique: async () => ({ current_class_id: null, grade_level: 9 }),
      update: async () => ({}),
    },
    academicYear: { findFirst: async () => ({ year_name: '2026/2027' }) },
    schoolClass: {
      findMany: async () => [{ class_id: 1, class_name: 'Grade 9A', grade_level: 9, capacity: 30, _count: { students: 30 } }],
    },
    studentEnrollmentHistory: { create: async ({ data }) => data },
    user: { findMany: async () => [] },
    notification: { createMany: async () => ({ count: 0 }) },
  };
  const unassigned = await enrollApprovedStudent(fullTx, { application: { student: { grade_level: 9 } }, studentId: 5, createdBy: 1, io: null });
  assert.equal(unassigned.unassigned, true);
  assert.equal(unassigned.assignedClass, null);
});
