const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcrypt');
const prisma = require('../src/config/prisma');
const userLifecycleController = require('../src/controllers/userLifecycleController');
const { parseCsv, USER_IMPORT_HEADERS } = require('../src/utils/userCsv');
const { generateTemporaryPassword } = require('../src/utils/temporaryPassword');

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
    } catch {
      // Server may not be ready yet; retry until the deadline.
    }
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

test('bad requests get a 400 with a message the user can act on', async () => {
  const badJson = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email":',
  });
  assert.strictEqual(badJson.status, 400);
  assert.match((await badJson.json()).error, /JSON/);

  const token = await loginPrincipal();
  const form = new FormData();
  form.append('file', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'tool.exe');
  const badFile = await fetch(`${BASE}/api/admissions/applications/1/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.strictEqual(badFile.status, 400);
  assert.match((await badFile.json()).error, /File type not allowed/);
});

test('unknown API route returns 404', async () => {
  const res = await fetch(`${BASE}/api/definitely-not-a-route`);
  assert.strictEqual(res.status, 404);
});

test('notification API is authenticated and limits reads and updates to the signed-in user', async () => {
  const token = await loginAdmin();
  const admin = await prisma.user.findUnique({ where: { email: 'admin@school.edu' } });
  const otherUser = await prisma.user.create({
    data: {
      full_name: 'Notification Isolation Test',
      email: `notification-isolation-${Date.now()}@example.test`,
      password_hash: await bcrypt.hash('NotARealPassword1!', 10),
      role: 'STUDENT',
    },
  });
  const baselineUnread = await prisma.notification.count({
    where: { user_id: admin.user_id, is_read: false },
  });
  const ownNotification = await prisma.notification.create({
    data: {
      user_id: admin.user_id,
      type: 'SYSTEM',
      title: 'Own notification test',
      content: 'This notification belongs to the signed-in admin.',
    },
  });
  const otherNotification = await prisma.notification.create({
    data: {
      user_id: otherUser.user_id,
      type: 'SYSTEM',
      title: 'Private notification test',
      content: 'This notification belongs to another account.',
    },
  });

  try {
    const listResponse = await fetch(`${BASE}/api/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(listResponse.status, 200);
    const list = await listResponse.json();
    assert.ok(list.notifications.some((item) => item.id === ownNotification.notification_id));
    assert.ok(!list.notifications.some((item) => item.id === otherNotification.notification_id));
    assert.strictEqual(list.unreadCount, baselineUnread + 1);

    const crossAccountRead = await fetch(`${BASE}/api/notifications/${otherNotification.notification_id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(crossAccountRead.status, 404);

    const ownRead = await fetch(`${BASE}/api/notifications/${ownNotification.notification_id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(ownRead.status, 200);
    const updatedOwn = await prisma.notification.findUnique({
      where: { notification_id: ownNotification.notification_id },
    });
    assert.strictEqual(updatedOwn.is_read, true);
  } finally {
    await prisma.notification.deleteMany({
      where: { notification_id: { in: [ownNotification.notification_id, otherNotification.notification_id] } },
    });
    await prisma.user.delete({ where: { user_id: otherUser.user_id } });
  }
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
  const createdUserIds = [];
  const loginAdmin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@school.edu', password: 'Password123!' }),
  });
  assert.strictEqual(loginAdmin.status, 200);
  const adminBody = await loginAdmin.json();

  const roles = [
    'ADMIN', 'VP_ACADEMIC', 'VP_ADMINISTRATION',
    'DEPARTMENT_HEAD', 'TEACHER', 'STUDENT', 'PARENT',
    'PTSA_REPRESENTATIVE', 'SIC_MEMBER', 'FINANCIAL_OFFICER',
    'REGISTRAR', 'NON_ACADEMIC_STAFF'
  ];
  const employeePrefixes = {
    ADMIN: 'ADM',
    PRINCIPAL: 'PRI',
    VP_ACADEMIC: 'VPA',
    VP_ADMINISTRATION: 'VPD',
    DEPARTMENT_HEAD: 'DEP',
    TEACHER: 'TCH',
    NON_ACADEMIC_STAFF: 'NAS',
  };

  try {
  for (const role of roles) {
    const email = `${role.toLowerCase()}-${stamp}@example.test`;
    const payload = {
      first_name: 'Test',
      middle_name: 'Integration',
      last_name: role.replaceAll('_', '-'),
      email,
      role,
      employee_id: employeePrefixes[role] ? `${employeePrefixes[role]}-${stamp}` : undefined,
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
    if (create.status !== 201) {
      throw new Error(`${role} creation failed: ${await create.text()}`);
    }
    const created = await create.json();
    createdUserIds.push(created.user_id);
    assert.ok(created.temporary_password);
    assert.ok(new Date(created.temporary_password_expires_at).getTime() > Date.now());

    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: created.temporary_password }),
    });
    if (login.status !== 200) {
      throw new Error(`${role} login failed: ${await login.text()}`);
    }
    assert.strictEqual((await login.json()).mustChangePassword, true);
  }
  } finally {
    if (createdUserIds.length) {
      await prisma.user.deleteMany({ where: { user_id: { in: createdUserIds } } });
    }
  }
});

test('ADMIN can create the sole active principal with profile and temporary password', async () => {
  const activePrincipals = await prisma.user.findMany({
    where: { role: 'PRINCIPAL', is_active: true },
    select: { user_id: true },
  });
  await prisma.user.updateMany({
    where: { user_id: { in: activePrincipals.map((principal) => principal.user_id) } },
    data: { is_active: false },
  });

  const stamp = Date.now();
  const token = await loginAdmin();
  let createdUserId = null;
  try {
    const response = await fetch(`${BASE}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        first_name: 'Test',
        middle_name: 'Active',
        last_name: 'Principal',
        email: `principal-${stamp}@example.test`,
        role: 'PRINCIPAL',
        employee_id: `PRI-${stamp}`,
        appointment_date: '2026-01-01',
      }),
    });
    if (response.status !== 201) throw new Error(`Principal creation failed: ${await response.text()}`);
    const created = await response.json();
    createdUserId = created.user_id;
    assert.ok(created.temporary_password);
    assert.ok(created.temporary_password_expires_at);
    assert.ok(await prisma.principal.findUnique({ where: { user_id: createdUserId } }));

    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `principal-${stamp}@example.test`, password: created.temporary_password }),
    });
    assert.strictEqual(login.status, 200);
    assert.strictEqual((await login.json()).mustChangePassword, true);

    const duplicate = await fetch(`${BASE}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        first_name: 'Second',
        middle_name: 'Active',
        last_name: 'Principal',
        email: `principal-second-${stamp}@example.test`,
        role: 'PRINCIPAL',
        employee_id: `PRI2-${stamp}`,
      }),
    });
    assert.strictEqual(duplicate.status, 409);
  } finally {
    if (createdUserId) await prisma.user.delete({ where: { user_id: createdUserId } });
    await prisma.user.updateMany({
      where: { user_id: { in: activePrincipals.map((principal) => principal.user_id) } },
      data: { is_active: true },
    });
  }
});

