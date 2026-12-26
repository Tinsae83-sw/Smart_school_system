const test = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const leaveController = require('../src/controllers/leaveController');
const principalWelfare = require('../src/controllers/principal/welfare');
const vpAdminStaff = require('../src/controllers/vpAdmin/staff');
const notificationService = require('../src/services/notificationService');

function createRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    set(key, value) {
      this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function futureDateStr(daysFromNow) {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

test('submitLeaveRequest enforces roles, dates, and overlap rules', async () => {
  const origFindFirst = prisma.staffLeaveRequest.findFirst;
  const origCreate = prisma.staffLeaveRequest.create;
  const origUserFindMany = prisma.user.findMany;
  const origDispatch = notificationService.dispatchNotification;

  try {
    // Disallowed role
    const forbiddenRes = createRes();
    await leaveController.submitLeaveRequest(
      {
        user: { user_id: 5, role: 'STUDENT' },
        body: { leave_type: 'ANNUAL', start_date: futureDateStr(1), end_date: futureDateStr(2), reason: 'Vacation' },
      },
      forbiddenRes
    );
    assert.equal(forbiddenRes.statusCode, 403);

    // Past start date
    const pastRes = createRes();
    await leaveController.submitLeaveRequest(
      {
        user: { user_id: 5, role: 'TEACHER' },
        body: { leave_type: 'ANNUAL', start_date: futureDateStr(-1), end_date: futureDateStr(2), reason: 'Past date' },
      },
      pastRes
    );
    assert.equal(pastRes.statusCode, 400);
    assert.match(pastRes.body.error, /past/i);

    // End before start
    const orderRes = createRes();
    await leaveController.submitLeaveRequest(
      {
        user: { user_id: 5, role: 'TEACHER' },
        body: { leave_type: 'SICK', start_date: futureDateStr(5), end_date: futureDateStr(3), reason: 'Sick leave' },
      },
      orderRes
    );
    assert.equal(orderRes.statusCode, 400);
    assert.match(orderRes.body.error, /before start/i);

    // Overlapping leave
    prisma.staffLeaveRequest.findFirst = async () => ({ leave_id: 99, status: 'PENDING' });
    const overlapRes = createRes();
    await leaveController.submitLeaveRequest(
      {
        user: { user_id: 5, role: 'TEACHER' },
        body: { leave_type: 'ANNUAL', start_date: futureDateStr(2), end_date: futureDateStr(4), reason: 'Overlap test' },
      },
      overlapRes
    );
    assert.equal(overlapRes.statusCode, 409);

    // Valid submission creates PENDING with server-calculated total_days
    let createdData = null;
    prisma.staffLeaveRequest.findFirst = async () => null;
    prisma.staffLeaveRequest.create = async ({ data }) => {
      createdData = data;
      return { leave_id: 123, ...data };
    };
    prisma.user.findMany = async () => [{ user_id: 1 }];
    notificationService.dispatchNotification = async () => ({ delivered: 1 });

    const okRes = createRes();
    await leaveController.submitLeaveRequest(
      {
        user: { user_id: 5, role: 'DEPARTMENT_HEAD', full_name: 'Dept Head' },
        body: { leave_type: 'EMERGENCY', start_date: futureDateStr(2), end_date: futureDateStr(4), reason: 'Family emergency' },
      },
      okRes
    );
    assert.equal(okRes.statusCode, 201);
    assert.equal(createdData.status, 'PENDING');
    assert.equal(createdData.total_days, 3);
    assert.equal(createdData.user_id, 5);
  } finally {
    prisma.staffLeaveRequest.findFirst = origFindFirst;
    prisma.staffLeaveRequest.create = origCreate;
    prisma.user.findMany = origUserFindMany;
    notificationService.dispatchNotification = origDispatch;
  }
});

test('cancelMyLeaveRequest enforces ownership and PENDING status', async () => {
  const origFindUnique = prisma.staffLeaveRequest.findUnique;
  const origUpdate = prisma.staffLeaveRequest.update;

  try {
    prisma.staffLeaveRequest.findUnique = async () => ({ leave_id: 10, user_id: 99, status: 'PENDING' });
    const otherRes = createRes();
    await leaveController.cancelMyLeaveRequest(
      { user: { user_id: 5 }, params: { id: '10' } },
      otherRes
    );
    assert.equal(otherRes.statusCode, 403);

    prisma.staffLeaveRequest.findUnique = async () => ({ leave_id: 10, user_id: 5, status: 'APPROVED' });
    const approvedRes = createRes();
    await leaveController.cancelMyLeaveRequest(
      { user: { user_id: 5 }, params: { id: '10' } },
      approvedRes
    );
    assert.equal(approvedRes.statusCode, 400);

    prisma.staffLeaveRequest.findUnique = async () => ({ leave_id: 10, user_id: 5, status: 'PENDING' });
    prisma.staffLeaveRequest.update = async ({ data }) => ({ leave_id: 10, user_id: 5, ...data });
    const okRes = createRes();
    await leaveController.cancelMyLeaveRequest(
      { user: { user_id: 5 }, params: { id: '10' } },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.status, 'CANCELLED');
  } finally {
    prisma.staffLeaveRequest.findUnique = origFindUnique;
    prisma.staffLeaveRequest.update = origUpdate;
  }
});

test('principal approveStaffLeave prevents self-approval and notifies requester', async () => {
  const origFindUnique = prisma.staffLeaveRequest.findUnique;
  const origUpdate = prisma.staffLeaveRequest.update;
  const origAudit = prisma.auditLog.create;
  const origDispatch = notificationService.dispatchNotification;

  try {
    prisma.staffLeaveRequest.findUnique = async () => ({
      leave_id: 12,
      user_id: 1,
      leave_type: 'ANNUAL',
      total_days: 2,
      status: 'PENDING',
    });
    const selfRes = createRes();
    await principalWelfare.approveStaffLeave(
      { user: { user_id: 1, role: 'PRINCIPAL' }, params: { id: '12' }, body: { approval: true } },
      selfRes
    );
    assert.equal(selfRes.statusCode, 403);

    let notifiedRecipient = null;
    prisma.staffLeaveRequest.findUnique = async () => ({
      leave_id: 12,
      user_id: 5,
      leave_type: 'ANNUAL',
      total_days: 2,
      status: 'PENDING',
    });
    prisma.staffLeaveRequest.update = async ({ data }) => ({ leave_id: 12, user_id: 5, ...data });
    prisma.auditLog.create = async () => ({});
    notificationService.dispatchNotification = async (payload) => {
      notifiedRecipient = payload.recipients[0].userId;
      return { delivered: 1 };
    };

    const rejectNoReason = createRes();
    await principalWelfare.approveStaffLeave(
      { user: { user_id: 1, role: 'PRINCIPAL' }, params: { id: '12' }, body: { approval: false, rejection_reason: '' } },
      rejectNoReason
    );
    assert.equal(rejectNoReason.statusCode, 400);

    const okRes = createRes();
    await principalWelfare.approveStaffLeave(
      { user_id: 1, user: { user_id: 1, role: 'PRINCIPAL' }, params: { id: '12' }, body: { approval: false, rejection_reason: 'Peak exam week' } },
      okRes
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.leaveRequest.status, 'REJECTED');
    assert.equal(notifiedRecipient, 5);
  } finally {
    prisma.staffLeaveRequest.findUnique = origFindUnique;
    prisma.staffLeaveRequest.update = origUpdate;
    prisma.auditLog.create = origAudit;
    notificationService.dispatchNotification = origDispatch;
  }
});

test('vpAdmin leave decisions are restricted to non-academic staff only', async () => {
  const origFindUnique = prisma.staffLeaveRequest.findUnique;
  const origUserFindUnique = prisma.user.findUnique;
  const origUpdate = prisma.staffLeaveRequest.update;
  const origDispatch = notificationService.dispatchNotification;

  try {
    // Academic staff (TEACHER, no staff_id) => 403
    prisma.staffLeaveRequest.findUnique = async () => ({
      leave_id: 21,
      user_id: 5,
      staff_id: null,
      leave_type: 'SICK',
      total_days: 1,
      status: 'PENDING',
    });
    prisma.user.findUnique = async () => ({ role: 'TEACHER' });
    const academicRes = createRes();
    await vpAdminStaff.approveLeaveRequest(
      { user: { user_id: 3, role: 'VP_ADMINISTRATION' }, params: { id: '21' }, body: {} },
      academicRes
    );
    assert.equal(academicRes.statusCode, 403);

    // Non-academic staff (staff_id present) => allowed
    let notified = false;
    prisma.staffLeaveRequest.findUnique = async () => ({
      leave_id: 22,
      user_id: 8,
      staff_id: 4,
      leave_type: 'ANNUAL',
      total_days: 2,
      status: 'PENDING',
    });
    prisma.staffLeaveRequest.update = async ({ data }) => ({ leave_id: 22, user_id: 8, ...data });
    notificationService.dispatchNotification = async () => {
      notified = true;
      return { delivered: 1 };
    };
    const nonAcademicRes = createRes();
    await vpAdminStaff.approveLeaveRequest(
      { user: { user_id: 3, role: 'VP_ADMINISTRATION' }, params: { id: '22' }, body: {} },
      nonAcademicRes
    );
    assert.equal(nonAcademicRes.statusCode, 200);
    assert.equal(nonAcademicRes.body.status, 'APPROVED');
    assert.equal(notified, true);
  } finally {
    prisma.staffLeaveRequest.findUnique = origFindUnique;
    prisma.user.findUnique = origUserFindUnique;
    prisma.staffLeaveRequest.update = origUpdate;
    notificationService.dispatchNotification = origDispatch;
  }
});
