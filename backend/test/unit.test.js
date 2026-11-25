const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validatePassword,
  validateEmail,
  validatePhone,
  validateStudentNumber,
  sanitizeString,
  validateDate,
  validateRelationship,
  validateRole
} = require('../src/middleware/validators');

const { sanitize, sanitizeError, REDACTED } = require('../src/utils/safeLog');
const { isAllowedExtension, matchesSignature } = require('../src/utils/uploadSecurity');
const {
  averageBySubject,
  averageOf,
  markToPercentage,
  monthlyAverages,
  roundOrNull,
  toPercentage
} = require('../src/utils/scores');
const {
  generatePassword,
  parsePagination,
  sanitizeUser,
  isValidEmail,
  isValidPhone,
  toTitleCase
} = require('../src/utils/helpers');
const { isTransientDbError, withDbRetry } = require('../src/utils/dbRetry');
const { getRoleIdCode } = require('../src/utils/employeeId');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../src/config/jwt');
const { rateLimitKey } = require('../src/utils/rateLimitKey');
const { assertDemoSeedAllowed } = require('../src/utils/demoSeedGuard');

// ---------------- validators ----------------

test('validatePassword accepts a strong password', () => {
  const result = validatePassword('Str0ng!Pass');
  assert.equal(result.isValid, true);
  assert.deepEqual(result.errors, []);
});

test('validatePassword rejects weak passwords with reasons', () => {
  const result = validatePassword('short');
  assert.equal(result.isValid, false);
  assert.ok(result.errors.length >= 4);
});

test('validateEmail validates email format', () => {
  assert.equal(validateEmail('user@school.edu'), true);
  assert.equal(validateEmail('not-an-email'), false);
  assert.equal(validateEmail('user@domain'), false);
});

test('validatePhone validates Ethiopian phone format', () => {
  assert.equal(validatePhone('+251912345678'), true);
  assert.equal(validatePhone('0912345678'), false);
  assert.equal(validatePhone('+25191234567'), false);
});

test('validateStudentNumber validates STU-YYYY-NNNN format', () => {
  assert.equal(validateStudentNumber('STU-2024-0001'), true);
  assert.equal(validateStudentNumber('STU-24-0001'), false);
  assert.equal(validateStudentNumber('2024-0001'), false);
});

test('sanitizeString trims and strips angle brackets', () => {
  assert.equal(sanitizeString('  <b>hello</b>  '), 'bhello/b');
  assert.equal(sanitizeString(42), 42);
});

test('validateDate accepts parseable dates only', () => {
  assert.equal(validateDate('2025-01-01'), true);
  assert.equal(validateDate('not-a-date'), false);
});

test('validateRelationship and validateRole enforce allowlists', () => {
  assert.equal(validateRelationship('Father'), true);
  assert.equal(validateRelationship('Sibling'), false);
  assert.equal(validateRole('TEACHER'), true);
  assert.equal(validateRole('HACKER'), false);
});

// ---------------- safeLog ----------------

test('sanitize redacts sensitive keys at any depth', () => {
  const input = {
    username: 'alice',
    password: 'secret123',
    nested: { api_key: 'abc', note: 'ok' },
    items: [{ token: 'tok', value: 1 }]
  };
  const out = sanitize(input);
  assert.equal(out.username, 'alice');
  assert.equal(out.password, REDACTED);
  assert.equal(out.nested.api_key, REDACTED);
  assert.equal(out.nested.note, 'ok');
  assert.equal(out.items[0].token, REDACTED);
  assert.equal(out.items[0].value, 1);
});

test('sanitize redacts JWTs and bearer tokens inside strings', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
  const out = sanitize(`token=${jwt} Bearer abc.def.ghi`);
  assert.ok(!out.includes(jwt));
  assert.ok(!out.includes('abc.def.ghi'));
});

