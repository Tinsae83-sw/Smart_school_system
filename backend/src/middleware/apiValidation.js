/**
 * Shared request-validation schemas built on schemaValidator.validate().
 *
 * These helpers keep the route files readable and guarantee consistent
 * rules (positive integer IDs, pagination bounds, message content limits).
 */

const { validate } = require('./schemaValidator');

// ---------- reusable field specs ----------

const positiveInt = { type: 'integer', required: true, min: 1 };
const optionalPositiveInt = { type: 'integer', min: 1 };

const shortText = (maxLength = 200) => ({ type: 'string', maxLength });
const longText = (maxLength = 5000) => ({ type: 'string', maxLength });
const requiredShortText = (minLength, maxLength = 200) =>
  ({ type: 'string', required: true, minLength, maxLength });
const requiredLongText = (maxLength = 5000) =>
  ({ type: 'string', required: true, minLength: 1, maxLength });

const HHMM_RANGE = /^\d{2}:\d{2}(-\d{2}:\d{2})?$/;
const timeSlot = (required = false) => ({
  type: 'string',
  required,
  maxLength: 20,
  pattern: HHMM_RANGE,
  message: 'must be a valid time slot like "09:00-09:30"'
});

// Reasonable calendar date: parseable, not before 1990, not more than 1 day in the future.
function reasonableDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return 'must be a valid date';
  const min = new Date('1990-01-01').getTime();
  const max = Date.now() + 24 * 60 * 60 * 1000;
  if (t < min || t > max) return 'must be a reasonable date (1990-01-01 to tomorrow)';
  return null;
}

const dateField = (required = false, opts = {}) => ({
  type: 'date',
  required,
  custom: reasonableDate,
  ...opts
});

// ---------- schema builders ----------

/** Validate one or more integer route params (default: id). */
function intParams(...names) {
  const list = names.length ? names : ['id'];
  const fields = {};
  for (const name of list) fields[name] = { ...positiveInt, label: name };
  return { params: { fields } };
}

/** Merge several partial validate() schemas into one. */
function combine(...schemas) {
  const out = {};
  for (const s of schemas) {
    for (const key of ['body', 'params', 'query']) {
      if (!s[key]) continue;
      out[key] = out[key]
        ? { fields: { ...out[key].fields, ...s[key].fields }, strict: out[key].strict || s[key].strict }
        : s[key];
    }
  }
  return out;
}

const paginationQuery = {
  query: {
    fields: {
      page: { type: 'integer', min: 1, max: 100000, label: 'page' },
      limit: { type: 'integer', min: 1, max: 500, label: 'limit' }
    }
  }
};

/**
 * notificationId accepts either "all" or a positive integer.
 * schemaValidator has no union types, so this small middleware handles it.
 */
function notificationIdOrAll(req, res, next) {
  const v = req.body ? req.body.notificationId : undefined;
  if (v === undefined || v === null || v === 'all') return next();
  const n = Number(v);
  if (Number.isInteger(n) && n > 0) return next();
  return res.status(400).json({
    error: 'Validation failed',
    details: ['notificationId: must be "all" or a positive integer']
  });
}

module.exports = {
  validate,
  positiveInt,
  optionalPositiveInt,
  shortText,
  longText,
  requiredShortText,
  requiredLongText,
  timeSlot,
  dateField,
  reasonableDate,
  intParams,
  combine,
  paginationQuery,
  notificationIdOrAll,
  HHMM_RANGE
};
