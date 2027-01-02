const prisma = require('../config/prisma');

const DEFAULTS = Object.freeze({
  password_policy: Object.freeze({ min_length: 8, require_uppercase: true, require_lowercase: true, require_digit: true, require_symbol: true }),
  otp_policy: Object.freeze({ enabled: false, ttl_minutes: 10, attempts: 5 }),
  lockout_threshold: Object.freeze({ attempts: 5 }),
  lockout_duration_minutes: Object.freeze({ minutes: 60 }),
  upload_limit_bytes: Object.freeze({ bytes: 50 * 1024 * 1024 }),
  email_gateway_status: Object.freeze({ enabled: false }),
  sms_gateway_status: Object.freeze({ configured: false }),
  promotion_policy: Object.freeze({
    minimum_overall_average: 50,
    minimum_subject_mark: 50,
    component_weights: Object.freeze({
      QUIZ: 10,
      TEST: 10,
      ASSIGNMENT: 10,
      MID: 20,
      FINAL: 50,
    }),
    semester_weights: Object.freeze({ semester_1: 50, semester_2: 50 }),
  }),
  staff_qualification_policy: Object.freeze({
    TEACHER: { minimum_degree: 'BACHELOR', teaching_qualification_required: true, minimum_experience_years: 0 },
    DEPARTMENT_HEAD: { minimum_degree: 'BACHELOR', teaching_qualification_required: true, minimum_experience_years: 3 },
    VP_ACADEMIC: { minimum_degree: 'BACHELOR', teaching_qualification_required: true, minimum_experience_years: 5, minimum_lead_years: 2 },
    VP_ADMINISTRATION: { minimum_degree: 'BACHELOR', minimum_experience_years: 5, minimum_lead_years: 2 },
    REGISTRAR: { minimum_degree: 'DIPLOMA', minimum_experience_years: 1, computer_competence_required: true },
    FINANCIAL_OFFICER: { minimum_degree: 'DIPLOMA', minimum_experience_years: 2, field_of_study_required: ['accounting', 'finance'] },
  }),
  principal_eligibility_policy: Object.freeze({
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
  }),
});

const ALLOWED_KEYS = Object.freeze(Object.keys(DEFAULTS));

