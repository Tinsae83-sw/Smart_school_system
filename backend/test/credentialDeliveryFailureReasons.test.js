const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const mailer = require('../src/config/mailer');

let sendError;
const originalSendCredentialsEmail = mailer.sendCredentialsEmail;
mailer.sendCredentialsEmail = async () => {
  throw sendError;
};
const credentialDeliveryService = require('../src/services/credentialDeliveryService');
mailer.sendCredentialsEmail = originalSendCredentialsEmail;

function makeError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function attemptWithError(error, approval = false) {
  const previousHost = process.env.SMTP_HOST;
  const previousUrl = process.env.SMTP_URL;
  const originalModel = prisma.credentialDelivery;
  const originalApprovalMailer = mailer.sendAdmissionApprovedEmail;
  const rows = [];
  process.env.SMTP_HOST = 'smtp.example.test';
  delete process.env.SMTP_URL;
  prisma.credentialDelivery = {
    create: async ({ data }) => {
      rows.push(data);
      return { delivery_id: rows.length, ...data, attempted_at: new Date() };
    },
  };
  sendError = error;
  if (approval) {
    mailer.sendAdmissionApprovedEmail = async () => {
      throw sendError;
    };
  }

  try {
    const result = approval
      ? await credentialDeliveryService.sendAndRecordAdmissionApprovalEmail({
          userId: 42,
          role: 'STUDENT',
          email: 'student@example.com',
          fullName: 'Test Student',
        })
      : await credentialDeliveryService.sendAndRecordCredentials({
          userId: 42,
          role: 'STUDENT',
          email: 'student@example.com',
          fullName: 'Test Student',
          password: 'Temporary!123',
        });
    return { result, rows };
  } finally {
    prisma.credentialDelivery = originalModel;
    mailer.sendAdmissionApprovedEmail = originalApprovalMailer;
    if (previousHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = previousHost;
    if (previousUrl === undefined) delete process.env.SMTP_URL;
    else process.env.SMTP_URL = previousUrl;
  }
}

describe('Credential email failure reasons', () => {
  it('records a clear timeout reason and keeps the transport diagnostic', async () => {
    const { result, rows } = await attemptWithError(makeError('Connection timeout', 'ETIMEDOUT'));
    const expected = 'Mail server connection timed out (ETIMEDOUT: Connection timeout). Check SMTP availability and retry.';
    assert.equal(result.status, 'FAILED');
    assert.equal(result.reason, expected);
    assert.equal(rows[0].reason, expected);
  });

  it('records a clear connection failure reason and keeps the transport diagnostic', async () => {
    const { result, rows } = await attemptWithError(makeError('Connection closed', 'ECONNECTION'));
    const expected = 'Could not connect to the mail server (ECONNECTION: Connection closed). Check the SMTP host and port, then retry.';
    assert.equal(result.reason, expected);
    assert.equal(rows[0].reason, expected);
  });

  it('preserves the rejected recipient reason from Nodemailer', async () => {
    const { result, rows } = await attemptWithError(
      makeError('Mail server rejected recipient address: student@example.com', 'EMAIL_REJECTED')
    );
    assert.equal(result.reason, 'Mail server rejected recipient address: student@example.com');
    assert.equal(rows[0].reason, result.reason);
  });

  it('uses the same clear SMTP-unconfigured reason for approval emails', async () => {
    const { result, rows } = await attemptWithError(makeError('SMTP is not configured'), true);
    assert.equal(result.reason, 'Email service is not configured.');
    assert.equal(rows[0].reason, result.reason);
  });
});