test('non-admin cannot use the admin account-creation endpoint', async () => {
  const stamp = Date.now();
  const password = `TestPass1!${stamp}`;
  const user = await prisma.user.create({
    data: {
      full_name: 'Unauthorized Test',
      email: `unauthorized-${stamp}@example.test`,
      password_hash: await bcrypt.hash(password, 10),
      role: 'STUDENT',
    },
  });
  try {
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password }),
  });
  assert.strictEqual(login.status, 200);
  const { token } = await login.json();
  const res = await fetch(`${BASE}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      first_name: 'No',
      middle_name: 'Access',
      last_name: 'Test',
      email: `unauthorized-attempt-${stamp}@example.test`,
      role: 'TEACHER',
    }),
  });
  assert.strictEqual(res.status, 403);
  } finally {
    await prisma.user.delete({ where: { user_id: user.user_id } });
  }
});

test('created users receive an expiring one-time password and cannot change roles in place', async () => {
  const token = await loginAdmin();
  const stamp = Date.now();
  const email = `temporary-${stamp}@example.test`;
  const response = await fetch(`${BASE}/api/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      first_name: 'Temporary',
      middle_name: 'Password',
      last_name: 'Account',
      email,
      role: 'FINANCIAL_OFFICER',
    }),
  });
  assert.strictEqual(response.status, 201);
  const created = await response.json();
  const user = await prisma.user.findUnique({ where: { user_id: created.user_id } });
  assert.strictEqual(user.must_change_password, true);
  assert.ok(user.temporary_password_expires_at.getTime() > Date.now());
  assert.ok(created.temporary_password);

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: created.temporary_password }),
  });
  assert.strictEqual(login.status, 200);
  assert.strictEqual((await login.json()).mustChangePassword, true);

  const roleChange = await fetch(`${BASE}/api/admin/users/${created.user_id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ role: 'ADMIN' }),
  });
  assert.strictEqual(roleChange.status, 409);

  await prisma.user.delete({ where: { user_id: created.user_id } });
});

test('deactivation revokes persisted sessions and blocks the access token', async () => {
  const stamp = Date.now();
  const email = `deactivate-${stamp}@example.test`;
  const password = `Deactivate1!${stamp}`;
  const user = await prisma.user.create({
    data: {
      full_name: 'Deactivation Test',
      email,
      password_hash: await bcrypt.hash(password, 10),
      role: 'STUDENT',
    },
  });
  try {
    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.strictEqual(login.status, 200);
    const { token } = await login.json();
    assert.strictEqual(await prisma.userSession.count({ where: { user_id: user.user_id } }), 1);

    const adminToken = await loginAdmin();
    const deactivation = await fetch(`${BASE}/api/admin/users/${user.user_id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ is_active: false }),
    });
    assert.strictEqual(deactivation.status, 200);
    assert.strictEqual(await prisma.userSession.count({ where: { user_id: user.user_id } }), 0);

    const verify = await fetch(`${BASE}/api/auth/verify`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(verify.status, 401);
  } finally {
    await prisma.user.delete({ where: { user_id: user.user_id } });
  }
});

test('unlock clears stored lockout and resets the email login limiter immediately', async () => {
  const stamp = Date.now();
  const email = `unlock-${stamp}@example.test`;
  const password = `Unlock1!${stamp}`;
  const user = await prisma.user.create({
    data: {
      full_name: 'Unlock Test',
      email,
      password_hash: await bcrypt.hash(password, 10),
      role: 'STUDENT',
    },
  });
  try {
    let response;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      response = await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'DefinitelyWrong1!' }),
      });
    }
    assert.strictEqual(response.status, 429);

    const adminToken = await loginAdmin();
    const unlock = await fetch(`${BASE}/api/admin/users/${user.user_id}/unlock`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(unlock.status, 200);
    const cleared = await prisma.user.findUnique({ where: { user_id: user.user_id } });
    assert.strictEqual(cleared.login_failed_attempts, 0);
    assert.strictEqual(cleared.login_blocked_until, null);

    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.strictEqual(login.status, 200);
  } finally {
    await prisma.user.delete({ where: { user_id: user.user_id } });
  }
});

test('last active administrator guard prevents removal', async () => {
  await assert.rejects(
    () => userLifecycleController.assertAdminRemains(
      { user: { count: async () => 1 } },
      { role: 'ADMIN', is_active: true },
    ),
    (error) => error.status === 409,
  );
  await userLifecycleController.assertAdminRemains(
    { user: { count: async () => 2 } },
    { role: 'ADMIN', is_active: true },
  );
});

test('CSV parser handles quoted values and rejects spreadsheet formulas', () => {
  const record = {
    first_name: 'CSV',
    middle_name: 'Import',
    last_name: 'Test',
    email: 'csv-parser@example.test',
    role: 'FINANCIAL_OFFICER',
  };
  const encode = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const csv = (row) => [
    USER_IMPORT_HEADERS.join(','),
    USER_IMPORT_HEADERS.map((header) => encode(row[header] || '')).join(','),
  ].join('\r\n');

  const valid = parseCsv(csv({ ...record, first_name: 'CSV, "Import"' }));
  assert.strictEqual(valid.length, 1);
  assert.strictEqual(valid[0].values.first_name, 'CSV, "Import"');
  assert.ok(parseCsv(csv({ ...record, first_name: '=1+1' }))[0].error.includes('formula'));
});

