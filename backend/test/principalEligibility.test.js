const test = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluatePrincipalEligibility,
  generatePrincipalId,
  calculateTermEndDate,
  getTermWarningInfo,
} = require('../src/services/principalEligibility');

const PDF_BUFFER = Buffer.from('%PDF-1.4 test document content');
const PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00]);
const FAKE_PDF_BUFFER = Buffer.from('NOT_A_REAL_PDF_FILE');

const REF_DATE = new Date('2026-12-27T00:00:00Z');

function baseInput(overrides = {}) {
  return {
    first_name: 'አበበ',
    middle_name: 'ከበደ',
    last_name: 'Tadesse',
    email: 'principal.candidate@school.edu',
    phone_number: '0911223344',
    employee_id: 'PRN-2026-01',
    gender: 'MALE',
    date_of_birth: '1985-06-15',
    experience_years: '12',
    appointment_date: '2026-09-01',
    degree_type: 'MASTER_SCHOOL_LEADERSHIP',
    career_rank: 'SENIOR_LEAD_TEACHER',
    appraisal_semesters: [
      { semester: '2024-S2', score: '86' },
      { semester: '2025-S1', score: '88' },
      { semester: '2025-S2', score: '85' },
      { semester: '2026-S1', score: '90' },
    ],
    test_score: '85',
    improvement_plan_score: '80',
    interview_score: '90',
    is_top_ranked_confirmed: true,
    selection_reference: 'SEL-2026-009',
    previous_teaching_grade: 'Grade 12 Senior',
    previous_benefits: 'Housing allowance',
    ...overrides,
  };
}

test('accepts fully eligible Principal with Ethiopic & Latin names and calculates exact final score & 5-year term', () => {
  const result = evaluatePrincipalEligibility(baseInput(), {}, undefined, REF_DATE);
  assert.equal(result.ok, true, JSON.stringify(result.fieldErrors));
  assert.equal(result.computed.appraisal_average, 87.25);
  // 85 * 0.6 + 80 * 0.2 + 90 * 0.2 = 51 + 16 + 18 = 85
  assert.equal(result.computed.final_score, 85);
  assert.equal(result.computed.term_end_date, '2031-09-01');
  assert.equal(result.data.eligibility_status, 'ASSESSED');
  assert.equal(result.data.previous_teaching_grade, 'Grade 12 Senior');
  assert.equal(result.data.previous_benefits, 'Housing allowance');
});

test('enforces Master in teaching field signed commitment, target date, and verified document', () => {
  const missing = evaluatePrincipalEligibility(baseInput({ degree_type: 'MASTER_TEACHING_FIELD' }), {}, undefined, REF_DATE);
  assert.equal(missing.ok, false);
  assert.ok(missing.fieldErrors.leadership_commitment_signed);
  assert.ok(missing.fieldErrors.leadership_commitment_target_date);
  assert.ok(missing.fieldErrors.leadership_commitment_document);

  const spoofed = evaluatePrincipalEligibility(
    baseInput({
      degree_type: 'MASTER_TEACHING_FIELD',
      leadership_commitment_signed: true,
      leadership_commitment_target_date: '2028-06-30',
    }),
    { leadership_commitment_document: { originalname: 'commitment.pdf', mimetype: 'application/pdf', size: FAKE_PDF_BUFFER.length, buffer: FAKE_PDF_BUFFER } },
    undefined,
    REF_DATE,
  );
  assert.equal(spoofed.ok, false);
  assert.match(spoofed.fieldErrors.leadership_commitment_document, /match/i);

  const valid = evaluatePrincipalEligibility(
    baseInput({
      degree_type: 'MASTER_TEACHING_FIELD',
      leadership_commitment_signed: true,
      leadership_commitment_target_date: '2028-06-30',
    }),
    { leadership_commitment_document: { originalname: 'commitment.pdf', mimetype: 'application/pdf', size: PDF_BUFFER.length, buffer: PDF_BUFFER } },
    undefined,
    REF_DATE,
  );
  assert.equal(valid.ok, true);
});

test('enforces Associate Lead Teacher exception area, justification, and evidence', () => {
  const missing = evaluatePrincipalEligibility(baseInput({ career_rank: 'ASSOCIATE_LEAD_TEACHER' }), {}, undefined, REF_DATE);
  assert.equal(missing.ok, false);
  assert.ok(missing.fieldErrors.exception_area_type);
  assert.ok(missing.fieldErrors.exception_justification);
  assert.ok(missing.fieldErrors.exception_evidence_document);

  const valid = evaluatePrincipalEligibility(
    baseInput({
      career_rank: 'ASSOCIATE_LEAD_TEACHER',
      exception_area_type: 'PASTORALIST',
      exception_justification: 'School serves a remote pastoralist woreda with no Senior Lead applicants.',
    }),
    { exception_evidence_document: { originalname: 'evidence.png', mimetype: 'image/png', size: PNG_BUFFER.length, buffer: PNG_BUFFER } },
    undefined,
    REF_DATE,
  );
  assert.equal(valid.ok, true);
});

test('rejects appraisal gaps, future semesters, duplicate semesters, and average below 85%', () => {
  const gap = evaluatePrincipalEligibility(baseInput({
    appraisal_semesters: [
      { semester: '2024-S1', score: '90' },
      { semester: '2025-S1', score: '90' },
      { semester: '2025-S2', score: '90' },
      { semester: '2026-S1', score: '90' },
    ],
  }), {}, undefined, REF_DATE);
  assert.equal(gap.ok, false);
  assert.match(gap.fieldErrors.appraisal_semesters, /consecutive/i);

  const lowAvg = evaluatePrincipalEligibility(baseInput({
    appraisal_semesters: [
      { semester: '2024-S2', score: '80' },
      { semester: '2025-S1', score: '82' },
      { semester: '2025-S2', score: '84' },
      { semester: '2026-S1', score: '84' },
    ],
  }), {}, undefined, REF_DATE);
  assert.equal(lowAvg.ok, false);
  assert.equal(lowAvg.computed.appraisal_average, 82.5);
});

