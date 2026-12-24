const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createNotificationService,
  renderNotificationEmail,
} = require('../src/services/notificationService');

process.env.FRONTEND_URL = 'https://school.example';

function createFakeDb({ users = [], links = [], studentPreferences = [], parentPreferences = [], now = () => new Date() } = {}) {
  const notifications = [];
  const outbox = [];
  let nextNotificationId = 1;
  let nextOutboxId = 1;

  function matchUser(user, where) {
    if (where.is_active === true && !user.is_active) return false;
    if (!Array.isArray(where.OR)) return true;
    return where.OR.some((condition) => {
      if (condition.user_id?.in) return condition.user_id.in.includes(user.user_id);
      if (condition.role?.in) return condition.role.in.includes(user.role);
      if (condition.role?.not) return user.role !== condition.role.not;
      return false;
    });
  }

  const db = {
    user: {
      findMany: async ({ where }) => users.filter((user) => matchUser(user, where)),
    },
    studentParent: {
      findMany: async ({ where }) => links.filter((link) =>
        !where.student_id || (Array.isArray(where.student_id.in)
          ? where.student_id.in.includes(link.student_id)
          : where.student_id === link.student_id)),
    },
    studentNotificationPreference: {
      findMany: async ({ where }) => studentPreferences.filter((row) => where.student_id.in.includes(row.student_id)),
    },
    parentNotificationPreference: {
      findMany: async ({ where }) => parentPreferences.filter((row) => where.parent_id.in.includes(row.parent_id)),
    },
    notification: {
      findFirst: async ({ where }) => notifications.find((row) =>
        row.user_id === where.user_id && row.dedupe_key === where.dedupe_key) || null,
      create: async ({ data }) => {
        if (data.dedupe_key && notifications.some((row) =>
          row.user_id === data.user_id && row.dedupe_key === data.dedupe_key)) {
          const error = new Error('Unique constraint failed');
          error.code = 'P2002';
          throw error;
        }
        const row = { notification_id: nextNotificationId++, ...data };
        notifications.push(row);
        return { notification_id: row.notification_id };
      },
    },
    notificationEmailOutbox: {
      findFirst: async ({ where }) => outbox.find((row) =>
        row.recipient_key === where.recipient_key && row.dedupe_key === where.dedupe_key) || null,
      create: async ({ data }) => {
        if (data.dedupe_key && outbox.some((row) =>
          row.recipient_key === data.recipient_key && row.dedupe_key === data.dedupe_key)) {
          const error = new Error('Unique constraint failed');
          error.code = 'P2002';
          throw error;
        }
        const row = {
          outbox_id: nextOutboxId++,
          attempts: 0,
          created_at: now(),
          updated_at: now(),
          ...data,
        };
        outbox.push(row);
        return row;
      },
      findMany: async () => {
        const due = outbox.filter((row) => {
          if (row.status === 'PENDING') return true;
          if (row.status === 'RETRY') return !row.next_retry_at || row.next_retry_at <= now();
          if (row.status === 'PROCESSING') return row.updated_at <= new Date(now().getTime() - (10 * 60 * 1000));
          return false;
        });
        return due.slice(0, 25);
      },
      updateMany: async ({ where, data }) => {
        const row = outbox.find((item) =>
          item.outbox_id === where.outbox_id &&
          item.status === where.status &&
          (where.attempts === undefined || item.attempts === where.attempts) &&
          (!where.updated_at || item.updated_at.getTime() === where.updated_at.getTime()));
        if (!row) return { count: 0 };
        Object.assign(row, data, { updated_at: now() });
        return { count: 1 };
      },
      update: async ({ where, data }) => {
        const row = outbox.find((item) => item.outbox_id === where.outbox_id);
        if (!row) throw new Error('Outbox row not found');
        Object.assign(row, data, { updated_at: now() });
        return row;
      },
    },
    $transaction: async (operation) => operation(db),
    state: { notifications, outbox },
  };
  return db;
}

