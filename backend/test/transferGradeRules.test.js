const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const emailDomainCheck = require('../src/utils/emailDomainCheck');

const originalDomainCheck = emailDomainCheck.domainCanReceiveMail;
emailDomainCheck.domainCanReceiveMail = async () => true;
const admissionController = require('../src/controllers/admissionController');
emailDomainCheck.domainCanReceiveMail = originalDomainCheck;

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeReq(academic) {
  return {
    user: { role: 'REGISTRAR', user_id: 17 },
    body: {
      student: {
        first_name: 'Student',
        middle_name: 'Middle',
        last_name: 'Person',
        gender: 'MALE',
        date_of_birth: '2010-01-01',
        student_email: 'student@example.com',
        emergency_contact_first_name: 'Emergency',
        emergency_contact_middle_name: 'Middle',
        emergency_contact_last_name: 'Contact',
      },
      academic: { admission_type: 'TRANSFER', previous_school_name: 'Previous School', ...academic },
      guardians: [{
        first_name: 'Guardian',
        middle_name: 'Middle',
        last_name: 'Person',
        relationship: 'Mother',
        email: 'guardian@example.com',
      }],
      declaration_accepted: true,
    },
  };
}

async function assertApplicationRejected(req, classGradeLevel, expectedError) {
  const original = {
    registrationWindowFindFirst: prisma.registrationWindow.findFirst,
    userFindUnique: prisma.user.findUnique,
    schoolClassFindUnique: prisma.schoolClass.findUnique,
  };
  prisma.registrationWindow.findFirst = async () => ({
    window_id: 1,
    is_closed: false,
    opens_at: new Date(Date.now() - 60_000),
    closes_at: new Date(Date.now() + 60_000),
  });
  prisma.user.findUnique = async () => null;
  prisma.schoolClass.findUnique = async () => ({
    class_id: 29,
    grade_level: classGradeLevel,
  });

  try {
    const response = mockRes();
    await admissionController.createApplication(req, response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error, expectedError);
  } finally {
    prisma.registrationWindow.findFirst = original.registrationWindowFindFirst;
    prisma.user.findUnique = original.userFindUnique;
    prisma.schoolClass.findUnique = original.schoolClassFindUnique;
  }
}

describe('Transfer admission grade limits', () => {
  it('rejects Grade 9 when supplied as grade_level with guidance to use New Admission', async () => {
    await assertApplicationRejected(
      makeReq({ grade_level: 9 }),
      9,
      'Grade 9 is only available for New Admission. Please choose New Admission instead of Transfer.'
    );
  });

  it('rejects a Grade 9 current_class_id selection with the same guidance', async () => {
    await assertApplicationRejected(
      makeReq({ current_class_id: 29 }),
      9,
      'Grade 9 is only available for New Admission. Please choose New Admission instead of Transfer.'
    );
  });

  it('requires a stream for a direct Grade 11 Transfer using current_class_id', async () => {
    await assertApplicationRejected(
      makeReq({ current_class_id: 29 }),
      11,
      'stream must be NATURAL_SCIENCE or SOCIAL_SCIENCE for grade 11.'
    );
  });
});
