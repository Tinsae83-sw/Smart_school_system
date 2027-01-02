const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const admissionController = require('../src/controllers/admissionController');
const notificationService = require('../src/services/notificationService');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeReq(body) {
  return { body };
}

describe('Public missing-credentials report', () => {
  it('uses the same neutral response when no matching application and email exist', async () => {
    const originalFindMany = prisma.admissionApplication.findMany;
    const originalCreate = prisma.credentialDeliveryReport.create;
    let reportCreated = false;
    prisma.admissionApplication.findMany = async () => [];
    prisma.credentialDeliveryReport.create = async () => {
      reportCreated = true;
      throw new Error('Should not create a report without a match.');
    };

    try {
      const response = mockRes();
      await admissionController.reportMissingCredentials(
        makeReq({ reference: 'APP-2026-12345', email: 'unknown@example.org' }),
        response
      );
      assert.equal(response.statusCode, 202);
      assert.deepEqual(response.body, {
        success: true,
        message: 'If this matches our records, the Registrar has been notified.',
      });
      assert.equal(reportCreated, false);
    } finally {
      prisma.admissionApplication.findMany = originalFindMany;
      prisma.credentialDeliveryReport.create = originalCreate;
    }
  });

  it('does not attach a report to an ambiguous numeric reference and shared email', async () => {
    const originalFindMany = prisma.admissionApplication.findMany;
    const originalCreate = prisma.credentialDeliveryReport.create;
    let reportCreated = false;
    prisma.admissionApplication.findMany = async () => [24, 25].map((applicationId) => ({
      application_id: applicationId,
      application_number: `APP-2026-${applicationId}`,
      student: {
        student_number: null,
        user: { user_id: applicationId + 100, email: 'shared@example.org', role: 'STUDENT' },
        student_parents: [],
      },
    }));
    prisma.credentialDeliveryReport.create = async () => {
      reportCreated = true;
      throw new Error('Should not create a report for an ambiguous match.');
    };

    try {
      const response = mockRes();
      await admissionController.reportMissingCredentials(
        makeReq({ reference: '24', email: 'shared@example.org' }),
        response
      );
      assert.equal(response.statusCode, 202);
      assert.equal(reportCreated, false);
    } finally {
      prisma.admissionApplication.findMany = originalFindMany;
      prisma.credentialDeliveryReport.create = originalCreate;
    }
  });

  it('records a matching parent report and notifies active Registrars with a direct application/report link', async () => {
    const original = {
      applicationFindMany: prisma.admissionApplication.findMany,
      reportCreate: prisma.credentialDeliveryReport.create,
      userFindMany: prisma.user.findMany,
      dispatchNotification: notificationService.dispatchNotification,
    };
    const reportData = [];
    const notifications = [];
    prisma.admissionApplication.findMany = async () => [{
      application_id: 24,
      application_number: 'APP-2026-54321',
      student: {
        student_number: null,
        user: { user_id: 40, email: 'student@example.org', role: 'STUDENT' },
        student_parents: [{
          parent: { user: { user_id: 41, email: 'guardian@example.org', role: 'PARENT' } },
        }],
      },
    }];
    prisma.credentialDeliveryReport.create = async ({ data }) => {
      reportData.push(data);
      return { report_id: 91, reported_at: new Date('2026-04-15T10:00:00Z') };
    };
    prisma.user.findMany = async ({ where }) => {
      assert.deepEqual(where, { role: 'REGISTRAR', is_active: true });
      return [{ user_id: 7 }];
    };
    notificationService.dispatchNotification = async (payload) => {
      notifications.push(payload);
      return { delivered: 1 };
    };

    try {
      const response = mockRes();
      await admissionController.reportMissingCredentials(
        makeReq({ reference: 'APP-2026-54321', email: 'Guardian@Example.org' }),
        response
      );

      assert.equal(response.statusCode, 202);
      assert.equal(response.body.message, 'If this matches our records, the Registrar has been notified.');
      assert.deepEqual(reportData, [{
        application_id: 24,
        user_id: 41,
        recipient_role: 'PARENT',
        expected_email: 'guardian@example.org',
      }]);
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].event, 'LOGIN_DETAILS_NOT_RECEIVED');
      assert.equal(
        notifications[0].data.linkPath,
        '/registeral/applications?application=24&report=91'
      );
    } finally {
      prisma.admissionApplication.findMany = original.applicationFindMany;
      prisma.credentialDeliveryReport.create = original.reportCreate;
      prisma.user.findMany = original.userFindMany;
      notificationService.dispatchNotification = original.dispatchNotification;
    }
  });
});
