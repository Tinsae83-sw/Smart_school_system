/**
 * Unit tests for backend validation middleware and primitives.
 * Run: node test-validation.js  (or npm run test:validation)
 * No database or server required — uses mock req/res objects.
 */
const assert = require('assert');
const { validate, normalizePhone } = require('./src/middleware/schemaValidator');
const {
  validatePassword,
  validateEmail,
  validatePhone,
  validateStudentNumber,
  validateDate,
  validateRelationship,
  validateRole
} = require('./src/middleware/validators');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok - ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL - ${name}: ${err.message}`);
  }
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

function run(middleware, req) {
  return new Promise((resolve) => {
    const res = mockRes();
    middleware(req, res, (err) => resolve({ err, res, nexted: true }));
    // If middleware sent a response without next(), resolve via res.json spy
    const origJson = res.json.bind(res);
    res.json = (p) => { origJson(p); resolve({ err: null, res, nexted: false }); return res; };
  });
}

async function asyncTests() {
  console.log('schemaValidator.validate');

  const schema = {
    body: {
      fields: {
        email: { type: 'email', required: true, normalize: 'lower' },
        password: { type: 'password' },
        age: { type: 'integer', min: 1, max: 120 },
        phone: { type: 'phone' },
        role: { type: 'string', values: ['STUDENT', 'PARENT', 'TEACHER'] },
        name: { type: 'string', required: true, minLength: 2, maxLength: 80 }
      },
      strict: true
    },
    params: { fields: { id: { type: 'integer', required: true } } }
  };
  const mw = validate(schema);

  {
    const { res, nexted } = await run(mw, { body: {}, params: { id: '1' } });
    assert.strictEqual(nexted, false);
    assert.strictEqual(res.statusCode, 400);
    assert.ok(res.body.details.length > 0);
    passed++; console.log('  ok - rejects empty body');
  }

  await test('accepts valid payload and normalizes', async () => {
    const req = {
      body: {
        email: '  Student@Example.COM ',
        password: 'Abcdef1!',
        age: '17',
        phone: '0912345678',
        role: 'STUDENT',
        name: 'Abebe Kebede'
      },
      params: { id: '42' }
    };
    const { res, nexted } = await run(mw, req);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(nexted, true);
    assert.strictEqual(req.body.email, 'student@example.com');
    assert.strictEqual(req.body.phone, '+251912345678');
    assert.strictEqual(req.body.age, 17);
    assert.strictEqual(req.params.id, 42);
  });

  await test('rejects malformed email', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'not-an-email', name: 'Valid Name' },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.strictEqual(res.statusCode, 400);
    assert.ok(res.body.details.some((d) => /email/i.test(d)));
  });

  await test('rejects weak password', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name', password: 'weak' },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /password/i.test(d)));
  });

  await test('rejects out-of-range integer', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name', age: 500 },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /age/i.test(d)));
  });

  await test('rejects invalid enum value', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name', role: 'SUPERUSER' },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /role/i.test(d)));
  });

  await test('rejects unknown keys in strict mode (mass assignment)', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name', is_admin: true },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /Unexpected field/i.test(d)));
  });

  await test('rejects whitespace-only required string', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: '   ' },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /name/i.test(d)));
  });

  await test('rejects invalid phone', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name', phone: 'abc123' },
      params: { id: '1' }
    });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /phone/i.test(d)));
  });

  await test('rejects non-integer param', async () => {
    const { res, nexted } = await run(mw, {
      body: { email: 'a@b.com', name: 'Valid Name' },
      params: { id: 'abc' }
    });
    assert.strictEqual(nexted, false);
    assert.strictEqual(res.statusCode, 400);
  });

  await test('nested array/object validation', async () => {
    const nested = validate({
      body: {
        fields: {
          grades: {
            type: 'array', required: true,
            each: { type: 'object', fields: {
              student_id: { type: 'integer', required: true },
              score: { type: 'number', min: 0, max: 100, required: true }
            } }
          }
        }
      }
    });
    const bad = await run(nested, { body: { grades: [{ student_id: 'x', score: 150 }] } });
    assert.strictEqual(bad.nexted, false);
    assert.ok(bad.res.body.details.length >= 2);

    const good = await run(nested, { body: { grades: [{ student_id: 1, score: 85 }] } });
    assert.strictEqual(good.nexted, true);
  });

  await test('async custom validator', async () => {
    const mw2 = validate({
      body: { fields: { code: { type: 'string', custom: async () => 'Code is taken' } } }
    });
    const { res, nexted } = await run(mw2, { body: { code: 'X' } });
    assert.strictEqual(nexted, false);
    assert.ok(res.body.details.some((d) => /Code is taken/.test(d)));
  });

  console.log('\nnormalizePhone');
  test('normalizes 09... to +2519...', () => assert.strictEqual(normalizePhone('0912345678'), '+251912345678'));
  test('normalizes 07... to +2517...', () => assert.strictEqual(normalizePhone('0712345678'), '+251712345678'));
  test('normalizes +251...', () => assert.strictEqual(normalizePhone('+251 91 234 5678'), '+251912345678'));
  test('keeps other intl numbers', () => assert.strictEqual(normalizePhone('+14155552671'), '+14155552671'));
  test('rejects garbage', () => assert.strictEqual(normalizePhone('hello'), null));
  test('rejects wrong length', () => assert.strictEqual(normalizePhone('09123'), null));

  console.log('\nvalidators.js primitives');
  test('validatePassword accepts strong', () => assert.strictEqual(validatePassword('Abcdef1!').isValid, true));
  test('validatePassword rejects weak', () => assert.strictEqual(validatePassword('abc').isValid, false));
  test('validateEmail', () => { assert.ok(validateEmail('a@b.co')); assert.ok(!validateEmail('a@b')); });
  test('validatePhone strict +251', () => { assert.ok(validatePhone('+251912345678')); assert.ok(!validatePhone('0912345678')); });
  test('validateStudentNumber', () => { assert.ok(validateStudentNumber('STU-2024-0001')); assert.ok(!validateStudentNumber('stu-1')); });
  test('validateDate', () => { assert.ok(validateDate('2024-01-01')); assert.ok(!validateDate('not-a-date')); });
  test('validateRelationship', () => { assert.ok(validateRelationship('Father')); assert.ok(!validateRelationship('Boss')); });
  test('validateRole', () => { assert.ok(validateRole('TEACHER')); assert.ok(!validateRole('HACKER')); });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

asyncTests().catch((err) => { console.error(err); process.exit(1); });