function activeUser(user_id, overrides = {}) {
  return {
    user_id,
    full_name: `User ${user_id}`,
    email: `user${user_id}@example.test`,
    role: 'STUDENT',
    is_active: true,
    preferred_language: 'en',
    student: { student_id: user_id },
    parent: null,
    department_head: null,
    ...overrides,
  };
}

function serviceFor(db, options = {}) {
  return createNotificationService({
    db,
    autoProcess: false,
    ...options,
  });
}

function notificationData(overrides = {}) {
  return {
    title: 'Assignment due',
    content: 'A new assignment is available.',
    summary: 'A new assignment is available.',
    linkPath: '/student/assignments/44',
    ...overrides,
  };
}

test('no active matching recipients returns cleanly without creating rows', async () => {
  const db = createFakeDb({ users: [activeUser(1, { is_active: false })] });
  const service = serviceFor(db);

  const result = await service.dispatchNotification({
    event: 'academic.assignment_created',
    recipients: [1],
    data: notificationData(),
  });

  assert.equal(result.delivered, 0);
  assert.equal(result.reason, 'no_active_recipients');
  assert.equal(db.state.notifications.length, 0);
});

test('offline recipients still get persisted unread notifications', async () => {
  const db = createFakeDb({ users: [activeUser(1)] });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'academic.assignment_created',
    recipients: [1],
    data: notificationData(),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(db.state.notifications[0].is_read, false);
});

test('duplicate recipient IDs are collapsed before persistence', async () => {
  const db = createFakeDb({ users: [activeUser(1)] });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'routine.notice',
    recipients: [1, 1, 1],
    data: notificationData(),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(db.state.notifications.length, 1);
});

test('parent recipients are limited to the specified child link', async () => {
  const users = [
    activeUser(1, { role: 'PARENT', student: null, parent: { parent_id: 101 } }),
    activeUser(2, { role: 'PARENT', student: null, parent: { parent_id: 102 } }),
  ];
  const db = createFakeDb({
    users,
    links: [{ student_id: 77, parent_id: 102 }],
  });
  const service = serviceFor(db);

  const result = await service.dispatchNotification({
    event: 'attendance.absence',
    recipients: [1, 2],
    data: notificationData({ studentId: 77 }),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(db.state.notifications[0].user_id, 2);
});

test('department heads are limited to the event department', async () => {
  const users = [
    activeUser(3, { role: 'DEPARTMENT_HEAD', student: null, department_head: { department: 'Math' } }),
    activeUser(4, { role: 'DEPARTMENT_HEAD', student: null, department_head: { department: 'Science' } }),
  ];
  const db = createFakeDb({ users });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'academic.grade_approval_pending',
    recipients: [{ userId: 3, department: 'Math' }, { userId: 4, department: 'Science' }],
    data: notificationData({ department: 'Math' }),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(db.state.notifications[0].user_id, 3);
});

test('student email and in-app preferences are enforced independently', async () => {
  const db = createFakeDb({
    users: [activeUser(1)],
    studentPreferences: [{
      student_id: 1,
      in_app_assignments: false,
      email_assignments: false,
    }],
  });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'academic.assignment_created',
    recipients: [1],
    data: notificationData({ sendEmail: true }),
  });

  assert.equal(result.inAppCreated, 0);
  assert.equal(result.emailQueued, 0);
  assert.equal(result.skippedByPreferences, 1);
  assert.equal(db.state.notifications.length, 0);
  assert.equal(db.state.outbox.length, 0);
});

test('parent email and in-app preferences are enforced independently', async () => {
  const db = createFakeDb({
    users: [activeUser(7, { role: 'PARENT', student: null, parent: { parent_id: 70 } })],
    parentPreferences: [{
      parent_id: 70,
      in_app_attendance: true,
      email_attendance: false,
    }],
    links: [{ student_id: 77, parent_id: 70 }],
  });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'attendance.absence',
    recipients: [7],
    data: notificationData({ studentId: 77, sendEmail: true }),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(result.emailQueued, 0);
  assert.equal(db.state.notifications.length, 1);
  assert.equal(db.state.outbox.length, 0);
});

