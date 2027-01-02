const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

function loadAssignmentsController(mockPrisma) {
  const sharedPath = require.resolve('../src/controllers/vpAcademic/shared');
  const controllerPath = require.resolve('../src/controllers/vpAcademic/assignments');
  const originalShared = require(sharedPath);
  const originalController = require.cache[controllerPath];

  require.cache[sharedPath] = {
    id: sharedPath,
    filename: sharedPath,
    loaded: true,
    exports: {
      ...originalShared,
      prisma: mockPrisma,
      getVPAcademicId: async (req) => req.user_id,
    },
  };
  delete require.cache[controllerPath];

  return {
    controller: require(controllerPath),
    restore() {
      require.cache[sharedPath] = {
        id: sharedPath,
        filename: sharedPath,
        loaded: true,
        exports: originalShared,
      };
      if (originalController) {
        require.cache[controllerPath] = originalController;
      } else {
        delete require.cache[controllerPath];
      }
    },
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

describe('course assignment rejection notifications', () => {
  it('notifies the requesting Department Head with an actionable link and also informs the proposed teacher', async () => {
    const sentNotifications = [];
    const auditEntries = [];
    const request = {
      request_id: 37,
      teacher_id: 12,
      requested_by: 84,
      requested_by_role: 'DEPARTMENT_HEAD',
      class_id: 5,
      subject_id: 9,
      credit_hour: 4,
      status: 'PENDING',
      teacher: {
        user: { user_id: 120, full_name: 'Proposed Teacher' },
      },
      subject: { subject_id: 9, subject_name: 'Mathematics' },
      school_class: { class_id: 5, class_name: 'Grade 8A' },
    };
    const mockPrisma = {
      courseAssignmentRequest: {
        findUnique: async () => request,
        update: async () => ({ ...request, status: 'REJECTED' }),
      },
      user: {
        findMany: async ({ where }) => where.user_id.in.map((user_id) => ({
          user_id,
          role: user_id === request.requested_by ? 'DEPARTMENT_HEAD' : 'TEACHER',
        })),
      },
      notification: {
        createMany: async ({ data }) => sentNotifications.push(...data),
      },
      auditLog: {
        create: async ({ data }) => auditEntries.push(data),
      },
    };
    const { controller, restore } = loadAssignmentsController(mockPrisma);

    try {
      const res = mockRes();
      await controller.rejectCourseAssignment({
        params: { id: String(request.request_id) },
        body: { reason: 'Qualification mismatch' },
        user_id: 901,
        ip: '127.0.0.1',
        app: { get: () => null },
      }, res);

      assert.equal(res.statusCode, 200);
      assert.deepEqual(sentNotifications.map(({ user_id }) => user_id), [84, 120]);

      const departmentHeadNotification = sentNotifications.find(({ user_id }) => user_id === 84);
      assert.match(departmentHeadNotification.title, /^Alternative teacher needed/);
      assert.equal(
        departmentHeadNotification.link_url,
        '/department-head/courses?reassign_request_id=37',
      );
      assert.match(departmentHeadNotification.content, /same slot/);
      assert.match(departmentHeadNotification.content, /Qualification mismatch/);
      assert.match(departmentHeadNotification.content, /አማራጭ መምህር/);

      const teacherNotification = sentNotifications.find(({ user_id }) => user_id === 120);
      assert.match(teacherNotification.title, /^Course assignment proposal rejected/);
      assert.match(teacherNotification.content, /You were not assigned/);
      assert.match(teacherNotification.content, /እርስዎ አልተመደቡም/);

      assert.equal(auditEntries[0].action, 'COURSE_ASSIGNMENT_REJECTED');
      assert.equal(auditEntries[0].details.request_id, request.request_id);
    } finally {
      restore();
    }
  });
});
