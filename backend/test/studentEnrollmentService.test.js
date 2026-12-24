const test = require('node:test');
const assert = require('node:assert/strict');
const { findAvailableClass, assignStudentToClass } = require('../src/services/studentEnrollmentService');

test('shared enrollment rejects a full class and accepts capacity', async () => {
  const tx = {
    schoolClass: {
      findUnique: async () => ({
        class_id: 12,
        class_name: 'Grade 9A',
        grade_level: 9,
        capacity: 2,
        _count: { students: 2 },
      }),
    },
  };
  await assert.rejects(
    findAvailableClass(tx, { preferredClassId: 12 }),
    /selected class is full/i,
  );

  tx.schoolClass.findUnique = async () => ({
    class_id: 12,
    class_name: 'Grade 9A',
    grade_level: 9,
    capacity: 2,
    _count: { students: 1 },
  });
  tx.studentEnrollmentHistory = { updateMany: async () => ({ count: 0 }), create: async (args) => args.data };
  tx.student = { update: async (args) => args.data };
  const result = await assignStudentToClass(tx, { studentId: 5, classId: 12, gradeLevel: 9, createdBy: 1 });
  assert.equal(result.class_id, 12);
  assert.equal(result.status, 'ACTIVE');
});