function validateSetting(key, value) {
  if (!ALLOWED_KEYS.includes(key)) throw new TypeError(`Unknown setting key: ${key}`);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${key} must be a JSON object.`);
  switch (key) {
    case 'password_policy':
      if (!Number.isInteger(value.min_length) || value.min_length < 8 || value.min_length > 128) throw new TypeError('password_policy.min_length must be 8-128.');
      for (const field of ['require_uppercase', 'require_lowercase', 'require_digit', 'require_symbol']) {
        if (typeof value[field] !== 'boolean') throw new TypeError(`password_policy.${field} must be boolean.`);
      }
      break;
    case 'otp_policy':
      if (typeof value.enabled !== 'boolean' || !Number.isInteger(value.ttl_minutes) || value.ttl_minutes < 1 || value.ttl_minutes > 60 ||
          !Number.isInteger(value.attempts) || value.attempts < 1 || value.attempts > 20) {
        throw new TypeError('Invalid OTP policy.');
      }
      break;
    case 'lockout_threshold':
      if (!Number.isInteger(value.attempts) || value.attempts < 2 || value.attempts > 20) throw new TypeError('Lockout attempts must be 2-20.');
      break;
    case 'lockout_duration_minutes':
      if (!Number.isInteger(value.minutes) || value.minutes < 1 || value.minutes > 1440) throw new TypeError('Lockout duration must be 1-1440 minutes.');
      break;
    case 'upload_limit_bytes':
      if (!Number.isInteger(value.bytes) || value.bytes < 1024 || value.bytes > 50 * 1024 * 1024) throw new TypeError('Upload limit must be 1 KB-50 MB.');
      break;
    case 'email_gateway_status':
      if (typeof value.enabled !== 'boolean') throw new TypeError('email_gateway_status.enabled must be boolean.');
      break;
    case 'sms_gateway_status':
      if (typeof value.configured !== 'boolean') throw new TypeError('sms_gateway_status.configured must be boolean.');
      break;
    case 'promotion_policy': {
      for (const field of ['minimum_overall_average', 'minimum_subject_mark']) {
        if (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field] < 0 || value[field] > 100) {
          throw new TypeError(`promotion_policy.${field} must be a number from 0 to 100.`);
        }
      }

      const validateWeights = (weights, expectedKeys, label) => {
        if (!weights || typeof weights !== 'object' || Array.isArray(weights) ||
            Object.keys(weights).sort().join(',') !== [...expectedKeys].sort().join(',')) {
          throw new TypeError(`promotion_policy.${label} must contain exactly: ${expectedKeys.join(', ')}.`);
        }
        for (const key of expectedKeys) {
          if (typeof weights[key] !== 'number' || !Number.isFinite(weights[key]) || weights[key] < 0 || weights[key] > 100) {
            throw new TypeError(`promotion_policy.${label}.${key} must be a number from 0 to 100.`);
          }
        }
        if (expectedKeys.reduce((total, key) => total + weights[key], 0) !== 100) {
          throw new TypeError(`promotion_policy.${label} weights must total 100.`);
        }
      };

      validateWeights(value.component_weights, ['QUIZ', 'TEST', 'ASSIGNMENT', 'MID', 'FINAL'], 'component_weights');
      validateWeights(value.semester_weights, ['semester_1', 'semester_2'], 'semester_weights');
      break;
    }
    case 'staff_qualification_policy': {
      const requiredRoles = ['TEACHER', 'DEPARTMENT_HEAD', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'REGISTRAR', 'FINANCIAL_OFFICER'];
      for (const role of requiredRoles) {
        if (!value[role] || typeof value[role] !== 'object') {
          throw new TypeError(`staff_qualification_policy.${role} is required.`);
        }
        if (!Number.isInteger(value[role].minimum_experience_years) || value[role].minimum_experience_years < 0) {
          throw new TypeError(`staff_qualification_policy.${role}.minimum_experience_years must be non-negative.`);
        }
      }
      break;
    }
    case 'principal_eligibility_policy': {
      for (const field of ['minimum_appraisal_average', 'minimum_test_score', 'minimum_final_score']) {
        if (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field] < 0 || value[field] > 100) {
          throw new TypeError(`principal_eligibility_policy.${field} must be a number from 0 to 100.`);
        }
      }
      if (!value.weights || typeof value.weights !== 'object') {
        throw new TypeError('principal_eligibility_policy.weights is required.');
      }
      const w = value.weights;
      const sum = Number(w.test) + Number(w.improvement_plan) + Number(w.presentation_interview);
      if (Math.abs(sum - 1) > 0.001) {
        throw new TypeError('principal_eligibility_policy.weights must sum to 1.0.');
      }
      if (!Number.isInteger(value.term_years) || value.term_years < 1 || value.term_years > 20) {
        throw new TypeError('principal_eligibility_policy.term_years must be 1-20.');
      }
      if (!Number.isInteger(value.term_warning_days) || value.term_warning_days < 1 || value.term_warning_days > 365) {
        throw new TypeError('principal_eligibility_policy.term_warning_days must be 1-365.');
      }
      if (!Number.isInteger(value.required_semesters) || value.required_semesters < 1 || value.required_semesters > 10) {
        throw new TypeError('principal_eligibility_policy.required_semesters must be 1-10.');
      }
      if (!Number.isInteger(value.min_age) || !Number.isInteger(value.max_age) || value.min_age < 18 || value.max_age > 80 || value.min_age >= value.max_age) {
        throw new TypeError('principal_eligibility_policy age bounds are invalid.');
      }
      if (!Number.isInteger(value.max_experience_years) || value.max_experience_years < 0 || value.max_experience_years > 60) {
        throw new TypeError('principal_eligibility_policy.max_experience_years is invalid.');
      }
      if (!Number.isInteger(value.max_document_bytes) || value.max_document_bytes < 1024 || value.max_document_bytes > 20 * 1024 * 1024) {
        throw new TypeError('principal_eligibility_policy.max_document_bytes must be 1 KB-20 MB.');
      }
      break;
    }
  }
  return value;
}

async function getSetting(key) {
  if (!ALLOWED_KEYS.includes(key)) throw new TypeError(`Unknown setting key: ${key}`);
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  return row ? row.value : DEFAULTS[key];
}

async function getSettings() {
  const rows = await prisma.systemSetting.findMany();
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  return Object.fromEntries(ALLOWED_KEYS.map((key) => [key, stored.has(key) ? stored.get(key) : DEFAULTS[key]]));
}

async function setSetting(key, value, actorId, client = prisma) {
  validateSetting(key, value);
  await client.systemSetting.upsert({
    where: { key },
    create: { key, value, updated_by: actorId },
    update: { value, updated_by: actorId },
  });
  return value;
}

module.exports = { ALLOWED_KEYS, DEFAULTS, getSetting, getSettings, setSetting, validateSetting };
