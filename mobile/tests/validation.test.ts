import { v, validateForm, validateField, normalizePhone, isValidEmail } from '../src/lib/validation.ts';

let passed = 0;
let failed = 0;

function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

function eq(actual: unknown, expected: unknown, msg: string) {
  if (actual !== expected) throw new Error(`${msg}: expected ${String(expected)}, got ${String(actual)}`);
}

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL - ${name}: ${(err as Error).message}`);
  }
}

console.log('validateForm');
test('valid form passes', () => {
  const r = validateForm(
    { email: 'a@b.com', password: 'Abcdef1!', confirm: 'Abcdef1!', phone: '0912345678', score: '85' },
    {
      email: [v.required('Email'), v.email()],
      password: [v.required('Password'), v.password()],
      confirm: [v.required('Confirm'), v.matches('password', 'Passwords do not match.')],
      phone: [v.phone('Phone')],
      score: [v.number({ label: 'Score', min: 0, max: 100, required: true })],
    }
  );
  eq(r.isValid, true, 'isValid');
  eq(Object.keys(r.errors).length, 0, 'errors empty');
});

test('empty required fields fail', () => {
  const r = validateForm({ email: '   ', password: '' }, { email: [v.required('Email'), v.email()], password: [v.required('Password')] });
  eq(r.isValid, false, 'isValid');
  ok(!!r.errors.email, 'email error');
  ok(!!r.errors.password, 'password error');
});

test('malformed email fails', () => {
  const r = validateForm({ email: 'not-an-email' }, { email: [v.email()] });
  ok(!!r.errors.email, 'email error');
});

test('invalid phone fails, valid ET formats pass', () => {
  ok(!!validateField('abc', [v.phone('Phone')]), 'abc rejected');
  eq(validateField('0912345678', [v.phone('Phone')]), null, '0912...');
  eq(validateField('+251912345678', [v.phone('Phone')]), null, '+2519...');
  eq(validateField('+14155552671', [v.phone('Phone')]), null, 'intl');
});

test('password complexity enforced', () => {
  ok(!!validateField('weak', [v.password()]), 'weak rejected');
  eq(validateField('Abcdef1!', [v.password()]), null, 'strong');
  eq(validateField('', [v.password()]), null, 'empty optional');
});

test('confirm mismatch fails', () => {
  const r = validateForm({ p: 'Abcdef1!', c: 'Different1!' }, { c: [v.matches('p', 'Passwords do not match.')] });
  eq(r.errors.c, 'Passwords do not match.', 'mismatch message');
});

test('numeric bounds enforced', () => {
  ok(!!validateField('-5', [v.number({ min: 0, max: 100 })]), 'negative');
  ok(!!validateField('150', [v.number({ min: 0, max: 100 })]), 'over max');
  ok(!!validateField('abc', [v.number({})]), 'non-numeric');
  ok(!!validateField('3.5', [v.number({ integer: true })]), 'non-integer');
  eq(validateField('85', [v.number({ min: 0, max: 100 })]), null, 'valid');
});

test('dates validated', () => {
  ok(!!validateField('not-a-date', [v.date('Date')]), 'bad date');
  eq(validateField('2025-01-01', [v.date('Date')]), null, 'good date');
  ok(!!validateField('2020-01-01', [v.dateAfter('start', 'End')], { start: '2021-01-01' }), 'end before start');
});

test('name rejects digits and symbols', () => {
  ok(!!validateField('John3', [v.name('Name')]), 'digits');
  ok(!!validateField('Abebe<script>', [v.name('Name')]), 'symbols');
  eq(validateField('Abebe Kebede', [v.name('Name')]), null, 'valid name');
});

test('enum and pattern validators', () => {
  ok(!!validateField('BAD', [v.enum(['PRESENT', 'ABSENT', 'LATE'])]), 'bad enum');
  eq(validateField('LATE', [v.enum(['PRESENT', 'ABSENT', 'LATE'])]), null, 'good enum');
  ok(!!validateField('12:60', [v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')]), 'bad time');
  eq(validateField('14:30', [v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')]), null, 'good time');
});

test('normalizePhone', () => {
  eq(normalizePhone('0912345678'), '+251912345678', '09');
  eq(normalizePhone('0712345678'), '+251712345678', '07');
  eq(normalizePhone('+251 91 234 5678'), '+251912345678', '+251');
  eq(normalizePhone('hello'), null, 'garbage');
});

test('isValidEmail', () => {
  ok(isValidEmail('a@b.co'), 'valid');
  ok(!isValidEmail('a@b'), 'no tld');
  ok(!isValidEmail('a b@c.com'), 'space');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