test('dedupe key prevents a repeated notification and email for the same recipient', async () => {
  const db = createFakeDb({ users: [activeUser(1)] });
  const service = serviceFor(db);
  const options = {
    event: 'academic.grade_approved',
    recipients: [1],
    data: notificationData({ sendEmail: true }),
    dedupeKey: 'grade:2026:student:1',
  };

  await service.dispatchNotification(options);
  await service.dispatchNotification(options);

  assert.equal(db.state.notifications.length, 1);
  assert.equal(db.state.outbox.length, 1);
});

test('email-only applicant recipient is queued without creating an account notification or sign-in link', async () => {
  const db = createFakeDb();
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'admission.application_corrections_needed',
    recipients: [{
      emailOnly: true,
      email: 'applicant@example.test',
      fullName: 'Applicant',
      language: 'en',
    }],
    data: notificationData({
      sendEmail: true,
      noSignIn: true,
      linkPath: '/admissions/application/abc',
    }),
  });

  assert.equal(result.emailQueued, 1);
  assert.equal(db.state.notifications.length, 0);
  assert.equal(db.state.outbox.length, 1);
  assert.equal(db.state.outbox[0].recipient_user_id, null);
  const rendered = renderNotificationEmail({
    event: db.state.outbox[0].event_key,
    urgency: db.state.outbox[0].urgency,
    recipientName: db.state.outbox[0].recipient_name,
    language: db.state.outbox[0].language,
    templateData: db.state.outbox[0].template_data,
  });
  assert.doesNotMatch(rendered.text, /Sign in may be required/);
});

test('users sharing a mailbox get individual outbox rows and recipient keys', async () => {
  const sharedUsers = [
    activeUser(1, { email: 'family@example.test' }),
    activeUser(2, { email: 'family@example.test' }),
  ];
  const db = createFakeDb({ users: sharedUsers });
  const service = serviceFor(db);
  await service.dispatchNotification({
    event: 'academic.grade_approved',
    recipients: [1, 2],
    data: notificationData({ sendEmail: true }),
  });

  assert.equal(db.state.outbox.length, 2);
  assert.deepEqual(db.state.outbox.map((row) => row.recipient_key).sort(), ['user:1', 'user:2']);
  assert.deepEqual(db.state.outbox.map((row) => row.recipient_email), ['family@example.test', 'family@example.test']);
});

test('invalid email addresses are recorded as failed without sending', async () => {
  const db = createFakeDb();
  const service = serviceFor(db, {
    emailSender: { sendNotificationEmail: async () => assert.fail('invalid address must not be sent') },
  });
  await service.dispatchNotification({
    event: 'admission.application_approved',
    recipients: [{ emailOnly: true, email: 'not-an-email', fullName: 'Applicant' }],
    data: notificationData({ sendEmail: true, noSignIn: true }),
  });

  assert.equal(db.state.outbox.length, 1);
  assert.equal(db.state.outbox[0].status, 'FAILED');
  assert.match(db.state.outbox[0].last_error, /invalid/);
});

test('urgent email gets a subject prefix and SMTP failure does not reject dispatch', async () => {
  const db = createFakeDb({ users: [activeUser(1)] });
  const service = serviceFor(db, {
    emailSender: { sendNotificationEmail: async () => { throw new Error('SMTP unavailable'); } },
  });
  const result = await service.dispatchNotification({
    event: 'communication.urgent_alert',
    recipients: [1],
    urgency: 'URGENT',
    data: notificationData({ sendEmail: true }),
  });

  assert.equal(result.inAppCreated, 1);
  assert.equal(result.emailQueued, 1);
  const row = db.state.outbox[0];
  assert.equal(row.urgency, 'URGENT');
  await service.processOutbox();
  assert.equal(row.status, 'RETRY');
  assert.equal(row.attempts, 1);
  assert.match(row.last_error, /SMTP delivery failed/);

  const rendered = renderNotificationEmail({
    event: row.event_key,
    urgency: row.urgency,
    recipientName: 'A Student',
    language: 'en',
    templateData: row.template_data,
  });
  assert.match(rendered.subject, /^\[Urgent\]/);
});

