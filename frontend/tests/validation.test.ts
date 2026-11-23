import assert from 'node:assert/strict';
import { v, validateForm, validateField, normalizePhone, isValidEmail } from '../src/lib/validation.ts';
import { getFileName } from '../src/lib/fileName.ts';

let passed = 0;
let failed = 0;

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
  assert.equal(r.isValid, true);
  assert.deepEqual(r.errors, {});
});

test('empty required fields fail', () => {
  const r = validateForm({ email: '   ', password: '' }, { email: [v.required('Email'), v.email()], password: [v.required('Password')] });
  assert.equal(r.isValid, false);
  assert.ok(r.errors.email);
  assert.ok(r.errors.password);
});

test('malformed email fails', () => {
  const r = validateForm({ email: 'not-an-email' }, { email: [v.email()] });
  assert.ok(r.errors.email);
});

test('invalid phone fails, valid ET formats pass', () => {
  assert.ok(validateField('abc', [v.phone('Phone')]));
  assert.equal(validateField('0912345678', [v.phone('Phone')]), null);
  assert.equal(validateField('+251912345678', [v.phone('Phone')]), null);
  assert.equal(validateField('+14155552671', [v.phone('Phone')]), null);
});

test('password complexity enforced', () => {
  assert.ok(validateField('weak', [v.password()]));
  assert.equal(validateField('Abcdef1!', [v.password()]), null);
  assert.equal(validateField('', [v.password()]), null); // optional when empty
});

test('confirm mismatch fails', () => {
  const r = validateForm({ p: 'Abcdef1!', c: 'Different1!' }, { c: [v.matches('p', 'Passwords do not match.')] });
  assert.equal(r.errors.c, 'Passwords do not match.');
});

test('numeric bounds enforced', () => {
  assert.ok(validateField('-5', [v.number({ min: 0, max: 100 })]));
  assert.ok(validateField('150', [v.number({ min: 0, max: 100 })]));
  assert.ok(validateField('abc', [v.number({})]));
  assert.ok(validateField('3.5', [v.number({ integer: true })]));
  assert.equal(validateField('85', [v.number({ min: 0, max: 100 })]), null);
});

test('dates validated', () => {
  assert.ok(validateField('not-a-date', [v.date('Date')]));
  assert.equal(validateField('2025-01-01', [v.date('Date')]), null);
  assert.ok(validateField('2020-01-01', [v.dateAfter('start', 'End')], { start: '2021-01-01' }));
});

test('name rejects digits and symbols', () => {
  assert.ok(validateField('John3', [v.name('Name')]));
  assert.ok(validateField('A'.repeat(0) + 'x<script>', [v.name('Name')]));
  assert.equal(validateField('Abebe Kebede', [v.name('Name')]), null);
});

test('enum and pattern validators', () => {
  assert.ok(validateField('BAD', [v.enum(['PRESENT', 'ABSENT', 'LATE'])]));
  assert.equal(validateField('LATE', [v.enum(['PRESENT', 'ABSENT', 'LATE'])]), null);
  assert.ok(validateField('12:60', [v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')]));
  assert.equal(validateField('14:30', [v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')]), null);
});

test('normalizePhone', () => {
  assert.equal(normalizePhone('0912345678'), '+251912345678');
  assert.equal(normalizePhone('0712345678'), '+251712345678');
  assert.equal(normalizePhone('+251 91 234 5678'), '+251912345678');
  assert.equal(normalizePhone('hello'), null);
});

test('isValidEmail', () => {
  assert.ok(isValidEmail('a@b.co'));
  assert.ok(!isValidEmail('a@b'));
  assert.ok(!isValidEmail('a b@c.com'));
});

test('getFileName shows the name the user uploaded', () => {
  assert.equal(getFileName('/uploads/assignments/u5-1798123245243-48829649-work_1.pdf'), 'work_1.pdf');
  assert.equal(getFileName('/uploads/messages/Smart_School-1793478955751-655945386.docx'), 'Smart_School.docx');
  assert.equal(getFileName('https://example.com/homework.pdf?token=x'), 'homework.pdf');
  assert.equal(getFileName('/uploads/materials/unit-2.pdf'), 'unit-2.pdf');
  assert.equal(getFileName('', 'View submission'), 'View submission');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);