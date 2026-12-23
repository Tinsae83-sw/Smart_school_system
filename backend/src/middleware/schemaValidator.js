/**
 * Declarative request validation middleware.
 *
 * Usage:
 *   const { validate } = require('../middleware/schemaValidator');
 *   router.post('/students', validate({
 *     body: {
 *       fields: {
 *         first_name: { type: 'string', required: true, minLength: 2, maxLength: 80, label: 'First name' },
 *         email: { type: 'email', required: true },
 *         fee: { type: 'number', min: 0, max: 1000000 }
 *       },
 *       strict: true // reject unknown keys (mass-assignment protection)
 *     }
 *   }), controller.createStudent);
 *
 * Supported sources: body, params, query.
 * Supported field types: string, number, integer, boolean, array, object,
 *   email, phone, date, password (plus `values`/`enum` for enumerations).
 * Options per field:
 *   required, label, minLength, maxLength, min, max, pattern (RegExp),
 *   values (array for enum), normalize ('trim'|'lower'|'upper'|'phone'),
 *   message (custom override), custom (fn(value, req) => string|null|Promise<string|null>),
 *   strip (true = do not write normalized value back),
 *   each (sub-spec applied to every array item),
 *   fields (sub-schema for object type).
 *
 * Per source options: { fields: {...}, strict: true } — or pass the fields
 * object directly (strict defaults to false).
 *
 * On failure responds 400 with { error: 'Validation failed', details: [...] }
 * matching the format used by teacherValidators.js.
 */

const {
  validatePassword
} = require('./validators');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INTL_PHONE_RE = /^\+\d{8,15}$/;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s'.,-]*$/u;

function isEmpty(value) {
  return value === undefined || value === null ||
    (typeof value === 'string' && value.trim() === '');
}

/**
 * Normalize Ethiopian phone numbers to +251XXXXXXXXX.
 * Accepts: +2519XXXXXXXX, 09XXXXXXXX, 9XXXXXXXX, +2517XXXXXXXX, 07XXXXXXXX, 7XXXXXXXX
 * Also accepts other international +<digits> numbers (returned unchanged).
 * Returns null when the input cannot be interpreted as a phone number.
 */
function normalizePhone(raw) {
  if (typeof raw !== 'string') return raw;
  let digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+')) {
    if (!INTL_PHONE_RE.test(digits)) return null;
    if (!digits.startsWith('+251')) return digits; // keep other intl numbers
    digits = digits.slice(4);
  } else if (digits.startsWith('00')) {
    if (!digits.startsWith('00251')) return null;
    digits = digits.slice(5);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('251')) {
    digits = digits.slice(3);
  }
  // digits should now be 9XXXXXXXX (9 digits starting with 7 or 9)
  if (!/^[79]\d{8}$/.test(digits)) return null;
  return `+251${digits}`;
}

function normalizeValue(value, spec) {
  if (typeof value !== 'string') return value;
  switch (spec.normalize) {
    case 'lower': return value.trim().toLowerCase();
    case 'upper': return value.trim().toUpperCase();
    case 'phone': return normalizePhone(value);
    case 'trim':
    default: return value.trim();
  }
}

