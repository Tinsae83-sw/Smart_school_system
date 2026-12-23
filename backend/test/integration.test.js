const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', d => process.stderr.write(d));

  const deadline = Date.now() + 45000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {}
    if (Date.now() > deadline) throw new Error('server did not start within 45s');
    await new Promise(r => setTimeout(r, 500));
  }
});

after(() => {
  if (server) server.kill();
});

test('GET /health returns OK', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.status, 'OK');
});

test('GET / returns API info', async () => {
  const res = await fetch(`${BASE}/`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.ok(body.message.includes('Smart School Connect'));
});

test('POST /api/auth/login rejects missing fields', async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.strictEqual(res.status, 400);
});

test('POST /api/auth/login rejects unknown user without side effects', async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'no-such-user@example.invalid', password: 'WrongPass1!' }),
  });
  assert.strictEqual(res.status, 401);
  const body = await res.json();
  assert.ok(body.error);
});

test('protected route rejects requests without a token', async () => {
  const res = await fetch(`${BASE}/api/test`);
  assert.strictEqual(res.status, 401);
});

test('protected route rejects a garbage token', async () => {
  const res = await fetch(`${BASE}/api/test`, {
    headers: { Authorization: 'Bearer not-a-real-token' },
  });
  assert.strictEqual(res.status, 401);
});

test('GET /uploads requires authentication', async () => {
  const res = await fetch(`${BASE}/uploads/nonexistent.png`);
  assert.strictEqual(res.status, 401);
});

test('unknown API route returns 404', async () => {
  const res = await fetch(`${BASE}/api/definitely-not-a-route`);
  assert.strictEqual(res.status, 404);
});

test('POST /api/public/register no longer works', async () => {
  const res = await fetch(`${BASE}/api/public/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.strictEqual(res.status, 404);
});

test('ADMIN can create account types and created accounts can log in', async () => {
  const stamp = Date.now();
  const password = `TestPass1!${stamp}`;
  const loginAdmin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@school.edu', password: 'Password123!' }),
  });
  assert.strictEqual(loginAdmin.status, 200);
  const adminBody = await loginAdmin.json();

  const roles = [
    'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION',
    'DEPARTMENT_HEAD', 'TEACHER', 'STUDENT', 'PARENT',
    'PTSA_REPRESENTATIVE', 'SIC_MEMBER', 'FINANCIAL_OFFICER',
    'REGISTRAR', 'NON_ACADEMIC_STAFF'
  ];

  for (const role of roles) {
    const email = `${role.toLowerCase()}-${stamp}@example.test`;
    const payload = {
      first_name: 'Test',
      middle_name: 'Integration',
      last_name: role.replaceAll('_', '-'),
      email,
      password,
      role,
      employee_id: ['ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD', 'TEACHER', 'NON_ACADEMIC_STAFF'].includes(role)
        ? `${role.slice(0, 3)}-${stamp}`
        : undefined,
      department: role === 'TEACHER' || role === 'DEPARTMENT_HEAD' ? 'Science' : undefined,
      degree_level: role === 'TEACHER' ? 'BACHELOR' : undefined,
      grade_levels: role === 'TEACHER' ? [9] : undefined,
      age: role === 'TEACHER' ? 30 : undefined,
      experience_years: role === 'TEACHER' ? 5 : undefined,
      hire_date: role === 'TEACHER' ? '2020-01-01' : undefined,
      gender: role === 'TEACHER' ? 'MALE' : undefined,
      student_number: role === 'STUDENT' ? `STU-${String(stamp).slice(-4)}-${String(stamp).slice(-4)}` : undefined,
      enrollment_date: role === 'STUDENT' ? '2026-01-01' : undefined,
      current_class_name: role === 'STUDENT' ? 'Grade 9A' : undefined,
      relationship: role === 'PARENT' ? 'Guardian' : undefined,
      position: role === 'PTSA_REPRESENTATIVE' ? 'Representative' : undefined,
      sic_role: role === 'SIC_MEMBER' ? 'Member' : undefined,
      staff_role: role === 'NON_ACADEMIC_STAFF' ? 'SECRETARY' : undefined,
    };

    const create = await fetch(`${BASE}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminBody.token}` },
      body: JSON.stringify(payload),
    });
    assert.strictEqual(create.status, 201, `${role} creation failed: ${await create.text()}`);

    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.strictEqual(login.status, 200, `${role} login failed: ${await login.text()}`);
  }
});

test('non-admin cannot use the admin account-creation endpoint', async () => {
  const stamp = Date.now();
  const res = await fetch(`${BASE}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: 'Unauthorized Test',
      email: `unauthorized-${stamp}@example.test`,
      password: 'TestPass1!',
      role: 'TEACHER',
    }),
  });
  assert.strictEqual(res.status, 401);
});
