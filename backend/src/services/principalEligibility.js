const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { matchesSignature } = require('../utils/uploadSecurity');
const { normalizeEmail, normalizeEthiopianPhone } = require('../utils/accountIdentity');

const PRINCIPAL_PRIVATE_DOCS_DIR = path.resolve(__dirname, '../../private-documents/principal-eligibility');

const GENDERS = Object.freeze(['MALE', 'FEMALE']);
const PRINCIPAL_DEGREES = Object.freeze([
  'MASTER_SCHOOL_LEADERSHIP',
  'MASTER_TEACHING_FIELD',
]);
const PRINCIPAL_CAREER_RANKS = Object.freeze([
  'SENIOR_LEAD_TEACHER',
  'ASSOCIATE_LEAD_TEACHER',
]);
const EXCEPTION_AREA_TYPES = Object.freeze([
  'UNDER_RESOURCED',
  'REMOTE',
  'PASTORALIST',
  'SPECIAL_SUPPORT',
]);
const ALLOWED_DOC_MIME_TYPES = Object.freeze({
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
});

const DEFAULT_POLICY = Object.freeze({
  minimum_appraisal_average: 85,
  minimum_test_score: 80,
  minimum_final_score: 70,
  weights: Object.freeze({
    test: 0.60,
    improvement_plan: 0.20,
    presentation_interview: 0.20,
  }),
  required_semesters: 4,
  term_years: 5,
  term_warning_days: 90,
  min_age: 22,
  max_age: 65,
  max_experience_years: 44,
  max_document_bytes: 5 * 1024 * 1024,
});

// Letters only (Latin or Ethiopic), 2 to 50 characters
const NAME_PATTERN = /^[\p{Script=Latin}\p{Script=Ethiopic}]{2,50}$/u;
// Numbers 0 to 100 with up to 2 decimal places
const SCORE_PATTERN = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;
// Semester key format: YYYY-S1 or YYYY-S2
const SEMESTER_PATTERN = /^(\d{4})-S([12])$/;

function toBoolean(value) {
  if (value === true || value === 'true' || value === '1' || value === 1 || value === 'on') return true;
  return false;
}

function parseRealDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function calculateAgeFromDob(dob, referenceDate = utcToday()) {
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function parseScore(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { ok: false, reason: 'required' };
  const text = String(raw).trim();
  if (!SCORE_PATTERN.test(text)) return { ok: false, reason: 'invalid' };
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0 || num > 100) return { ok: false, reason: 'range' };
  return { ok: true, value: num };
}

function semesterToIndex(semesterKey) {
  const match = SEMESTER_PATTERN.exec(String(semesterKey || '').trim().toUpperCase());
  if (!match) return null;
  return Number(match[1]) * 2 + (Number(match[2]) - 1);
}

function currentSemesterIndex(referenceDate = utcToday()) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth() + 1;
  // Semester 1: Sep-Jan (months 9-12 or 1), Semester 2: Feb-Aug (months 2-8)
  if (month >= 9) return year * 2;
  if (month === 1) return (year - 1) * 2;
  return year * 2 + 1;
}

function calculateTermEndDate(appointmentDate, termYears = 5) {
  if (!appointmentDate) return null;
  const end = new Date(Date.UTC(
    appointmentDate.getUTCFullYear() + Number(termYears),
    appointmentDate.getUTCMonth(),
    appointmentDate.getUTCDate(),
  ));
  return end;
}

function getTermWarningInfo(termEndDate, warningDays = 90, referenceDate = utcToday()) {
  if (!termEndDate) return { term_warning: false, days_until_term_end: null, term_expired: false };
  const end = termEndDate instanceof Date ? termEndDate : new Date(termEndDate);
  if (Number.isNaN(end.getTime())) return { term_warning: false, days_until_term_end: null, term_expired: false };
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((end.getTime() - referenceDate.getTime()) / msPerDay);
  return {
    term_warning: daysLeft <= warningDays,
    days_until_term_end: daysLeft,
    term_expired: daysLeft <= 0,
  };
}