async function validateOne(value, spec, req, path, errors, pending, source) {
  const label = spec.label || path;
  const fail = (msg) => errors.push(`${label}: ${msg}`);

  if (isEmpty(value)) {
    if (spec.required) fail(spec.message || `${label} is required`);
    return;
  }

  const type = spec.type || 'string';

  switch (type) {
    case 'string':
    case 'email':
    case 'phone':
    case 'password':
    case 'date': {
      if (typeof value !== 'string') {
        fail(spec.message || `${label} must be a string`);
        return;
      }
      const str = normalizeValue(value, spec);
      if (source && spec.strip !== true && str !== null) source[path] = str;

      if (spec.minLength !== undefined && str.length < spec.minLength) {
        fail(spec.message || `${label} must be at least ${spec.minLength} characters`);
      }
      if (spec.maxLength !== undefined && str.length > spec.maxLength) {
        fail(spec.message || `${label} must be at most ${spec.maxLength} characters`);
      }
      if (spec.pattern && !spec.pattern.test(str)) {
        fail(spec.message || `${label} has an invalid format`);
      }

      if (type === 'email' && !EMAIL_RE.test(str)) {
        fail(spec.message || `${label} must be a valid email address`);
      }
      if (type === 'phone') {
        const normalized = normalizePhone(str);
        const intl = INTL_PHONE_RE.test(str);
        if (normalized === null && !intl) {
          fail(spec.message || `${label} must be a valid phone number (e.g. +251912345678 or 0912345678)`);
        } else if (normalized && source && spec.strip !== true) {
          source[path] = normalized;
        }
      }
      if (type === 'date' && Number.isNaN(new Date(str).getTime())) {
        fail(spec.message || `${label} must be a valid date`);
      }
      if (type === 'password') {
        const pw = validatePassword(str);
        if (!pw.isValid) {
          fail(spec.message || pw.errors.join('; '));
        }
      }
      break;
    }

    case 'number':
    case 'integer': {
      const num = typeof value === 'number' ? value
        : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
      if (Number.isNaN(num)) {
        fail(spec.message || `${label} must be a valid number`);
        return;
      }
      if (type === 'integer' && !Number.isInteger(num)) {
        fail(spec.message || `${label} must be a whole number`);
      }
      if (spec.min !== undefined && num < spec.min) {
        fail(spec.message || `${label} must be at least ${spec.min}`);
      }
      if (spec.max !== undefined && num > spec.max) {
        fail(spec.message || `${label} must be at most ${spec.max}`);
      }
      if (source && spec.strip !== true) source[path] = num;
      break;
    }

    case 'boolean': {
      if (typeof value !== 'boolean') {
        fail(spec.message || `${label} must be true or false`);
      }
      break;
    }

    case 'array': {
      if (!Array.isArray(value)) {
        fail(spec.message || `${label} must be an array`);
        return;
      }
      if (spec.minLength !== undefined && value.length < spec.minLength) {
        fail(spec.message || `${label} must contain at least ${spec.minLength} item(s)`);
      }
      if (spec.maxLength !== undefined && value.length > spec.maxLength) {
        fail(spec.message || `${label} must contain at most ${spec.maxLength} item(s)`);
      }
      if (spec.each) {
        for (let i = 0; i < value.length; i++) {
          const itemSource = Array.isArray(source?.[path]) ? source[path] : null;
          await validateOne(value[i], spec.each, req, `${path}[${i}]`, errors, pending, itemSource);
        }
      }
      break;
    }

    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        fail(spec.message || `${label} must be an object`);
        return;
      }
      if (spec.fields) {
        for (const [key, subSpec] of Object.entries(spec.fields)) {
          await validateOne(value[key], subSpec, req, `${path}.${key}`, errors, pending, value);
        }
      }
      break;
    }

    default:
      break;
  }

  const allowed = spec.values || spec.enum;
  if (Array.isArray(allowed) && !allowed.includes(value)) {
    fail(spec.message || `${label} must be one of: ${allowed.join(', ')}`);
  }

  if (spec.custom) {
    pending.push(Promise.resolve()
      .then(() => spec.custom(value, req))
      .then((result) => {
        if (typeof result === 'string' && result) errors.push(`${label}: ${result}`);
      })
      .catch(() => errors.push(`${label}: validation failed`)));
  }
}

async function validateSource(sourceName, schema, req, res) {
  const source = req[sourceName];
  const spec = schema && typeof schema === 'object' ? schema : {};
  const fields = spec.fields || spec;
  const strict = spec.strict === true;
  const errors = [];
  const pending = [];

  if (source == null || typeof source !== 'object' || Array.isArray(source)) {
    if (Object.keys(fields).length > 0) {
      return res.status(400).json({ error: 'Validation failed', details: [`${sourceName} is required`] });
    }
    return true;
  }

  if (strict) {
    for (const key of Object.keys(source)) {
      if (!(key in fields)) {
        errors.push(`Unexpected field: ${key}`);
      }
    }
  }

  for (const [key, fieldSpec] of Object.entries(fields)) {
    await validateOne(source[key], fieldSpec, req, key, errors, pending, source);
  }

  await Promise.all(pending);

  if (errors.length > 0) {
    res.status(400).json({ error: 'Validation failed', details: errors });
    return false;
  }
  return true;
}

/**
 * Build a validation middleware.
 * @param {object} schema - { body?, params?, query? } each { fields: {...}, strict? }
 */
function validate(schema = {}) {
  return async (req, res, next) => {
    try {
      for (const name of ['body', 'params', 'query']) {
        if (!schema[name]) continue;
        const ok = await validateSource(name, schema[name], req, res);
        if (!ok) return; // response already sent
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  validate,
  normalizePhone,
  normalizeValue,
  EMAIL_RE,
  NAME_RE
};