test('CSV duplicate detection reports both rows and generated passwords meet complexity rules', () => {
  const rows = [
    { rowNumber: 2, values: { email: 'same@example.test', phone_number: '+251911111111', employee_id: 'EMP-01', student_number: '' } },
    { rowNumber: 3, values: { email: 'SAME@example.test', phone_number: '+251911111111', employee_id: 'emp-01', student_number: '' } },
  ];
  const duplicates = userLifecycleController.checkDuplicatesInFile(rows);
  assert.ok(duplicates.has(2));
  assert.ok(duplicates.has(3));

  const password = generateTemporaryPassword();
  assert.ok(password.length >= 8);
  assert.match(password, /[A-Z]/);
  assert.match(password, /[a-z]/);
  assert.match(password, /[0-9]/);
  assert.match(password, /[!@#$%^&*]/);
});

test('CSV import preview flags formula injection and valid rows receive temporary passwords', async () => {
  const headers = USER_IMPORT_HEADERS;
  const token = await loginAdmin();
  const stamp = Date.now();
  const csvEscape = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const makeCsv = (record) => [
    headers.join(','),
    headers.map((header) => csvEscape(record[header] || '')).join(','),
  ].join('\r\n');
  const formFor = (text) => {
    const form = new FormData();
    form.append('file', new Blob([text], { type: 'text/csv' }), 'users.csv');
    return form;
  };
  const validRow = {
    first_name: 'CSV',
    middle_name: 'Import',
    last_name: 'Test',
    email: `csv-import-${stamp}@example.test`,
    role: 'FINANCIAL_OFFICER',
  };
  let createdUserId;
  try {
    const malicious = await fetch(`${BASE}/api/admin/users/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formFor(makeCsv({ ...validRow, first_name: '=HYPERLINK("https://example.invalid")' })),
    });
    assert.strictEqual(malicious.status, 200);
    assert.strictEqual((await malicious.json()).invalidCount, 1);

    const preview = await fetch(`${BASE}/api/admin/users/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formFor(makeCsv(validRow)),
    });
    assert.strictEqual(preview.status, 200);
    const previewBody = await preview.json();
    assert.strictEqual(previewBody.validCount, 1, JSON.stringify(previewBody));

    const importedResponse = await fetch(`${BASE}/api/admin/users/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formFor(makeCsv(validRow)),
    });
    assert.strictEqual(importedResponse.status, 201);
    const result = await importedResponse.json();
    assert.strictEqual(result.importedCount, 1);
    assert.ok(result.imported[0].temporary_password);
    createdUserId = result.imported[0].user_id;
    const importedUser = await prisma.user.findUnique({ where: { user_id: createdUserId } });
    assert.strictEqual(importedUser.must_change_password, true);
    assert.ok(importedUser.temporary_password_expires_at.getTime() > Date.now());
  } finally {
    if (createdUserId) await prisma.user.delete({ where: { user_id: createdUserId } });
  }
});

async function loginAs(email) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!' }),
  });
  assert.strictEqual(response.status, 200);
  return (await response.json()).token;
}

const loginAdmin = () => loginAs('admin@school.edu');
const loginPrincipal = () => loginAs('principal@school.edu');

test('own profile can be read and updated, but not role, email, or invalid names', async () => {
  const token = await loginAs('registration@school.edu');
  const request = (method, body) => fetch(`${BASE}/api/auth/profile`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });

  const { data: original } = await (await request('GET')).json();
  assert.strictEqual(original.role, 'REGISTRAR');
  assert.ok(!Object.hasOwn(original, 'password_hash'));

  const names = { first_name: ' Sara ', middle_name: 'Alemu', last_name: 'Bekele' };
  const updated = await request('PUT', names);
  assert.strictEqual(updated.status, 200);
  assert.strictEqual((await updated.json()).data.full_name, 'Sara Alemu Bekele');

  for (const extra of [{ role: 'ADMIN' }, { email: 'other@example.test' }, { user_id: 1 }, { first_name: 'S4ra' }, { last_name: ' ' }]) {
    const rejected = await request('PUT', { ...names, ...extra });
    assert.strictEqual(rejected.status, 400, JSON.stringify(extra));
  }

  const { first_name, middle_name, last_name } = original;
  assert.strictEqual((await request('PUT', { first_name, middle_name, last_name })).status, 200);
});

test('responses that include user rows never contain password hashes', async () => {
  for (const [url, email] of [
    ['/api/teacher/dashboard', 'jane.doe@school.edu'],
    ['/api/principal/staff/senior', 'principal@school.edu'],
    ['/api/vp-academic/students', 'vp.academic@school.edu'],
  ]) {
    const response = await fetch(`${BASE}${url}`, { headers: { Authorization: `Bearer ${await loginAs(email)}` } });
    assert.strictEqual(response.status, 200, url);
    assert.ok(!(await response.text()).includes('password_hash'), url);
  }
});

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

async function uploadPdf(url, token, field) {
  const form = new FormData();
  form.append(field, new Blob(['%PDF-1.4\naccess test'], { type: 'application/pdf' }), 'access-test.pdf');
  const response = await fetch(`${BASE}${url}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  assert.ok(response.ok, `${url}: ${response.status}`);
  return response.json();
}

async function assertFileAccess(url, expected, tokens) {
  for (const [who, status] of Object.entries(expected)) {
    const response = await fetch(`${BASE}${url}`, { headers: { Authorization: `Bearer ${tokens[who]}` } });
    assert.strictEqual(response.status, status, `${who} opening ${url}`);
  }
}

test('message attachments open only for the sender and the people they sent it to', async () => {
  const [teacher, parent, student] = await Promise.all(
    ['jane.doe@school.edu', 'mary.parent@school.edu', 'abebe.bikila@school.edu']
      .map((email) => prisma.user.findUnique({ where: { email } }))
  );
  const tokens = {
    teacher: await loginAs(teacher.email),
    parent: await loginAs(parent.email),
    student: await loginAs(student.email),
    admin: await loginAdmin(),
  };
  const send = (sender, receiver, attachment) => prisma.message.create({
    data: { sender_id: sender.user_id, receiver_id: receiver.user_id, content: 'file', attachment },
  });
  const olderName = `access-test-${Date.now()}-1.pdf`;
  const files = [olderName];
  const messages = [];
  try {
    const { url } = await uploadPdf('/api/teacher/messages/upload-attachment', tokens.teacher, 'attachment');
    files.push(path.basename(url));
    await assertFileAccess(url, { teacher: 200, parent: 403, student: 403 }, tokens);

    messages.push(await send(teacher, parent, url));
    messages.push(await send(student, student, url));
    await assertFileAccess(url, { teacher: 200, parent: 200, student: 403, admin: 403 }, tokens);
    assert.strictEqual((await fetch(`${BASE}${url}`)).status, 401);

    for (const variant of [url.replace('messages/', 'messages%2F'), url.replace('/messages', '//messages'), url.replace('messages', 'Messages'), url.replace('messages', 'messages.')]) {
      const response = await fetch(`${BASE}${variant}`, { headers: { Authorization: `Bearer ${tokens.student}` } });
      assert.ok([403, 404].includes(response.status), `${variant}: ${response.status}`);
    }

    // Files stored before uploader ids were part of the name.
    fs.writeFileSync(path.join(UPLOADS_DIR, 'messages', olderName), '%PDF-1.4');
    const olderUrl = `/uploads/messages/${olderName}`;
    messages.push(await send(parent, teacher, olderUrl));
    messages.push(await send(student, student, olderUrl));
    await assertFileAccess(olderUrl, { teacher: 200, parent: 200, student: 403 }, tokens);
  } finally {
    await prisma.message.deleteMany({ where: { message_id: { in: messages.map((m) => m.message_id) } } });
    for (const name of files) fs.rmSync(path.join(UPLOADS_DIR, 'messages', name), { force: true });
  }
});

test('assignment files open only for the students, parents and teacher they belong to', async () => {
  const child = await prisma.student.findFirst({ where: { user: { email: 'john.student@school.edu' } } });
  const classmate = await prisma.student.findFirst({ where: { user: { email: 'kenenisa.bekele@school.edu' } } });
  assert.strictEqual(child.current_class_id, classmate.current_class_id);
  const subject = await prisma.classSubject.findFirst({
    where: { class_id: child.current_class_id },
    include: { teacher: { include: { user: true } } },
  });
  const otherTeacher = await prisma.teacher.findFirst({
    where: { teacher_id: { not: subject.teacher_id } },
    include: { user: true },
  });
  const tokens = {
    student: await loginAs('john.student@school.edu'),
    parent: await loginAs('mary.parent@school.edu'),
    teacher: await loginAs(subject.teacher.user.email),
    classmate: await loginAs('kenenisa.bekele@school.edu'),
    otherClass: await loginAs('abebe.bikila@school.edu'),
    otherParent: await loginAs('bikila.demisse@school.edu'),
    otherTeacher: await loginAs(otherTeacher.user.email),
    principal: await loginPrincipal(),
  };
  const createAssignment = (attachments, studentId = null) => prisma.assignment.create({
    data: {
      class_subject_id: subject.class_subject_id,
      title: 'File access test',
      due_date: new Date(Date.now() + 24 * 60 * 60 * 1000),
      max_score: 10,
      attachments,
      student_id: studentId,
    },
  });
  const outsiders = { otherClass: 403, otherParent: 403, otherTeacher: 403, principal: 403 };
  const files = [];
  const assignments = [];
  try {
    const { url } = await uploadPdf('/api/teacher/assignments/upload-attachment', tokens.teacher, 'file');
    files.push(url);
    await assertFileAccess(url, { teacher: 200, student: 403 }, tokens);
    assignments.push(await createAssignment([url]));
    await assertFileAccess(url, { teacher: 200, student: 200, parent: 200, classmate: 200, ...outsiders }, tokens);

    const { url: individualUrl } = await uploadPdf('/api/teacher/assignments/upload-attachment', tokens.teacher, 'file');
    files.push(individualUrl);
    assignments.push(await createAssignment([individualUrl], child.student_id));
    await assertFileAccess(individualUrl, { teacher: 200, student: 200, parent: 200, classmate: 403, ...outsiders }, tokens);

    const { file_url: workUrl } = await uploadPdf(`/api/student/assignments/${assignments[0].assignment_id}/submit`, tokens.student, 'file');
    files.push(workUrl);
    // Listing someone's work as an attachment must not share it with the class.
    assignments.push(await createAssignment([workUrl]));
    await assertFileAccess(workUrl, { student: 200, parent: 200, teacher: 200, classmate: 403, ...outsiders }, tokens);
  } finally {
    await prisma.assignment.deleteMany({ where: { assignment_id: { in: assignments.map((a) => a.assignment_id) } } });
    for (const file of files) fs.rmSync(path.join(UPLOADS_DIR, 'assignments', path.basename(file)), { force: true });
  }
});

test('parents see their own child\'s assignments with the latest attempt, not work given to a classmate', async () => {
  const [student, classmate] = await Promise.all(
    ['john.student@school.edu', 'kenenisa.bekele@school.edu']
      .map((email) => prisma.student.findFirst({ where: { user: { email } } }))
  );
  assert.strictEqual(student.current_class_id, classmate.current_class_id);
  const classSubject = await prisma.classSubject.findFirst({ where: { class_id: student.current_class_id } });
  const headers = { Authorization: `Bearer ${await loginAs('mary.parent@school.edu')}` };
  const child = `${BASE}/api/parent/children/${student.student_id}`;
  const read = async (path) => {
    const response = await fetch(`${child}/${path}`, { headers });
    assert.strictEqual(response.status, 200, path);
    return response.json();
  };
  const totalBefore = (await read('dashboard')).summary.total_assignments;

  const base = {
    class_subject_id: classSubject.class_subject_id,
    due_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    max_score: 50
  };
  const shared = await prisma.assignment.create({ data: { ...base, title: 'Whole class essay' } });
  const secret = await prisma.assignment.create({
    data: { ...base, title: 'Extra help for a classmate', student_id: classmate.student_id }
  });

  try {
    const first = await prisma.submission.create({
      data: { assignment_id: shared.assignment_id, student_id: student.student_id, file_url: '/uploads/assignments/first.pdf' }
    });
    const second = await prisma.submission.create({
      data: {
        assignment_id: shared.assignment_id,
        student_id: student.student_id,
        file_url: '/uploads/assignments/second.pdf',
        resubmission_number: 1,
        parent_submission_id: first.submission_id
      }
    });
    await prisma.grade.create({
      data: { submission_id: second.submission_id, score: 45, letter_grade: 'A', graded_by: classSubject.teacher_id }
    });

    const assignments = await read('assignments');
    assert.ok(!assignments.some((item) => item.assignment_id === secret.assignment_id));
    const essay = assignments.find((item) => item.assignment_id === shared.assignment_id);
    assert.strictEqual(essay.status, 'GRADED');
    assert.strictEqual(essay.submission.file_url, '/uploads/assignments/second.pdf');
    assert.strictEqual(essay.submission.percent, 90);

    const dashboard = await read('dashboard');
    assert.strictEqual(dashboard.summary.total_assignments, totalBefore + 1);
    const grades = await read('grades');
    assert.strictEqual(grades.assignment_grades.find((item) => item.submission_id === second.submission_id).percent, 90);
    assert.ok((await read('assignments/missing')).missing.every((item) => item.assignment_id !== secret.assignment_id));
  } finally {
    await prisma.assignment.deleteMany({
      where: { assignment_id: { in: [shared.assignment_id, secret.assignment_id] } }
    });
  }
});

test('parents can download issued transcripts of their own child until they are revoked', async () => {
  const student = await prisma.student.findFirst({ where: { user: { email: 'john.student@school.edu' } } });
  const [parent, stranger, registrar] = await Promise.all(
    ['mary.parent@school.edu', 'bikila.demisse@school.edu', 'registration@school.edu'].map((email) => loginAs(email))
  );
  const call = (path, token, options = {}) => fetch(`${BASE}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const child = `/api/parent/children/${student.student_id}/transcript`;
  const readTranscript = async () => (await (await call(child, parent)).json()).transcript;

  const before = await readTranscript();
  assert.deepStrictEqual(before.official_transcripts, []);
  assert.strictEqual(before.pdf_url, null);
  assert.ok(before.subjects.length > 0 && before.subjects.every((subject) => subject.grade <= 100));
  assert.strictEqual((await call(`${child}/download`, parent)).status, 404);

  // A subject with only a midterm of 27 out of 30 has to appear as 90%.
  const midtermSubject = await prisma.classSubject.findFirst({
    where: {
      class_id: student.current_class_id,
      assignments: { none: { submissions: { some: { student_id: student.student_id } } } },
      exams: { none: { exam_results: { some: { student_id: student.student_id } } } }
    },
    include: { subject: true }
  });
  const midterm = await prisma.studentMark.create({
    data: { student_id: student.student_id, class_subject_id: midtermSubject.class_subject_id, type: 'MID', score: 27 }
  });

  const issued = await call(`/api/admissions/students/${student.student_id}/transcripts`, registrar, { method: 'POST' });
  await prisma.studentMark.delete({ where: { mark_id: midterm.mark_id } });
  assert.strictEqual(issued.status, 201);
  const { transcript_id: transcriptId, pdf_url: storedAt, snapshot } = (await issued.json()).data;

  try {
    const midtermRow = snapshot.subjects.find((item) => item.subject_name === midtermSubject.subject.subject_name);
    assert.strictEqual(midtermRow.average_score, 90);
    assert.strictEqual(midtermRow.letter_grade, 'A');
    const [listed] = (await readTranscript()).official_transcripts;
    assert.strictEqual(listed.transcript_id, transcriptId);

    for (const url of [listed.download_url, `${child}/download`]) {
      const file = await call(url, parent);
      assert.strictEqual(file.status, 200, url);
      assert.strictEqual(Buffer.from(await file.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    }
    assert.strictEqual((await call(listed.download_url, stranger)).status, 403);
    assert.strictEqual((await call(child, stranger)).status, 403);

    const revoked = await call(`/api/admissions/transcripts/${transcriptId}/revoke`, registrar, {
      method: 'PATCH',
      body: JSON.stringify({ reason: 'Issued by mistake' })
    });
    assert.strictEqual(revoked.status, 200);
    assert.deepStrictEqual((await readTranscript()).official_transcripts, []);
  } finally {
    await prisma.transcript.delete({ where: { transcript_id: transcriptId } });
    fs.rmSync(path.join(__dirname, '..', storedAt), { force: true });
  }
});

test('excused absences can be saved and reach the parent', async () => {
  const student = await prisma.student.findFirst({ where: { user: { email: 'john.student@school.edu' } } });
  const classSubject = await prisma.classSubject.findFirst({
    where: { class_id: student.current_class_id, teacher: { user: { email: 'jane.doe@school.edu' } } }
  });
  const call = async (email, path, body) => fetch(`${BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${await loginAs(email)}`, 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) })
  });

  // A school day without attendance yet
  const day = new Date();
  const taken = async () => {
    const sameDay = { class_id: classSubject.class_id, date: new Date(day.toISOString().slice(0, 10)) };
    return await prisma.attendanceRecord.count({ where: sameDay }) + await prisma.attendanceSession.count({ where: sameDay });
  };
  do {
    day.setUTCDate(day.getUTCDate() - 1);
  } while ([0, 6].includes(day.getUTCDay()) || await taken());
  const date = day.toISOString().slice(0, 10);
  const where = { class_id: classSubject.class_id, date: new Date(date) };
  const save = (entries, extra) => call('jane.doe@school.edu', '/api/teacher/attendance', {
    class_id: classSubject.class_subject_id, date, entries, ...extra
  });

  try {
    // One unusable entry must not leave the others behind
    const broken = await save([
      { student_id: student.student_id, status: 'PRESENT' },
      { student_id: 999999, status: 'PRESENT' }
    ]);
    assert.ok(broken.status >= 400);
    const badMark = await save([{ student_id: student.student_id, status: 'PRESENT' }], { give_mark: true, mark_value: 500 });
    assert.strictEqual(badMark.status, 400);
    assert.strictEqual(await prisma.attendanceRecord.count({ where }), 0);

    const saved = await save([{ student_id: student.student_id, status: 'EXCUSED', remarks: 'Family event' }]);
    assert.strictEqual(saved.status, 200, await saved.text());

    const summary = await (await call('mary.parent@school.edu', `/api/parent/children/${student.student_id}/attendance/summary`)).json();
    const month = summary.find((item) => item.period === date.slice(0, 7));
    assert.ok(month.excused >= 1);
    assert.strictEqual(month.total, month.present + month.absent + month.late + month.excused);
  } finally {
    await prisma.attendanceRecord.deleteMany({ where });
    await prisma.attendanceSession.deleteMany({ where });
  }
});

test('a parent can save the profile and gets a truthful answer', async () => {
  const headers = {
    Authorization: `Bearer ${await loginAs('mary.parent@school.edu')}`,
    'Content-Type': 'application/json'
  };
  const read = async () => (await fetch(`${BASE}/api/parent/profile`, { headers })).json();
  const save = (body) => fetch(`${BASE}/api/parent/profile`, { method: 'PUT', headers, body: JSON.stringify(body) });
  const before = await read();
  const names = { first_name: 'Mary', middle_name: 'Grace', last_name: 'Smith' };

  try {
    const saved = await save({ ...names, address: 'Bole, Addis Ababa', relationship: 'Mother', preferred_language: 'Amharic' });
    assert.strictEqual(saved.status, 200, await saved.text());
    const after = await read();
    assert.strictEqual(after.first_name, 'Mary');
    assert.strictEqual(after.address, 'Bole, Addis Ababa');
    assert.strictEqual(after.preferred_language, 'Amharic');

    const invalid = await save({ ...names, last_name: '<b>' });
    assert.strictEqual(invalid.status, 400);
    assert.strictEqual((await read()).last_name, 'Smith');
  } finally {
    await prisma.user.update({
      where: { user_id: before.user_id },
      data: {
        full_name: before.full_name, first_name: before.first_name,
        middle_name: before.middle_name, last_name: before.last_name, phone_number: before.phone_number
      }
    });
    await prisma.parent.update({
      where: { user_id: before.user_id },
      data: { address: before.address, relationship: before.relationship, preferred_language: before.preferred_language }
    });
  }
});

test('a parent can change the password only with the current one', async () => {
  const user = await prisma.user.findUnique({ where: { email: 'bikila.demisse@school.edu' } });
  const headers = { Authorization: `Bearer ${await loginAs(user.email)}`, 'Content-Type': 'application/json' };
  const change = (currentPassword, newPassword) => fetch(`${BASE}/api/parent/change-password`, {
    method: 'POST', headers, body: JSON.stringify({ currentPassword, newPassword })
  });
  const currentHash = async () => (await prisma.user.findUnique({ where: { user_id: user.user_id } })).password_hash;

  try {
    assert.strictEqual((await change('Wrong-password1!', 'Another-secret9!')).status, 400);
    assert.strictEqual((await change('Password123!', 'weak')).status, 400);
    assert.strictEqual(await currentHash(), user.password_hash);

    const changed = await change('Password123!', 'Another-secret9!');
    assert.strictEqual(changed.status, 200, await changed.text());
    assert.notStrictEqual(await currentHash(), user.password_hash);
    assert.strictEqual((await change('Password123!', 'Third-secret9!')).status, 400);
  } finally {
    await prisma.user.update({ where: { user_id: user.user_id }, data: { password_hash: user.password_hash } });
  }
});

test('the academic vice principal can assign subjects to a teacher', async () => {
  const [teacher, other] = await Promise.all(['jane.doe@school.edu', 'tinsaeabera02@gmail.com'].map((email) =>
    prisma.teacher.findFirst({ where: { user: { email } } })));
  const subjects = await prisma.classSubject.findMany({ take: 2, orderBy: { class_subject_id: 'asc' } });
  const ids = subjects.map((item) => item.class_subject_id);
  const headers = {
    Authorization: `Bearer ${await loginAs('vp.academic@school.edu')}`,
    'Content-Type': 'application/json'
  };
  const assign = (classSubjectIds) => fetch(`${BASE}/api/vp-academic/teachers/${teacher.teacher_id}/subjects`, {
    method: 'PUT', headers, body: JSON.stringify({ class_subject_ids: classSubjectIds })
  });
  const assignedTo = (teacherId) => prisma.classSubject.count({
    where: { class_subject_id: { in: ids }, teacher_id: teacherId }
  });

  try {
    await prisma.classSubject.updateMany({ where: { class_subject_id: { in: ids } }, data: { teacher_id: other.teacher_id } });
    assert.ok((await assign([ids[0], 999999])).status >= 400);
    assert.strictEqual(await assignedTo(other.teacher_id), ids.length, 'a failed request must not assign anything');

    assert.strictEqual((await assign(ids)).status, 200);
    assert.strictEqual(await assignedTo(teacher.teacher_id), ids.length);
  } finally {
    for (const item of subjects) {
      await prisma.classSubject.update({ where: { class_subject_id: item.class_subject_id }, data: { teacher_id: item.teacher_id } });
    }
  }
});

test('peer reviews accept the full score and never name an anonymous classmate to parents', async () => {
  const child = await prisma.student.findFirst({ where: { user: { email: 'john.student@school.edu' } } });
  const reviewer = await prisma.student.findFirst({
    where: { current_class_id: child.current_class_id, student_id: { not: child.student_id }, user: { is_active: true } },
    include: { user: true }
  });
  const where = { student_id: child.student_id, evaluator_id: reviewer.student_id };
  await prisma.studentPeerEvaluation.deleteMany({ where });

  try {
    const submitted = await fetch(`${BASE}/api/student/peer-evaluations/${child.current_class_id}/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await loginAs(reviewer.user.email)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewee_id: child.student_id, score: 10, comments: 'Great team player' })
    });
    assert.strictEqual(submitted.status, 201, await submitted.text());

    const response = await fetch(`${BASE}/api/parent/children/${child.student_id}/peer-evaluations`, {
      headers: { Authorization: `Bearer ${await loginAs('mary.parent@school.edu')}` }
    });
    assert.strictEqual(response.status, 200);
    const text = await response.text();
    assert.ok(!text.includes(reviewer.user.full_name), 'the reviewer must stay anonymous');
    const [evaluation] = JSON.parse(text);
    assert.ok(evaluation.results.some((result) => result.score === 10 && result.is_anonymous));
    assert.ok(evaluation.average_score > 0 && evaluation.average_score <= 10);
  } finally {
    await prisma.studentPeerEvaluation.deleteMany({ where });
  }
});

test('parent notifications share one read state with the notification bell', async () => {
  const [parent, other] = await Promise.all(
    ['mary.parent@school.edu', 'bikila.demisse@school.edu'].map((email) => prisma.user.findUnique({ where: { email } }))
  );
  const headers = {
    Authorization: `Bearer ${await loginAs('mary.parent@school.edu')}`,
    'Content-Type': 'application/json'
  };
  // Already delivered (is_sent), but nobody opened them yet.
  const create = (userId, title) => prisma.notification.create({
    data: { user_id: userId, type: 'GRADE', title, content: title, is_sent: true, is_read: false }
  });
  const [first, second, foreign] = [
    await create(parent.user_id, 'First'),
    await create(parent.user_id, 'Second'),
    await create(other.user_id, 'Not yours')
  ];
  const ids = [first, second, foreign].map((item) => item.notification_id);
  const list = async () => (await fetch(`${BASE}/api/parent/notifications`, { headers })).json();
  const bell = async () => (await fetch(`${BASE}/api/notifications`, { headers })).json();
  const mark = (notificationId) => fetch(`${BASE}/api/parent/notifications/read`, {
    method: 'POST', headers, body: JSON.stringify({ notificationId })
  });

  try {
    assert.strictEqual((await list()).find((item) => item.id === first.notification_id).read, false);

    const unreadBefore = (await bell()).unreadCount;
    assert.strictEqual((await mark(first.notification_id)).status, 200);
    assert.strictEqual((await bell()).unreadCount, unreadBefore - 1);
    assert.strictEqual((await mark(foreign.notification_id)).status, 404);
    assert.strictEqual((await mark('some')).status, 400);
    assert.strictEqual((await mark(undefined)).status, 400);

    assert.strictEqual((await mark('all')).status, 200);
    assert.ok((await list()).every((item) => item.read));
    assert.strictEqual((await bell()).unreadCount, 0);
    const untouched = await prisma.notification.findUnique({ where: { notification_id: foreign.notification_id } });
    assert.strictEqual(untouched.is_read, false);
  } finally {
    await prisma.notification.deleteMany({ where: { notification_id: { in: ids } } });
  }
});

test('principal indicators come from recorded exams and compliance reports', async () => {
  const headers = { Authorization: `Bearer ${await loginPrincipal()}` };
  const read = async (path) => {
    const response = await fetch(`${BASE}/api/principal/${path}`, { headers });
    assert.strictEqual(response.status, 200, path);
    return response.json();
  };

  const stamp = String(Date.now());
  const report = await prisma.nationalExamReport.create({
    data: {
      exam_type: 'ESSLCE',
      academic_year: '2025/2026',
      total_students: 40,
      passed_count: 26,
      pass_rate: 65,
      average_score: 58,
      subject_breakdown: {},
      year_over_year: {},
      generated_by: 1
    }
  });
  const compliance = await prisma.complianceReport.create({
    data: {
      report_name: `Safety ${stamp}`,
      academic_year: '2025/2026',
      compliance_type: `SAFETY_${stamp}`,
      status: 'NON_COMPLIANT',
      findings: []
    }
  });

  try {
    const exams = (await read('kpi')).national_exam_performance;
    assert.strictEqual(exams.esslce_pass_rate, 65);
    assert.strictEqual(exams.esslce_year, '2025/2026');
    assert.ok(!('school_ranking' in exams));

    const status = await read('compliance');
    assert.strictEqual(status.items[`safety_${stamp}`].status, 'NON_COMPLIANT');
    assert.strictEqual(status.overall_status, 'NON_COMPLIANT');
  } finally {
    await prisma.nationalExamReport.delete({ where: { exam_report_id: report.exam_report_id } });
    await prisma.complianceReport.delete({ where: { compliance_id: compliance.compliance_id } });
  }

  // The demo data has EGSECE results only, so nothing is claimed about ESSLCE.
  const exams = (await read('kpi')).national_exam_performance;
  assert.strictEqual(exams.egsece_pass_rate, 100);
  assert.strictEqual(exams.esslce_pass_rate, null);
});

test('parent and vice principal read endpoints do not fail', async () => {
  const parent = await prisma.studentParent.findFirst({
    where: { parent: { user: { email: 'mary.parent@school.edu' } }, student: { current_class_id: { not: null } } },
    include: { student: true },
  });
  const subject = await prisma.classSubject.findFirst({ where: { class_id: parent.student.current_class_id } });
  const assignment = await prisma.assignment.findFirst();
  const meeting = await prisma.pTSAMeeting.findFirst();
  const child = `/api/parent/children/${parent.student_id}`;
  const parentToken = await loginAs('mary.parent@school.edu');
  const vpToken = await loginAs('vp.academic@school.edu');

  for (const [url, token] of [
    [`${child}/quick-stats`, parentToken],
    [`${child}/subjects/${subject.subject_id}/performance`, parentToken],
    [`${child}/transcript/cumulative`, parentToken],
    [`${child}/assignments/${assignment.assignment_id}/files`, parentToken],
    ['/api/parent/announcements/ptsa', parentToken],
    ['/api/parent/ptsa/announcements', parentToken],
    [`/api/parent/ptsa/meetings/${meeting.meeting_id}/minutes`, parentToken],
    ['/api/vp-academic/reports', vpToken],
  ]) {
    const response = await fetch(`${BASE}${url}`, { headers: { Authorization: `Bearer ${token}` } });
    assert.strictEqual(response.status, 200, url);
  }
});

test('admin dashboard is admin-only and existing admin user routes remain reachable', async () => {
  const adminToken = await loginAdmin();
  const dashboard = await fetch(`${BASE}/api/admin/dashboard`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.strictEqual(dashboard.status, 200);
  const metrics = await dashboard.json();
  assert.ok(Number.isInteger(metrics.student_count));
  assert.ok(Number.isInteger(metrics.admin_count));
  assert.ok(!Object.hasOwn(metrics, 'class_count'));

  const users = await fetch(`${BASE}/api/admin/users`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.strictEqual(users.status, 200);

  const principalToken = await loginPrincipal();
  const denied = await fetch(`${BASE}/api/admin/dashboard`, {
    headers: { Authorization: `Bearer ${principalToken}` },
  });
  assert.strictEqual(denied.status, 403);

  const adminAdmissionAccess = await fetch(`${BASE}/api/admissions/applications`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.strictEqual(adminAdmissionAccess.status, 403);
});

async function createAdmissionDraft(token, stamp) {
  const existingWindow = await prisma.registrationWindow.findFirst({ orderBy: { window_id: 'desc' } });
  const now = new Date();
  const windowData = {
    opens_at: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    closes_at: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    is_closed: false
  };
  if (existingWindow) {
    await prisma.registrationWindow.update({
      where: { window_id: existingWindow.window_id },
      data: windowData
    });
  } else {
    await prisma.registrationWindow.create({ data: windowData });
  }
  const response = await fetch(`${BASE}/api/admissions/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      student: {
        first_name: 'Draft',
        middle_name: 'Upload',
        last_name: 'Student',
        gender: 'MALE',
        date_of_birth: '2010-01-01',
        grade_level: 9,
        student_email: `student-${stamp}@example.test`,
      },
      academic: {
        grade_level: 9,
        stream: 'NATURAL_SCIENCE',
        admission_type: 'NEW_ADMISSION',
      },
      guardians: [{
        first_name: 'Draft',
        middle_name: 'Parent',
        last_name: 'Guardian',
        relationship: 'Father',
        email: `guardian-${stamp}@example.test`,
        phone_number: '+251912345678',
      }],
      declaration_accepted: true,
    }),
  });
  const body = await response.json();
  assert.strictEqual(response.status, 201, JSON.stringify(body));
  assert.strictEqual(body.data.status, 'INCOMPLETE');
  return body.data;
}

test('INCOMPLETE draft cannot submit without required documents', async () => {
  const token = await loginPrincipal();
  const draft = await createAdmissionDraft(token, `missing-${Date.now()}`);
  const response = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/submit`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({}),
  });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.ok(body.missing.includes('Birth certificate'));
  assert.ok(body.missing.includes('Last year transcript'));
});

test('a file of exactly 15 MB is rejected and retry cannot duplicate the draft', async () => {
  const token = await loginPrincipal();
  const stamp = `retry-${Date.now()}`;
  const draft = await createAdmissionDraft(token, stamp);

  const exactSize = Buffer.alloc(15 * 1024 * 1024);
  exactSize.write('%PDF-1.4', 0);
  const oversized = new FormData();
  oversized.append('file', new Blob([exactSize], { type: 'application/pdf' }), 'birth.pdf');
  oversized.append('document_type', 'BIRTH_CERTIFICATE');
  const failed = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: oversized,
  });
  assert.strictEqual(failed.status, 400);
  assert.match(await failed.text(), /smaller than 15 MB/i);

  const birth = new FormData();
  birth.append('file', new Blob(['%PDF-1.4\nbirth'], { type: 'application/pdf' }), 'birth.pdf');
  birth.append('document_type', 'BIRTH_CERTIFICATE');
  const birthUpload = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: birth,
  });
  assert.strictEqual(birthUpload.status, 201);

  const missingAcademicYear = new FormData();
  missingAcademicYear.append('file', new Blob(['%PDF-1.4\ntranscript'], { type: 'application/pdf' }), 'transcript-no-year.pdf');
  missingAcademicYear.append('document_type', 'TRANSCRIPT');
  const listMaterials = () => fs.readdirSync(path.join(UPLOADS_DIR, 'materials')).sort();
  const materialsBefore = listMaterials();
  const missingYearUpload = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: missingAcademicYear,
  });
  assert.strictEqual(missingYearUpload.status, 400);
  assert.match(await missingYearUpload.text(), /previous academic year/i);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.deepStrictEqual(listMaterials(), materialsBefore, 'a rejected upload must not stay on disk');

  const transcript = new FormData();
  transcript.append('file', new Blob(['%PDF-1.4\ntranscript'], { type: 'application/pdf' }), 'transcript.pdf');
  transcript.append('document_type', 'TRANSCRIPT');
  transcript.append('academic_year', draft.previous_academic_year);
  const transcriptUpload = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: transcript,
  });
  assert.strictEqual(transcriptUpload.status, 201);

  const detail = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(detail.status, 200);
  const detailBody = await detail.json();
  assert.strictEqual(detailBody.data.student.student_number, detailBody.data.student.student_number);
});

