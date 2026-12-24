const bcrypt = require('bcrypt');

/**
 * Validate password strength
 */
function validatePassword(password) {
  const errors = [];

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters');
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  if (!/[!@#$%^&*]/.test(password)) {
    errors.push('Password must contain at least one special character (!@#$%^&*)');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validate email format
 */
function validateEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

const ETHIOPIAN_PHONE_RE = /^\+251[79][0-9]{8}$/;
const PERSON_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s'\u2010-\u2015-]*$/u;
const MAX_NAME_PART_LENGTH = 50;

function validatePhone(phone) {
  return typeof phone === 'string' && ETHIOPIAN_PHONE_RE.test(phone);
}

function normalizeNamePart(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function validateNamePart(value) {
  const normalized = normalizeNamePart(value);
  return normalized.length > 0 &&
    normalized.length <= MAX_NAME_PART_LENGTH &&
    PERSON_NAME_RE.test(normalized);
}

function validateSplitName({ first_name, middle_name, last_name }) {
  return [first_name, middle_name, last_name].every(validateNamePart);
}

function buildFullName({ first_name, middle_name, last_name }) {
  return [first_name, middle_name, last_name].map(normalizeNamePart).join(' ');
}

/**
 * Validate student number format
 */
function validateStudentNumber(studentNumber) {
  const pattern = /^STU-\d{4}-\d{4}$/;
  return pattern.test(studentNumber);
}

/**
 * Sanitize string input
 */
function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  return str.trim().replace(/[<>]/g, '');
}

/**
 * Validate date format
 */
function validateDate(dateString) {
  const date = new Date(dateString);
  return !isNaN(date.getTime());
}

/**
 * Validate relationship type
 */
function validateRelationship(relationship) {
  const validRelationships = ['Father', 'Mother', 'Guardian'];
  return validRelationships.includes(relationship);
}

/**
 * Validate role
 */
function validateRole(role) {
  const validRoles = ['TEACHER', 'STUDENT', 'PARENT', 'ADMIN'];
  return validRoles.includes(role);
}

module.exports = {
  validatePassword,
  validateEmail,
  validatePhone,
  validateStudentNumber,
  sanitizeString,
  validateDate,
  validateRelationship,
  validateRole,
  ETHIOPIAN_PHONE_RE,
  PERSON_NAME_RE,
  normalizeNamePart,
  validateNamePart,
  validateSplitName,
  buildFullName
};