test('sanitizeError keeps name/message but strips secrets', () => {
  const err = new Error('login failed for password=hunter2');
  err.code = 'AUTH_FAIL';
  const out = sanitizeError(err);
  assert.equal(out.name, 'Error');
  assert.equal(out.code, 'AUTH_FAIL');
  assert.ok(!out.message.includes('hunter2'));
});

// ---------------- uploadSecurity ----------------

test('matchesSignature validates magic bytes per mimetype', () => {
  assert.equal(matchesSignature(Buffer.from('%PDF-1.7 rest'), 'application/pdf'), true);
  assert.equal(matchesSignature(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2]), 'image/png'), true);
  assert.equal(matchesSignature(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), 'image/jpeg'), true);
  assert.equal(matchesSignature(Buffer.from('GIF89a....'), 'image/gif'), true);
  assert.equal(matchesSignature(Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 '), 'image/webp'), true);
  assert.equal(matchesSignature(Buffer.from('PK\x03\x04rest'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), true);
  assert.equal(matchesSignature(Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), 'application/msword'), true);
  assert.equal(matchesSignature(Buffer.from('\x00\x00\x00\x18ftypmp42'), 'video/mp4'), true);
  assert.equal(matchesSignature(Buffer.from('plain text content'), 'text/plain'), true);
});

test('matchesSignature rejects content that does not match declared type', () => {
  assert.equal(matchesSignature(Buffer.from('<html><script>alert(1)</script>'), 'application/pdf'), false);
  assert.equal(matchesSignature(Buffer.from('MZ\x90\x00'), 'image/png'), false);
});

test('isAllowedExtension enforces the extension allowlist', () => {
  assert.equal(isAllowedExtension('report.pdf'), true);
  assert.equal(isAllowedExtension('photo.JPG'), true);
  assert.equal(isAllowedExtension('evil.html'), false);
  assert.equal(isAllowedExtension('evil.exe'), false);
  assert.equal(isAllowedExtension('noext'), false);
});

// ---------------- helpers ----------------

test('generatePassword returns requested length from allowed charset', () => {
  const pw = generatePassword(16);
  assert.equal(pw.length, 16);
  assert.match(pw, /^[A-Za-z0-9!@#$%^&*]+$/);
});

test('parsePagination computes page/limit/offset', () => {
  assert.deepEqual(parsePagination({ page: '3', limit: '25' }), { page: 3, limit: 25, offset: 50 });
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10, offset: 0 });
});

test('sanitizeUser strips password_hash', () => {
  const user = { user_id: 1, email: 'a@b.c', password_hash: 'secret' };
  const out = sanitizeUser(user);
  assert.equal(out.password_hash, undefined);
  assert.equal(out.email, 'a@b.c');
});

test('isValidEmail / isValidPhone / toTitleCase', () => {
  assert.equal(isValidEmail('a@b.co'), true);
  assert.equal(isValidEmail('bad'), false);
  assert.equal(isValidPhone('+251911223344'), true);
  assert.equal(toTitleCase('hello world'), 'Hello World');
});

// ---------------- dbRetry ----------------

test('isTransientDbError detects transient codes and messages', () => {
  assert.equal(isTransientDbError({ code: 'P1001' }), true);
  assert.equal(isTransientDbError({ code: 'ECONNRESET' }), true);
  assert.equal(isTransientDbError({ message: 'server has closed the connection' }), true);
  assert.equal(isTransientDbError({ code: 'P2002', message: 'Unique constraint failed' }), false);
  assert.equal(isTransientDbError(null), false);
});

test('withDbRetry retries transient errors then succeeds', async () => {
  let calls = 0;
  const result = await withDbRetry(async () => {
    calls += 1;
    if (calls < 3) {
      const err = new Error('timed out');
      err.code = 'P1002';
      throw err;
    }
    return 'ok';
  }, { retries: 3, delayMs: 1 });
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
});

test('withDbRetry does not retry permanent errors', async () => {
  let calls = 0;
  await assert.rejects(
    withDbRetry(async () => {
      calls += 1;
      const err = new Error('Unique constraint failed');
      err.code = 'P2002';
      throw err;
    }, { retries: 3, delayMs: 1 }),
    /Unique constraint/
  );
  assert.equal(calls, 1);
});