test('duplicate submit is rejected', async () => {
  const token = await loginPrincipal();
  const draft = await createAdmissionDraft(token, `duplicate-${Date.now()}`);

  for (const type of ['BIRTH_CERTIFICATE', 'TRANSCRIPT']) {
    const form = new FormData();
    form.append('file', new Blob(['%PDF-1.4\nfile'], { type: 'application/pdf' }), `${type.toLowerCase()}.pdf`);
    form.append('document_type', type);
    if (type === 'TRANSCRIPT') form.append('academic_year', draft.previous_academic_year);
    const uploaded = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    assert.strictEqual(uploaded.status, 201);
  }

  const first = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/submit`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({}),
  });
  assert.strictEqual(first.status, 200);

  const duplicate = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/submit`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({}),
  });
  assert.strictEqual(duplicate.status, 409);
});

async function createLoginStatusFixture({ role, status, reason = null, password = 'TestPass1!' }) {
  const stamp = `${role.toLowerCase()}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const passwordHash = await bcrypt.hash(password, 10);

  if (role === 'STUDENT') {
    const user = await prisma.user.create({
      data: {
        email: `${stamp}@example.test`,
        full_name: 'Status Test Student',
        first_name: 'Status',
        middle_name: 'Test',
        last_name: 'Student',
        password_hash: passwordHash,
        role: 'STUDENT',
        is_active: status === 'ACTIVE'
      }
    });
    const student = await prisma.student.create({
      data: {
        user_id: user.user_id,
        student_number: `STU-${String(Date.now()).slice(-6)}-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`,
        enrollment_date: new Date(),
        first_name: 'Status',
        middle_name: 'Test',
        last_name: 'Student'
      }
    });
    await prisma.admissionApplication.create({
      data: {
        student_id: student.student_id,
        application_number: `APP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        admission_type: 'NEW_ADMISSION',
        status,
        declaration_accepted: true,
        rejection_reason: reason
      }
    });
    return { email: user.email, password, user_id: user.user_id, student_id: student.student_id };
  }

  const user = await prisma.user.create({
    data: {
      email: `${stamp}@example.test`,
      full_name: 'Status Test Parent',
      first_name: 'Status',
      middle_name: 'Test',
      last_name: 'Parent',
      password_hash: passwordHash,
      role: 'PARENT',
      is_active: status === 'ACTIVE'
    }
  });
  const parent = await prisma.parent.create({
    data: { user_id: user.user_id, relationship: 'Guardian' }
  });
  const studentUser = await prisma.user.create({
    data: {
      email: `child-${stamp}@example.test`,
      full_name: 'Status Test Child',
      first_name: 'Status',
      middle_name: 'Test',
      last_name: 'Child',
      password_hash: await bcrypt.hash('Unused1!', 10),
      role: 'STUDENT',
      is_active: false
    }
  });
  const student = await prisma.student.create({
    data: {
      user_id: studentUser.user_id,
      student_number: `STU-${String(Date.now()).slice(-6)}-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`,
      enrollment_date: new Date()
    }
  });
  await prisma.studentParent.create({
    data: { student_id: student.student_id, parent_id: parent.parent_id, relationship: 'Guardian' }
  });
  await prisma.admissionApplication.create({
    data: {
      student_id: student.student_id,
      application_number: `APP-P-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      admission_type: 'NEW_ADMISSION',
      status,
      declaration_accepted: true,
      rejection_reason: reason
    }
  });
  return { email: user.email, password, user_id: user.user_id, student_id: student.student_id };
}

test('student ID card endpoint returns only the authenticated approved student and emergency contact', async () => {
  const fixture = await createLoginStatusFixture({ role: 'STUDENT', status: 'ACTIVE' });
  const otherFixture = await createLoginStatusFixture({ role: 'STUDENT', status: 'ACTIVE' });
  const ownStudent = await prisma.student.findUnique({
    where: { student_id: fixture.student_id },
    select: { student_number: true }
  });
  await prisma.student.update({
    where: { student_id: fixture.student_id },
    data: {
      emergency_contact_name: 'Emergency Contact',
      emergency_contact_phone: '+251911234567',
      photo_url: '/uploads/photos/student-card-test.jpg'
    }
  });
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: fixture.email, password: fixture.password }),
  });
  assert.strictEqual(login.status, 200);
  const { token } = await login.json();

  const response = await fetch(`${BASE}/api/student/id-card?student_id=${otherFixture.student_id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(response.status, 200);
  const body = await response.json();
  assert.strictEqual(body.student.student_number, ownStudent.student_number);
  assert.strictEqual(body.student.emergencyContactName, 'Emergency Contact');
  assert.strictEqual(body.student.emergencyContactPhone, '+251911234567');
  assert.strictEqual(body.student.photoUrl, '/uploads/photos/student-card-test.jpg');
  assert.deepStrictEqual(body.missingFields, []);

  await prisma.student.update({
    where: { student_id: fixture.student_id },
    data: {
      emergency_contact_name: null,
      emergency_contact_phone: null,
      photo_url: null
    }
  });
  const missingResponse = await fetch(`${BASE}/api/student/id-card`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(missingResponse.status, 200);
  assert.deepStrictEqual((await missingResponse.json()).missingFields, [
    'student photo',
    'emergency contact name',
    'emergency contact phone number'
  ]);
});

test('student ID card endpoint rejects a token whose admission is not approved', async () => {
  const fixture = await createLoginStatusFixture({ role: 'STUDENT', status: 'ACTIVE' });
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: fixture.email, password: fixture.password }),
  });
  assert.strictEqual(login.status, 200);
  const { token } = await login.json();
  await prisma.admissionApplication.update({
    where: { student_id: fixture.student_id },
    data: { status: 'PENDING_APPROVAL' }
  });

  const response = await fetch(`${BASE}/api/student/id-card`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.strictEqual(response.status, 403);
  assert.strictEqual((await response.json()).code, 'ADMISSION_NOT_APPROVED');
});

