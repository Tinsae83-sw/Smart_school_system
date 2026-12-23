const crypto = require('crypto');
const {
  validateEmail,
  validatePassword,
  validatePhone,
  validateSplitName,
  normalizeNamePart,
  buildFullName,
} = require('../middleware/validators');

const ALLOWED_GENDERS = ['MALE', 'FEMALE'];

/**
 * Generates a cryptographically random strong password meeting policy requirements.
 */
function generateStrongPassword(length = 12) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!&*';
  const all = upper + lower + digits + symbols;

  const pick = (chars) => chars[crypto.randomInt(0, chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function validateSeniorStaffAge(age, { required = true } = {}) {
  if (age === undefined || age === null || age === '') {
    return required ? { valid: false, error: 'Age is required and must be greater than 20.' } : { valid: true, value: null };
  }
  const parsed = Number(age);
  if (!Number.isInteger(parsed) || parsed <= 20 || parsed > 100) {
    return { valid: false, error: 'Senior staff age must be a whole number greater than 20 (21-100).' };
  }
  return { valid: true, value: parsed };
}

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseNonNegativeInt(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : null;
}

function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseTimeOrDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value.trim())) {
    const normalized = value.trim().length === 5 ? `${value.trim()}:00` : value.trim();
    const date = new Date(`1970-01-01T${normalized}.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return parseValidDate(value);
}

function normalizeTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isFlexiblePhoneValid(phone) {
  const trimmed = normalizeTrimmedString(phone);
  if (!trimmed) return true;
  if (validatePhone(trimmed)) return true;
  return /^(\+?\d[\d\s-]{7,17}\d)$/.test(trimmed);
}

function validateStaffBase({ first_name, middle_name, last_name, full_name, email, phone_number, password, isCreate = true }) {
  const errors = [];
  const cleanEmail = normalizeTrimmedString(email).toLowerCase();

  if (full_name !== undefined) {
    errors.push('Use first_name, middle_name, and last_name; full_name is read-only.');
  } else {
    if (!validateSplitName({ first_name, middle_name, last_name })) {
      errors.push('first_name, middle_name, and last_name are required and must be valid.');
    } else if (buildFullName({ first_name, middle_name, last_name }).length > 150) {
      errors.push('The combined name must be 150 characters or fewer.');
    }
  }

  if (isCreate || email !== undefined) {
    if (!cleanEmail || !validateEmail(cleanEmail) || cleanEmail.length > 100) {
      errors.push('A valid email address (max 100 characters) is required.');
    }
  }

  if (phone_number !== undefined && normalizeTrimmedString(phone_number) !== '') {
    if (!isFlexiblePhoneValid(phone_number) || normalizeTrimmedString(phone_number).length > 20) {
      errors.push('Phone number must be valid (e.g. +251911000000) and 20 characters or fewer.');
    }
  }

  if (isCreate && password !== undefined && String(password).length > 0) {
    const pwCheck = validatePassword(String(password));
    if (!pwCheck.isValid) {
      errors.push(...pwCheck.errors);
    }
  }

  return errors;
}

module.exports = {
  ALLOWED_GENDERS,
  generateStrongPassword,
  validateSeniorStaffAge,
  validateEmail,
  validatePassword,
  validatePhone,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  parseTimeOrDate,
  normalizeTrimmedString,
  normalizeNamePart,
  validateSplitName,
  buildFullName,
  isFlexiblePhoneValid,
  validateStaffBase,
};