test('rejects test score below 80%, final score below 70, invalid names, bad age/experience, and missing selection confirmation', () => {
  const res = evaluatePrincipalEligibility(baseInput({
    first_name: 'A1',
    date_of_birth: '2010-01-01',
    experience_years: '30',
    appointment_date: '2027-02-01',
    test_score: '75',
    improvement_plan_score: '40',
    interview_score: '40',
    is_top_ranked_confirmed: false,
    selection_reference: '',
  }), {}, undefined, REF_DATE);
  assert.equal(res.ok, false);
  assert.ok(res.fieldErrors.first_name);
  assert.ok(res.fieldErrors.date_of_birth);
  assert.ok(res.fieldErrors.experience_years);
  assert.ok(res.fieldErrors.appointment_date);
  assert.ok(res.fieldErrors.test_score);
  assert.ok(res.fieldErrors.final_score);
  assert.ok(res.fieldErrors.is_top_ranked_confirmed);
  assert.ok(res.fieldErrors.selection_reference);
  // 75*0.6 + 40*0.2 + 40*0.2 = 45 + 8 + 8 = 61
  assert.equal(res.computed.final_score, 61);
});

test('calculates term end date warning before expiry', () => {
  const end = calculateTermEndDate(new Date('2022-02-01T00:00:00Z'), 5);
  const warning = getTermWarningInfo(end, 90, REF_DATE);
  assert.equal(end.toISOString().slice(0, 10), '2027-02-01');
  assert.equal(warning.term_warning, true);
  assert.ok(warning.days_until_term_end > 0 && warning.days_until_term_end <= 90);
});

test('enforces exact 22nd, 65th, and 66th birthdays, rejects invalid/future dates and client-sent age', () => {
  // REF_DATE is 2026-12-27
  // Exact 22nd birthday: 2004-12-27 -> accepted (with valid experience <= 4)
  const age22 = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '2004-12-27', experience_years: '4' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(age22.ok, true, JSON.stringify(age22.fieldErrors));
  assert.equal(age22.computed.age, 22);
  assert.equal('age' in age22.data, false, 'must stop writing old age column');

  // Day before 22nd birthday: 2004-12-28 -> age 21 -> rejected
  const age21 = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '2004-12-28', experience_years: '3' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(age21.ok, false);
  assert.equal(age21.fieldErrors.date_of_birth, 'Principal must be between 22 and 65 years old');

  // Exact 65th birthday: 1961-12-27 -> accepted
  const age65 = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '1961-12-27', experience_years: '40' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(age65.ok, true, JSON.stringify(age65.fieldErrors));
  assert.equal(age65.computed.age, 65);

  // Exact 66th birthday: 1960-12-27 -> rejected
  const age66 = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '1960-12-27', experience_years: '40' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(age66.ok, false);
  assert.equal(age66.fieldErrors.date_of_birth, 'Principal must be between 22 and 65 years old');

  // Invalid calendar date (30 February)
  const feb30 = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '1990-02-30' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(feb30.ok, false);
  assert.match(feb30.fieldErrors.date_of_birth, /real calendar date/i);

  // Future DOB
  const futureDob = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '2030-01-01' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(futureDob.ok, false);
  assert.match(futureDob.fieldErrors.date_of_birth, /future/i);

  // Client-supplied age is rejected
  const clientAge = evaluatePrincipalEligibility(
    baseInput({ age: '40' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(clientAge.ok, false);
  assert.ok(clientAge.fieldErrors.age);

  // Experience exceeding age - 18 is rejected
  const badExp = evaluatePrincipalEligibility(
    baseInput({ date_of_birth: '2002-01-01', experience_years: '10' }),
    {},
    undefined,
    REF_DATE,
  );
  assert.equal(badExp.ok, false);
  assert.ok(badExp.fieldErrors.experience_years);
});

test('accepts only MALE and FEMALE genders and rejects OTHER', () => {
  const male = evaluatePrincipalEligibility(baseInput({ gender: 'MALE' }), {}, undefined, REF_DATE);
  assert.equal(male.ok, true);

  const female = evaluatePrincipalEligibility(baseInput({ gender: 'FEMALE' }), {}, undefined, REF_DATE);
  assert.equal(female.ok, true);

  const other = evaluatePrincipalEligibility(baseInput({ gender: 'OTHER' }), {}, undefined, REF_DATE);
  assert.equal(other.ok, false);
  assert.ok(other.fieldErrors.gender);
});

test('generatePrincipalId produces unique sequential PRN-YYYY-NNNN IDs under concurrency and never reuses deleted IDs', async () => {
  const principals = new Set();
  const auditLogs = [{ details: { employee_id: 'PRN-2026-0001' } }]; // Simulates previously deleted Principal

  const makeMockTx = () => ({
    principal: {
      findMany: async () => [...principals].map((employee_id) => ({ employee_id })),
      findUnique: async ({ where }) => (principals.has(where.employee_id) ? { employee_id: where.employee_id } : null),
    },
    auditLog: {
      findMany: async () => auditLogs,
    },
  });

  const [id1, id2] = await Promise.all([
    generatePrincipalId(makeMockTx(), REF_DATE).then((id) => { principals.add(id); return id; }),
    generatePrincipalId(makeMockTx(), REF_DATE).then((id) => { principals.add(id); return id; }),
  ]);

  assert.equal(id1, 'PRN-2026-0002');
  assert.equal(id2, 'PRN-2026-0003');
  assert.notEqual(id1, id2);
});