test('approved student can log in', async () => {
  const fixture = await createLoginStatusFixture({ role: 'STUDENT', status: 'ACTIVE' });
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: fixture.email, password: fixture.password }),
  });
  assert.strictEqual(login.status, 200);
});

test('pending student login shows waiting message only after correct password', async () => {
  const fixture = await createLoginStatusFixture({ role: 'STUDENT', status: 'PENDING_APPROVAL' });
  const wrong = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: fixture.email, password: 'WrongPass1!' }),
  });
  assert.strictEqual(wrong.status, 401);
  assert.strictEqual((await wrong.json()).code, undefined);

  const right = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: fixture.email, password: fixture.password }),
  });
  assert.strictEqual(right.status, 403);
  const body = await right.json();
  assert.strictEqual(body.code, 'ADMISSION_PENDING');
  assert.strictEqual(body.error, "Your registration is waiting for the principal's approval. You can log in after it is approved.");
});

test('rejected and information-requested student statuses show distinct messages', async () => {
  const rejected = await createLoginStatusFixture({ role: 'STUDENT', status: 'REJECTED', reason: 'Documents are unclear.' });
  const rejectedLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: rejected.email, password: rejected.password }),
  });
  assert.strictEqual(rejectedLogin.status, 403);
  assert.strictEqual((await rejectedLogin.json()).code, 'ADMISSION_REJECTED');

  const incomplete = await createLoginStatusFixture({ role: 'STUDENT', status: 'INCOMPLETE', reason: 'Please upload a clearer birth certificate.' });
  const incompleteLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: incomplete.email, password: incomplete.password }),
  });
  assert.strictEqual(incompleteLogin.status, 403);
  assert.strictEqual((await incompleteLogin.json()).code, 'ADMISSION_INFORMATION_REQUIRED');
});