function validateEvidenceFile(file, maxBytes) {
  if (!file || !file.buffer) return { ok: false, error: 'File is required.' };
  if (file.size > maxBytes || file.buffer.length > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, error: `File exceeds the ${maxMb} MB limit.` };
  }
  const declaredMime = String(file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  const validExt = {
    'application/pdf': ['.pdf'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
  }[declaredMime];

  if (!validExt || !validExt.includes(ext)) {
    return { ok: false, error: 'Only PDF, JPG, or PNG files are allowed.' };
  }

  const head = file.buffer.subarray(0, 16);
  if (!matchesSignature(head, declaredMime)) {
    return { ok: false, error: 'File content does not match its declared PDF, JPG, or PNG type.' };
  }

  return { ok: true, ext: ALLOWED_DOC_MIME_TYPES[declaredMime], mime: declaredMime };
}

function parseAppraisals(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Validates all Principal registration fields and eligibility rules on the server.
 * Never allows overrides.
 */
function evaluatePrincipalEligibility(input = {}, files = {}, policy = DEFAULT_POLICY, referenceDate = utcToday()) {
  const effectivePolicy = {
    ...DEFAULT_POLICY,
    ...policy,
    weights: { ...DEFAULT_POLICY.weights, ...(policy?.weights || {}) },
  };
  const fieldErrors = {};
  const failedRules = [];

  // 1. Names (Latin or Ethiopic letters only, 2-50 chars)
  for (const [key, label] of [
    ['first_name', 'First name'],
    ['middle_name', 'Middle name'],
    ['last_name', 'Last name'],
  ]) {
    const val = typeof input[key] === 'string' ? input[key].trim() : '';
    if (!val) fieldErrors[key] = `${label} is required.`;
    else if (!NAME_PATTERN.test(val)) {
      fieldErrors[key] = `${label} must contain letters only (Latin or Ethiopic), 2 to 50 characters.`;
    }
  }

  // 2. Email & Phone
  const email = normalizeEmail(input.email);
  if (!email) fieldErrors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = 'Enter a valid email address.';

  const phoneRaw = typeof input.phone_number === 'string' ? input.phone_number.trim() : '';
  const normalizedPhone = normalizeEthiopianPhone(phoneRaw);
  if (!phoneRaw) fieldErrors.phone_number = 'Phone number is required.';
  else if (!normalizedPhone) fieldErrors.phone_number = 'Phone number must be a valid Ethiopian number (09..., 07..., or +251...).';

  // 3. Employee ID is server-generated (PRN-<year>-<0001>); ignore any client-supplied value.

  // 4. Gender (Male or Female only — reject Other)
  const gender = typeof input.gender === 'string' ? input.gender.trim().toUpperCase() : '';
  if (!GENDERS.includes(gender)) fieldErrors.gender = 'Gender is required (MALE or FEMALE).';

  // 5. Date of birth required (age calculated on the server; client-supplied age rejected)
  let age = null;
  let dateOfBirth = null;
  if (input.age !== undefined && input.age !== null && String(input.age).trim() !== '') {
    fieldErrors.age = 'Age cannot be submitted directly. Provide date of birth instead.';
  }
  if (!input.date_of_birth || !String(input.date_of_birth).trim()) {
    fieldErrors.date_of_birth = 'Date of birth is required.';
  } else {
    dateOfBirth = parseRealDate(String(input.date_of_birth));
    if (!dateOfBirth) {
      fieldErrors.date_of_birth = 'Date of birth must be a real calendar date (YYYY-MM-DD).';
    } else if (dateOfBirth > referenceDate) {
      fieldErrors.date_of_birth = 'Date of birth cannot be in the future.';
    } else {
      age = calculateAgeFromDob(dateOfBirth, referenceDate);
      if (age < effectivePolicy.min_age || age > effectivePolicy.max_age) {
        fieldErrors.date_of_birth = 'Principal must be between 22 and 65 years old';
        failedRules.push('Age requirement: Principal must be between 22 and 65 years old.');
      }
    }
  }

  let experienceYears = null;
  if (input.experience_years === undefined || input.experience_years === null || String(input.experience_years).trim() === '') {
    fieldErrors.experience_years = 'Years of experience is required.';
  } else {
    const parsedExp = Number(input.experience_years);
    if (!Number.isInteger(parsedExp) || parsedExp < 0 || parsedExp > effectivePolicy.max_experience_years) {
      fieldErrors.experience_years = `Experience must be a whole number from 0 to ${effectivePolicy.max_experience_years}.`;
    } else {
      experienceYears = parsedExp;
      if (age !== null && parsedExp > age - 18) {
        fieldErrors.experience_years = `Experience (${parsedExp} years) is inconsistent with age (${age}). Maximum allowed is ${Math.max(0, age - 18)} years.`;
      }
    }
  }

  // 6. Appointment date (real date, not in the future) + Term end date calculation
  let appointmentDate = null;
  let termEndDate = null;
  if (!input.appointment_date || !String(input.appointment_date).trim()) {
    fieldErrors.appointment_date = 'Appointment date is required.';
  } else {
    appointmentDate = parseRealDate(String(input.appointment_date));
    if (!appointmentDate) {
      fieldErrors.appointment_date = 'Appointment date must be a real calendar date (YYYY-MM-DD).';
    } else if (appointmentDate > referenceDate) {
      fieldErrors.appointment_date = 'Appointment date cannot be in the future.';
    } else {
      termEndDate = calculateTermEndDate(appointmentDate, effectivePolicy.term_years);
    }
  }

  // 7. Degree rule
  const degreeType = typeof input.degree_type === 'string' ? input.degree_type.trim().toUpperCase() : '';
  const commitmentSigned = toBoolean(input.leadership_commitment_signed);
  let commitmentTargetDate = null;
  if (!PRINCIPAL_DEGREES.includes(degreeType)) {
    fieldErrors.degree_type = 'Select a valid Master’s degree option.';
    failedRules.push('Degree requirement: Must hold a Master’s in school leadership or a Master’s in a teaching field with signed leadership training commitment.');
  } else if (degreeType === 'MASTER_TEACHING_FIELD') {
    if (!commitmentSigned) {
      fieldErrors.leadership_commitment_signed = 'Signed commitment to complete leadership training is required.';
      failedRules.push('Degree requirement: Signed commitment to complete school leadership training is required for a teaching-field Master’s.');
    }
    if (!input.leadership_commitment_target_date || !String(input.leadership_commitment_target_date).trim()) {
      fieldErrors.leadership_commitment_target_date = 'Target completion date is required.';
    } else {
      commitmentTargetDate = parseRealDate(String(input.leadership_commitment_target_date));
      if (!commitmentTargetDate) {
        fieldErrors.leadership_commitment_target_date = 'Target completion date must be a real calendar date (YYYY-MM-DD).';
      } else if (commitmentTargetDate <= referenceDate) {
        fieldErrors.leadership_commitment_target_date = 'Target completion date must be in the future.';
      }
    }
    if (files.leadership_commitment_document) {
      const check = validateEvidenceFile(files.leadership_commitment_document, effectivePolicy.max_document_bytes);
      if (!check.ok) fieldErrors.leadership_commitment_document = check.error;
    } else {
      fieldErrors.leadership_commitment_document = 'Signed leadership training commitment document (PDF, JPG, or PNG) is required.';
    }
  }

  // 8. Career rank rule
  const careerRank = typeof input.career_rank === 'string' ? input.career_rank.trim().toUpperCase() : '';
  let exceptionAreaType = null;
  let exceptionJustification = null;
  if (!PRINCIPAL_CAREER_RANKS.includes(careerRank)) {
    fieldErrors.career_rank = 'Select a valid career rank.';
    failedRules.push('Career rank requirement: Must be Senior Lead Teacher (or eligible Associate Lead Teacher exception).');
  } else if (careerRank === 'ASSOCIATE_LEAD_TEACHER') {
    exceptionAreaType = typeof input.exception_area_type === 'string' ? input.exception_area_type.trim().toUpperCase() : '';
    exceptionJustification = typeof input.exception_justification === 'string' ? input.exception_justification.trim() : '';
    if (!EXCEPTION_AREA_TYPES.includes(exceptionAreaType)) {
      fieldErrors.exception_area_type = 'Select the qualifying area type (Under-resourced, Remote, Pastoralist, or Special-support).';
      failedRules.push('Career rank exception: Associate Lead Teacher requires a qualifying area type, justification, and evidence.');
    }
    if (exceptionJustification.length < 10) {
      fieldErrors.exception_justification = 'Written justification (at least 10 characters) is required for Associate Lead Teacher.';
      if (!failedRules.some((r) => r.startsWith('Career rank exception'))) {
        failedRules.push('Career rank exception: Written justification and evidence are required for Associate Lead Teacher.');
      }
    }
    if (files.exception_evidence_document) {
      const check = validateEvidenceFile(files.exception_evidence_document, effectivePolicy.max_document_bytes);
      if (!check.ok) fieldErrors.exception_evidence_document = check.error;
    } else {
      fieldErrors.exception_evidence_document = 'Supporting evidence document (PDF, JPG, or PNG) is required for Associate Lead Teacher.';
      if (!failedRules.some((r) => r.startsWith('Career rank exception'))) {
        failedRules.push('Career rank exception: Supporting evidence document is required for Associate Lead Teacher.');
      }
    }
  }

  // 9. Appraisals: 4 distinct consecutive semesters within the last 2 years, average >= 85%
  const rawAppraisals = parseAppraisals(input.appraisal_semesters);
  const parsedAppraisals = [];
  let appraisalAverage = null;
  if (rawAppraisals.length !== effectivePolicy.required_semesters) {
    fieldErrors.appraisal_semesters = `Exactly ${effectivePolicy.required_semesters} consecutive semester appraisals are required.`;
    failedRules.push(`Appraisal requirement: ${effectivePolicy.required_semesters} consecutive semesters within the last 2 years are required.`);
  } else {
    const indices = [];
    const seen = new Set();
    const curIdx = currentSemesterIndex(referenceDate);
    let appraisalInvalid = false;

    rawAppraisals.forEach((entry, idx) => {
      const semKey = String(entry?.semester || '').trim().toUpperCase();
      const semIdx = semesterToIndex(semKey);
      const scoreCheck = parseScore(entry?.score);
      if (semIdx === null) {
        fieldErrors[`appraisal_${idx}_semester`] = 'Use format YYYY-S1 or YYYY-S2.';
        appraisalInvalid = true;
      } else if (semIdx > curIdx) {
        fieldErrors[`appraisal_${idx}_semester`] = 'Semester cannot be in the future.';
        appraisalInvalid = true;
      } else if (seen.has(semKey)) {
        fieldErrors[`appraisal_${idx}_semester`] = 'Duplicate semester is not allowed.';
        appraisalInvalid = true;
      } else {
        seen.add(semKey);
        indices.push(semIdx);
      }

      if (!scoreCheck.ok) {
        fieldErrors[`appraisal_${idx}_score`] = 'Enter a score from 0 to 100 (up to 2 decimals).';
        appraisalInvalid = true;
      } else {
        parsedAppraisals.push({ semester: semKey, score: scoreCheck.value });
      }
    });

    if (!appraisalInvalid && indices.length === effectivePolicy.required_semesters) {
      const sorted = [...indices].sort((a, b) => a - b);
      let consecutive = true;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] !== sorted[i - 1] + 1) {
          consecutive = false;
          break;
        }
      }
      if (!consecutive) {
        fieldErrors.appraisal_semesters = 'Appraisal semesters must be consecutive with no gaps.';
        failedRules.push('Appraisal requirement: The 4 semesters must be consecutive with no gaps.');
      }
      // Must be within the last 2 years (4 semesters including current or previous 4 completed semesters)
      const earliestAllowed = curIdx - (effectivePolicy.required_semesters + 1);
      if (sorted[0] < earliestAllowed) {
        fieldErrors.appraisal_semesters = 'All 4 appraisal semesters must be within the last two years.';
        failedRules.push('Appraisal requirement: All 4 semesters must fall within the last two years.');
      }
      appraisalAverage = round2(parsedAppraisals.reduce((sum, item) => sum + item.score, 0) / parsedAppraisals.length);
      if (appraisalAverage < effectivePolicy.minimum_appraisal_average) {
        fieldErrors.appraisal_semesters = `Appraisal average is ${appraisalAverage}%, below the required ${effectivePolicy.minimum_appraisal_average}%.`;
        failedRules.push(`Appraisal requirement: Average (${appraisalAverage}%) must be at least ${effectivePolicy.minimum_appraisal_average}%.`);
      }
    }
  }

  // 10. Assessment scores & weighted final score
  const testParsed = parseScore(input.test_score);
  const planParsed = parseScore(input.improvement_plan_score);
  const interviewParsed = parseScore(input.interview_score);

  if (!testParsed.ok) fieldErrors.test_score = 'Test score is required (0 to 100, up to 2 decimals).';
  if (!planParsed.ok) fieldErrors.improvement_plan_score = 'Improvement plan score is required (0 to 100, up to 2 decimals).';
  if (!interviewParsed.ok) fieldErrors.interview_score = 'Presentation & interview score is required (0 to 100, up to 2 decimals).';

  let finalScore = null;
  if (testParsed.ok && testParsed.value < effectivePolicy.minimum_test_score) {
    fieldErrors.test_score = `Test score is ${testParsed.value}%, below the required ${effectivePolicy.minimum_test_score}% to continue.`;
    failedRules.push(`Test requirement: Technical & behavioral test score (${testParsed.value}%) must be at least ${effectivePolicy.minimum_test_score}%.`);
  }

  if (testParsed.ok && planParsed.ok && interviewParsed.ok) {
    finalScore = round2(
      testParsed.value * effectivePolicy.weights.test +
      planParsed.value * effectivePolicy.weights.improvement_plan +
      interviewParsed.value * effectivePolicy.weights.presentation_interview,
    );
    if (finalScore < effectivePolicy.minimum_final_score) {
      fieldErrors.final_score = `Calculated final score is ${finalScore}, below the required ${effectivePolicy.minimum_final_score} to be ranked.`;
      failedRules.push(`Final score requirement: Weighted score (${finalScore}) must be at least ${effectivePolicy.minimum_final_score}.`);
    }
  }

  // 11. Top-ranked confirmation & selection reference
  const isTopRankedConfirmed = toBoolean(input.is_top_ranked_confirmed);
  const selectionReference = typeof input.selection_reference === 'string' ? input.selection_reference.trim() : '';
  if (!isTopRankedConfirmed) {
    fieldErrors.is_top_ranked_confirmed = 'You must confirm the candidate is the top-ranked scorer.';
    failedRules.push('Selection requirement: Admin must confirm the candidate is the top-ranked scorer.');
  }
  if (!selectionReference) {
    fieldErrors.selection_reference = 'Selection reference number is required.';
  } else if (selectionReference.length > 100) {
    fieldErrors.selection_reference = 'Selection reference must be 100 characters or fewer.';
  }
  if (files.selection_evidence_document) {
    const check = validateEvidenceFile(files.selection_evidence_document, effectivePolicy.max_document_bytes);
    if (!check.ok) fieldErrors.selection_evidence_document = check.error;
  }

  const ok = Object.keys(fieldErrors).length === 0 && failedRules.length === 0;
  const termWarning = getTermWarningInfo(termEndDate, effectivePolicy.term_warning_days, referenceDate);

  return {
    ok,
    fieldErrors,
    failedRules,
    computed: {
      age,
      appraisal_average: appraisalAverage,
      final_score: finalScore,
      term_end_date: termEndDate ? termEndDate.toISOString().slice(0, 10) : null,
      ...termWarning,
    },
    data: ok ? {
      gender,
      date_of_birth: dateOfBirth,
      experience_years: experienceYears,
      degree_type: degreeType,
      leadership_commitment_signed: degreeType === 'MASTER_TEACHING_FIELD' ? commitmentSigned : false,
      leadership_commitment_target_date: degreeType === 'MASTER_TEACHING_FIELD' ? commitmentTargetDate : null,
      career_rank: careerRank,
      exception_area_type: careerRank === 'ASSOCIATE_LEAD_TEACHER' ? exceptionAreaType : null,
      exception_justification: careerRank === 'ASSOCIATE_LEAD_TEACHER' ? exceptionJustification : null,
      appraisal_semesters: parsedAppraisals,
      appraisal_average: appraisalAverage,
      test_score: testParsed.value,
      improvement_plan_score: planParsed.value,
      interview_score: interviewParsed.value,
      final_score: finalScore,
      is_top_ranked_confirmed: isTopRankedConfirmed,
      selection_reference: selectionReference,
      appointment_date: appointmentDate,
      term_end_date: termEndDate,
      previous_teaching_grade: typeof input.previous_teaching_grade === 'string' && input.previous_teaching_grade.trim()
        ? input.previous_teaching_grade.trim().slice(0, 50)
        : null,
      previous_benefits: typeof input.previous_benefits === 'string' && input.previous_benefits.trim()
        ? input.previous_benefits.trim()
        : null,
      eligibility_status: 'ASSESSED',
      eligibility_rules_snapshot: effectivePolicy,
      assessed_at: new Date(),
    } : null,
  };
}

