const prisma = require('../config/prisma');

const DEFAULTS = Object.freeze({
  password_policy: Object.freeze({ min_length: 8, require_uppercase: true, require_lowercase: true, require_digit: true, require_symbol: true }),
  otp_policy: Object.freeze({ enabled: false, ttl_minutes: 10, attempts: 5 }),
  lockout_threshold: Object.freeze({ attempts: 5 }),
  lockout_duration_minutes: Object.freeze({ minutes: 60 }),
  upload_limit_bytes: Object.freeze({ bytes: 50 * 1024 * 1024 }),
  email_gateway_status: Object.freeze({ enabled: false }),
  sms_gateway_status: Object.freeze({ configured: false }),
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
