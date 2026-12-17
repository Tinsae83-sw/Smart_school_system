/**
 * Safe logging helpers.
 *
 * Anything passed through `sanitize`/`logError` has secrets (passwords,
 * tokens, API keys, credentials) and oversized payloads redacted before
 * reaching stdout or any log transport.
 */

const REDACTED = '[REDACTED]';
const MAX_STRING_LENGTH = 1000;
const MAX_DEPTH = 4;

const SENSITIVE_KEY = /pass(word|wd)?|pwd|token|secret|authorization|api[-_]?key|private[-_]?key|credential|session|jwt|bearer|cookie|otp/i;
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const URL_CREDENTIALS_PATTERN = /(\/\/)[^\s/@:]+:[^\s/@]+@/g;
const KV_SECRET_PATTERN = /((?:pass(?:word|wd)?|pwd|token|secret|api[-_]?key|authorization|credential)=)[^\s&"']+/gi;

function redactString(value) {
  if (typeof value !== 'string') return value;
  const redacted = value
    .replace(JWT_PATTERN, REDACTED)
    .replace(BEARER_PATTERN, `Bearer ${REDACTED}`)
    .replace(URL_CREDENTIALS_PATTERN, `$1${REDACTED}@`)
    .replace(KV_SECRET_PATTERN, `$1${REDACTED}`);
  return redacted.length > MAX_STRING_LENGTH
    ? `${redacted.slice(0, MAX_STRING_LENGTH)}…[truncated]`
    : redacted;
}

function sanitizeError(err, depth = 0) {
  const safe = {
    name: err.name || 'Error',
    message: redactString(err.message || '')
  };
  if (err.code) safe.code = err.code;
  const status = err.status || err.statusCode;
  if (status) safe.status = status;
  if (err.meta !== undefined) safe.meta = sanitize(err.meta, depth + 1);
  if (err.cause !== undefined) safe.cause = sanitize(err.cause, depth + 1);
  if (typeof err.stack === 'string') safe.stack = redactString(err.stack);
  return safe;
}

function sanitize(value, depth = 0) {
  if (value === null || value === undefined) return value;

  const type = typeof value;
  if (type === 'string') return redactString(value);
  if (type !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[TRUNCATED]';
  if (value instanceof Error) return sanitizeError(value, depth + 1);
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : sanitize(val, depth + 1);
  }
  return out;
}

/**
 * Log an error safely: name/message/code/stack with secrets and PII redacted.
 * @param {string} context short label, e.g. 'Login error'
 * @param {unknown} err error or value to log
 */
function logError(context, err) {
  console.error(`[${context}]`, err instanceof Error ? sanitizeError(err) : sanitize(err));
}

module.exports = { sanitize, sanitizeError, logError, REDACTED };
