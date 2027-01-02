const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const auditLog = require('../src/utils/auditLog');

const originalWriteAuditLog = auditLog.writeAuditLog;
auditLog.writeAuditLog = async () => {};
const admissionController = require('../src/controllers/admissionController');
auditLog.writeAuditLog = originalWriteAuditLog;

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeReq(role) {
  return {
    user: { role, user_id: 17 },
    params: { documentId: '23' },
    body: {},
  };
}

describe('Admission document verification roles', () => {
  it('returns 403 for Registrar without updating the document', async () => {
    const originalTransaction = prisma.$transaction;
    let transactionCalled = false;
    prisma.$transaction = async () => {
      transactionCalled = true;
      throw new Error('Registrar verification must not start a transaction.');
    };

    try {
      const response = mockRes();
      await admissionController.verifyDocument(makeReq('REGISTRAR'), response);
      assert.equal(response.statusCode, 403);
      assert.equal(transactionCalled, false);
    } finally {
      prisma.$transaction = originalTransaction;
    }
  });

  it('allows the Principal to verify a document', async () => {
    const originalTransaction = prisma.$transaction;
    prisma.$transaction = async (operation) => operation({
      studentDocument: {
        update: async ({ where, data }) => ({
          document_id: where.document_id,
          application_id: null,
          document_type: 'BIRTH_CERTIFICATE',
          ...data,
        }),
      },
    });

    try {
      const response = mockRes();
      await admissionController.verifyDocument(makeReq('PRINCIPAL'), response);
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.verification_status, 'VERIFIED');
      assert.equal(response.body.data.verified_by, 17);
    } finally {
      prisma.$transaction = originalTransaction;
    }
  });
});