// ---------------- employeeId ----------------

test('getRoleIdCode maps known roles and defaults to STF', () => {
  assert.equal(getRoleIdCode('TEACHER'), 'TCH');
  assert.equal(getRoleIdCode('PRINCIPAL'), 'PRI');
  assert.equal(getRoleIdCode('UNKNOWN_ROLE'), 'STF');
});

// ---------------- rate limit key ----------------

test('rateLimitKey counts signed-in users one by one and everyone else by address', () => {
  const token = jwt.sign({ userId: 42 }, JWT_SECRET);
  const forged = jwt.sign({ userId: 42 }, 'another-secret');
  const keyFor = (headers, query = {}) => rateLimitKey({ headers, query, ip: '10.0.0.1' });

  assert.equal(keyFor({ authorization: `Bearer ${token}` }), 'user:42');
  assert.equal(keyFor({ authorization: 'Bearer cookie-session', cookie: `sts_session=${token}` }), 'user:42');
  assert.equal(keyFor({}, { token }), 'user:42');
  assert.equal(keyFor({ authorization: `Bearer ${forged}` }), 'ip:10.0.0.1');
  assert.equal(keyFor({}), 'ip:10.0.0.1');
});

// ---------------- demo seed guard ----------------

test('demo accounts are not seeded in production unless asked for explicitly', () => {
  assert.throws(() => assertDemoSeedAllowed({ NODE_ENV: 'production' }), /not created in production/);
  assert.throws(() => assertDemoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: 'false' }));
  assert.doesNotThrow(() => assertDemoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: 'true' }));
  assert.doesNotThrow(() => assertDemoSeedAllowed({ NODE_ENV: 'development' }));
  assert.doesNotThrow(() => assertDemoSeedAllowed({}));
});

// ---------------- scores ----------------

test('toPercentage uses the maximum of the assessment', () => {
  assert.equal(toPercentage(45, 50), 90);
  assert.equal(toPercentage('8', '10'), 80);
  assert.equal(toPercentage(0, 20), 0);
  assert.equal(toPercentage(12, 10), 100);
  assert.equal(toPercentage(null, 10), null);
  assert.equal(toPercentage(5, 0), null);
  assert.equal(markToPercentage({ type: 'MID', score: 27 }), 90);
  assert.equal(markToPercentage({ type: 'SOMETHING', score: 70 }), 70);
});

test('averages stay null when there is nothing to average', () => {
  assert.equal(averageOf([]), null);
  assert.equal(averageOf([null, undefined]), null);
  assert.equal(averageOf([80, null, 90]), 85);
  assert.equal(roundOrNull(null), null);
  assert.equal(roundOrNull(84.5), 85);
});

test('averageBySubject averages scores instead of adding them up', () => {
  const result = averageBySubject([
    { subject: 'Physics', percent: 60 },
    { subject: 'Maths', percent: 80 },
    { subject: 'Maths', percent: 90 },
    { subject: 'Maths', percent: null },
    { subject: 'History', percent: null }
  ]);
  assert.deepEqual(result, [
    { subject: 'Maths', average: 85, assessments: 2 },
    { subject: 'Physics', average: 60, assessments: 1 }
  ]);
});

test('monthlyAverages lists only months with grades, oldest first', () => {
  const items = [
    { date: '2026-12-02T08:00:00Z', percent: 90 },
    { date: '2026-10-05T08:00:00Z', percent: 70 },
    { date: '2026-10-20T08:00:00Z', percent: 80 },
    { date: '2026-09-01T08:00:00Z', percent: 50 },
    { date: '2026-11-01T08:00:00Z', percent: null }
  ];
  assert.deepEqual(monthlyAverages(items, 2), [
    { period: '2026-10', month: 'Oct', score: 75 },
    { period: '2026-12', month: 'Dec', score: 90 }
  ]);
  assert.deepEqual(monthlyAverages([]), []);
});