async function savePrincipalDocument(file, docType, maxBytes = DEFAULT_POLICY.max_document_bytes) {
  if (!file) return null;
  const check = validateEvidenceFile(file, maxBytes);
  if (!check.ok) {
    const error = new Error(check.error);
    error.status = 400;
    error.field = docType;
    throw error;
  }
  await fs.mkdir(PRINCIPAL_PRIVATE_DOCS_DIR, { recursive: true });
  const fileName = `${docType}-${crypto.randomUUID()}${check.ext}`;
  const fullPath = path.join(PRINCIPAL_PRIVATE_DOCS_DIR, fileName);
  await fs.writeFile(fullPath, file.buffer);
  return fileName;
}

function resolvePrincipalDocumentPath(storedFileName) {
  if (!storedFileName || typeof storedFileName !== 'string') return null;
  const safeName = path.basename(storedFileName);
  const fullPath = path.resolve(PRINCIPAL_PRIVATE_DOCS_DIR, safeName);
  if (!fullPath.startsWith(PRINCIPAL_PRIVATE_DOCS_DIR + path.sep)) return null;
  return fullPath;
}

// Process-local serialization fallback for unit tests / mock transactions that lack pg_advisory_xact_lock.
const principalIdMutex = { chain: Promise.resolve() };

async function withPrincipalIdLock(tx, year, fn) {
  if (typeof tx?.$executeRaw === 'function') {
    const lockKey = 202600000 + Number(year);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey})`;
    return fn();
  }
  let release;
  const next = new Promise((resolve) => { release = resolve; });
  const prev = principalIdMutex.chain;
  principalIdMutex.chain = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

/**
 * Generates the next unique, never-reused Principal ID in the format PRN-<year>-<0001>.
 * Safe under concurrent requests inside a transaction.
 */
async function generatePrincipalId(tx, registrationDate = new Date()) {
  const year = new Date(registrationDate).getUTCFullYear();
  const prefix = `PRN-${year}-`;

  return withPrincipalIdLock(tx, year, async () => {
    let maxSequence = 0;

    const existing = await tx.principal.findMany({
      where: { employee_id: { startsWith: prefix } },
      select: { employee_id: true },
    });
    for (const row of existing) {
      const match = new RegExp(`^PRN-${year}-(\\d+)$`).exec(row.employee_id || '');
      if (match) {
        const seq = Number.parseInt(match[1], 10);
        if (Number.isInteger(seq) && seq > maxSequence) maxSequence = seq;
      }
    }

    // Also inspect audit logs so IDs from deleted principal records are never reused.
    if (typeof tx.auditLog?.findMany === 'function') {
      const logs = await tx.auditLog.findMany({
        where: { action: { in: ['USER_CREATED', 'USER_DELETED'] } },
        select: { details: true },
      }).catch(() => []);
      for (const entry of logs) {
        const id = entry?.details?.employee_id;
        if (typeof id !== 'string') continue;
        const match = new RegExp(`^PRN-${year}-(\\d+)$`).exec(id);
        if (match) {
          const seq = Number.parseInt(match[1], 10);
          if (Number.isInteger(seq) && seq > maxSequence) maxSequence = seq;
        }
      }
    }

    let candidateSeq = maxSequence + 1;
    while (true) {
      const candidate = `${prefix}${String(candidateSeq).padStart(4, '0')}`;
      const taken = await tx.principal.findUnique({
        where: { employee_id: candidate },
        select: { employee_id: true },
      });
      if (!taken) return candidate;
      candidateSeq += 1;
    }
  });
}

module.exports = {
  PRINCIPAL_PRIVATE_DOCS_DIR,
  GENDERS,
  PRINCIPAL_DEGREES,
  PRINCIPAL_CAREER_RANKS,
  EXCEPTION_AREA_TYPES,
  DEFAULT_POLICY,
  NAME_PATTERN,
  evaluatePrincipalEligibility,
  generatePrincipalId,
  calculateTermEndDate,
  getTermWarningInfo,
  validateEvidenceFile,
  savePrincipalDocument,
  resolvePrincipalDocumentPath,
};