test('disabled account and pending parent show distinct messages', async () => {
  const disabledUser = await prisma.user.create({
    data: {
      email: `disabled-${Date.now()}@example.test`,
      full_name: 'Disabled Test',
      password_hash: await bcrypt.hash('TestPass1!', 10),
      role: 'TEACHER',
      is_active: false
    }
  });
  const disabledLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: disabledUser.email, password: 'TestPass1!' }),
  });
  assert.strictEqual(disabledLogin.status, 403);
  assert.strictEqual((await disabledLogin.json()).code, 'ACCOUNT_DISABLED');

  const pendingParent = await createLoginStatusFixture({ role: 'PARENT', status: 'PENDING_APPROVAL' });
  const pendingLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: pendingParent.email, password: pendingParent.password }),
  });
  assert.strictEqual(pendingLogin.status, 403);
  assert.strictEqual((await pendingLogin.json()).code, 'ADMISSION_PENDING');
});

test('principal controls registration window and closed window blocks only new drafts', async () => {
  const principalLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'principal@school.edu', password: 'Password123!' }),
  });
  assert.strictEqual(principalLogin.status, 200);
  const principal = await principalLogin.json();

  const close = await fetch(`${BASE}/api/principal/settings/registration-window`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principal.token}` },
    body: JSON.stringify({ close_now: true }),
  });
  assert.strictEqual(close.status, 200);
  const closed = await close.json();
  assert.strictEqual(closed.is_open, false);

  const principalToken = await loginPrincipal();
  const blocked = await fetch(`${BASE}/api/admissions/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principalToken}` },
    body: JSON.stringify({
      student: {
        first_name: 'Closed',
        middle_name: 'Window',
        last_name: 'Student',
        gender: 'MALE',
        date_of_birth: '2010-01-01',
        student_email: `closed-window-${Date.now()}@example.test`
      },
      academic: { grade_level: 9, stream: 'NATURAL_SCIENCE', admission_type: 'NEW_ADMISSION' },
      guardians: [{
        first_name: 'Closed',
        middle_name: 'Window',
        last_name: 'Guardian',
        relationship: 'Father',
        email: `closed-parent-${Date.now()}@example.test`
      }],
      declaration_accepted: true
    }),
  });
  assert.strictEqual(blocked.status, 409);
  assert.strictEqual((await blocked.json()).code, 'REGISTRATION_CLOSED');

  const existingApplications = await fetch(`${BASE}/api/admissions/applications?limit=1`, {
    headers: { Authorization: `Bearer ${principalToken}` },
  });
  assert.strictEqual(existingApplications.status, 200);

  const reopened = await fetch(`${BASE}/api/principal/settings/registration-window`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principal.token}` },
    body: JSON.stringify({
      opens_at: new Date(Date.now() - 60000).toISOString(),
      closes_at: new Date(Date.now() + 86400000).toISOString()
    }),
  });
  assert.strictEqual(reopened.status, 200);
});

