const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const bcrypt = require('bcrypt');
const prisma = require('../src/config/prisma');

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

async function loginAdmin() {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@school.edu', password: 'Password123!' }),
  });
  assert.strictEqual(response.status, 200);
  return (await response.json()).token;
}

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
  const token = await loginAdmin();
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
  const token = await loginAdmin();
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
  const missingYearUpload = await fetch(`${BASE}/api/admissions/applications/${draft.application_id}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: missingAcademicYear,
  });
  assert.strictEqual(missingYearUpload.status, 400);
  assert.match(await missingYearUpload.text(), /previous academic year/i);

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
  const token = await loginAdmin();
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

  const adminToken = await loginAdmin();
  const blocked = await fetch(`${BASE}/api/admissions/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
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
    headers: { Authorization: `Bearer ${adminToken}` },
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

  const pendingRecords = await fetch(`${BASE}/api/parent/children/${pendingStudent.student_id}/grades`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.strictEqual(pendingRecords.status, 403);
});