test('English and Amharic templates include a greeting, link, and safe escaped HTML', () => {
  const templateData = {
    subject: '<Decision>',
    summary: '<script>alert(1)</script>',
    concernedParty: 'Student & Guardian',
    happenedAt: '24 Dec 2026, 4:00 pm',
    publicReason: 'Review <details>',
    actionRequired: 'Open the record',
    deadline: '',
    linkUrl: 'https://school.example/student/record?id=1&x=2',
    noSignIn: false,
    preferencesUrl: 'https://school.example/settings/notifications',
  };
  const english = renderNotificationEmail({
    event: 'admission.approved',
    urgency: 'IMPORTANT',
    recipientName: 'A <User>',
    language: 'en',
    templateData,
  });
  const amharic = renderNotificationEmail({
    event: 'admission.approved',
    urgency: 'ROUTINE',
    recipientName: 'ተማሪ',
    language: 'am',
    templateData,
  });

  assert.match(english.text, /Hello A <User>/);
  assert.match(english.text, /https:\/\/school\.example\/student\/record/);
  assert.match(english.html, /&lt;script&gt;/);
  assert.doesNotMatch(english.html, /<script>/);
  assert.match(english.html, /A &lt;User&gt;/);
  assert.match(english.subject, /^\[Important\]/);
  assert.equal(amharic.language, 'am');
  assert.equal(amharic.humanReviewRequired, true);
  assert.match(amharic.text, /ሰላም/);
});

test('outbox retries are limited and failed email can be retried explicitly', async () => {
  let clock = new Date('2026-12-24T10:00:00.000Z');
  const db = createFakeDb({ users: [activeUser(1)], now: () => clock });
  const service = serviceFor(db, {
    now: () => clock,
    emailSender: { sendNotificationEmail: async () => { throw new Error('SMTP unavailable'); } },
  });
  await service.dispatchNotification({
    event: 'attendance.absence',
    recipients: [1],
    data: notificationData({ sendEmail: true }),
    dedupeKey: 'attendance:1:2026-12-24',
  });

  const row = db.state.outbox[0];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (row.status === 'RETRY') clock = new Date(row.next_retry_at.getTime() + 1);
    await service.processOutbox();
  }
  assert.equal(row.status, 'FAILED');
  assert.equal(row.attempts, 5);
  assert.equal(row.next_retry_at, null);

  const retryResult = await service.retryFailedEmail(row.outbox_id);
  assert.equal(retryResult.retried, true);
  assert.equal(row.status, 'PENDING');
  assert.equal(row.attempts, 0);
});

test('Amharic preference is selected from recipient language and templates never persist secrets', async () => {
  const db = createFakeDb({
    users: [activeUser(1, { preferred_language: 'am' })],
  });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'academic.grade_approved',
    recipients: [1],
    data: notificationData({
      sendEmail: true,
      translations: {
        am: {
          subject: 'ውጤት',
          summary: 'ውጤትዎ ተለቋል።',
        },
      },
    }),
  });

  assert.equal(result.emailQueued, 1);
  assert.equal(db.state.outbox[0].language, 'am');
  assert.equal(db.state.outbox[0].template_data.translationReviewRequired, true);
  assert.doesNotMatch(JSON.stringify(db.state.outbox[0].template_data), /password|otp|token/i);
});

test('credential-bearing content is rejected before it can enter notifications or outbox', async () => {
  const db = createFakeDb({ users: [activeUser(1)] });
  const service = serviceFor(db);
  const result = await service.dispatchNotification({
    event: 'academic.assignment_created',
    recipients: [1],
    data: notificationData({ content: 'Your temporary password is abc123.' }),
  });

  assert.equal(result.reason, 'sensitive_event');
  assert.equal(db.state.notifications.length, 0);
  assert.equal(db.state.outbox.length, 0);
});