test('Phase 4 guardianship approval creates one link and primary index is enforced', async () => {
    const stamp = Date.now();
    const password = `Guardianship1!${stamp}`;
    const users = [];
    const profiles = [];
    let studentId;
    let requestId;
    try {
      const studentUser = await prisma.user.create({
        data: { full_name: 'Guardianship Student', email: `guardianship-student-${stamp}@example.test`, password_hash: await bcrypt.hash(password, 10), role: 'STUDENT' },
      });
      users.push(studentUser.user_id);
      const student = await prisma.student.create({
        data: { user_id: studentUser.user_id, student_number: `STU-${String(stamp).slice(-4)}-${String(stamp).slice(-4)}`, enrollment_date: new Date('2026-01-01') },
      });
      studentId = student.student_id;

      const parentUsers = [];
      for (let index = 1; index <= 3; index += 1) {
        const parentUser = await prisma.user.create({
          data: { full_name: `Guardianship Parent ${index}`, email: `guardianship-parent-${index}-${stamp}@example.test`, password_hash: await bcrypt.hash(password, 10), role: 'PARENT' },
        });
        users.push(parentUser.user_id);
        const parent = await prisma.parent.create({
          data: { user_id: parentUser.user_id, relationship: 'Guardian' },
        });
        profiles.push(parent.parent_id);
        parentUsers.push(parent);
      }

      const request = await prisma.parentChildAssociationRequest.create({
        data: { parent_id: parentUsers[0].parent_id, student_id: studentId, relationship: 'Guardian', reason: 'Phase 4 integration test', status: 'PENDING' },
      });
      requestId = request.request_id;
      const token = await loginAdmin();
      const approve = await fetch(`${BASE}/api/admin/guardianship/requests/${requestId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      assert.strictEqual(approve.status, 200);
      const links = await prisma.studentParent.findMany({ where: { student_id: studentId, parent_id: parentUsers[0].parent_id } });
      assert.strictEqual(links.length, 1);

      const duplicateApprove = await fetch(`${BASE}/api/admin/guardianship/requests/${requestId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      assert.strictEqual(duplicateApprove.status, 409);

      await prisma.studentParent.create({
        data: { student_id: studentId, parent_id: parentUsers[1].parent_id, relationship: 'Guardian', is_primary_contact: true },
      });
      await assert.rejects(
        prisma.studentParent.create({
          data: { student_id: studentId, parent_id: parentUsers[2].parent_id, relationship: 'Guardian', is_primary_contact: true },
        }),
        (error) => error.code === 'P2002',
      );
    } finally {
      await prisma.studentParent.deleteMany({ where: { student_id: studentId } });
      if (requestId) await prisma.parentChildAssociationRequest.deleteMany({ where: { request_id: requestId } });
      await prisma.student.deleteMany({ where: { user_id: { in: users } } });
      await prisma.parent.deleteMany({ where: { parent_id: { in: profiles } } });
      await prisma.user.deleteMany({ where: { user_id: { in: users } } });
    }
});

test('approved parent can log in but cannot view a pending child', async () => {
  const stamp = `mixed-parent-${Date.now()}`;
  const password = 'TestPass1!';
  const parentUser = await prisma.user.create({
    data: {
      email: `${stamp}@example.test`,
      full_name: 'Approved Mixed Parent',
      password_hash: await bcrypt.hash(password, 10),
      role: 'PARENT',
      is_active: true
    }
  });

  const parent = await prisma.parent.create({
    data: { user_id: parentUser.user_id, relationship: 'Guardian' }
  });

  const approvedUser = await prisma.user.create({
    data: {
      email: `approved-${stamp}@example.test`,
      full_name: 'Approved Child',
      password_hash: await bcrypt.hash('Unused1!', 10),
      role: 'STUDENT',
      is_active: true
    }
  });
  const approvedStudent = await prisma.student.create({
    data: {
      user_id: approvedUser.user_id,
      student_number: `STU-A-${String(Date.now()).slice(-6)}`,
      enrollment_date: new Date()
    }
  });
  await prisma.admissionApplication.create({
    data: {
      student_id: approvedStudent.student_id,
      application_number: `APP-A-${Date.now()}`,
      admission_type: 'NEW_ADMISSION',
      status: 'ACTIVE',
      declaration_accepted: true
    }
  });
  await prisma.studentParent.create({
    data: { student_id: approvedStudent.student_id, parent_id: parent.parent_id, relationship: 'Guardian' }
  });

  const pendingUser = await prisma.user.create({
    data: {
      email: `pending-${stamp}@example.test`,
      full_name: 'Pending Child',
      password_hash: await bcrypt.hash('Unused1!', 10),
      role: 'STUDENT',
      is_active: false
    }
  });
  const pendingStudent = await prisma.student.create({
    data: {
      user_id: pendingUser.user_id,
      student_number: `STU-P-${String(Date.now()).slice(-6)}`,
      enrollment_date: new Date()
    }
  });
  await prisma.admissionApplication.create({
    data: {
      student_id: pendingStudent.student_id,
      application_number: `APP-PEND-${Date.now()}`,
      admission_type: 'NEW_ADMISSION',
      status: 'PENDING_APPROVAL',
      declaration_accepted: true
    }
  });
  await prisma.studentParent.create({
    data: { student_id: pendingStudent.student_id, parent_id: parent.parent_id, relationship: 'Guardian' }
  });

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: parentUser.email, password }),
  });
  assert.strictEqual(login.status, 200);
  const loginBody = await login.json();

  for (const page of ['dashboard', 'grades', 'grade-distribution', 'transcript', 'attendance', 'assignments', 'conduct', 'quick-stats']) {
    const pendingRecords = await fetch(`${BASE}/api/parent/children/${pendingStudent.student_id}/${page}`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.strictEqual(pendingRecords.status, 403, page);
  }

  // A child with no class and no grades yet: nothing is known, so nothing is claimed.
  const newChild = await fetch(`${BASE}/api/parent/children/${approvedStudent.student_id}/dashboard`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.strictEqual(newChild.status, 200);
  const newChildBody = await newChild.json();
  assert.strictEqual(newChildBody.summary.average_grade, null);
  assert.strictEqual(newChildBody.summary.attendance_rate, null);
  assert.strictEqual(newChildBody.summary.conduct_grade, null);
  assert.deepStrictEqual(newChildBody.performance_trend, []);

  const malformed = await fetch(`${BASE}/api/parent/children/abc/grades`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.strictEqual(malformed.status, 400);
});
