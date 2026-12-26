const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeEmail,
  normalizeEthiopianPhone,
  findAccountIdentityConflict,
} = require('../src/utils/accountIdentity');
const {
  assertActivePositionAvailable,
  requireActiveDepartment,
  assignDepartmentHead,
  renameDepartmentReferences,
} = require('../src/services/staffIntegrity');

test('account identifiers normalize email case and Ethiopian phone prefixes', () => {
  assert.equal(normalizeEmail('  USER@Example.com '), 'user@example.com');
  assert.equal(normalizeEthiopianPhone('+251 91-234-5678'), '+251912345678');
  assert.equal(normalizeEthiopianPhone('0912345678'), '+251912345678');
  assert.equal(normalizeEthiopianPhone('912345678'), '+251912345678');
  assert.equal(normalizeEthiopianPhone('12345'), null);
});

test('identity conflicts compare normalized phone values and exclude the edited user', async () => {
  const client = {
    user: {
      findFirst: async ({ where }) => where.email?.equals === 'used@example.com' ? { user_id: 2 } : null,
      findMany: async ({ where }) => {
        assert.equal(where.phone_number.contains, '5678');
        return where.user_id?.not === 2
          ? [{ user_id: 1, phone_number: '0912-345-678' }]
          : [];
      },
    },
  };

  assert.deepEqual(
    await findAccountIdentityConflict(client, { email: ' USED@example.com ', phone_number: null }),
    { field: 'email', message: 'Email already registered.' },
  );
  assert.deepEqual(
    await findAccountIdentityConflict(client, { phone_number: '+251912345678' }, 2),
    { field: 'phone_number', message: 'Phone number already registered.' },
  );
  assert.equal(
    await findAccountIdentityConflict(client, { phone_number: '+251912345678' }, 1),
    null,
  );
});

test('active position checks reject a second active account and allow editing the same account', async () => {
  const client = {
    user: {
      findFirst: async ({ where }) =>
        where.role === 'VP_ACADEMIC' && where.user_id?.not !== 9 ? { user_id: 9 } : null,
    },
  };

  await assert.rejects(
    assertActivePositionAvailable(client, 'VP_ACADEMIC'),
    { status: 409 },
  );
  await assert.doesNotReject(assertActivePositionAvailable(client, 'VP_ACADEMIC', 9));
  await assert.doesNotReject(assertActivePositionAvailable(client, 'TEACHER'));
});

test('teacher department lookup requires an existing active department', async () => {
  const client = {
    department: {
      findFirst: async ({ where }) => where.name.equals.toLowerCase() === 'mathematics'
        ? { department_id: 7, name: 'Mathematics' }
        : null,
    },
  };

  assert.deepEqual(await requireActiveDepartment(client, ' mathematics '), {
    department_id: 7,
    name: 'Mathematics',
  });
  await assert.rejects(requireActiveDepartment(client, 'Science'), { status: 400 });
});

test('department assignment stores the DepartmentHead id, not the linked User id', async () => {
  const departmentUpdates = [];
  const client = {
    department: {
      findUnique: async () => ({
        department_id: 7,
        name: 'Mathematics',
        is_active: true,
        head_of_department_id: null,
      }),
      findMany: async () => [],
      update: async (args) => departmentUpdates.push(args),
    },
    departmentHead: {
      findUnique: async () => ({
        dept_head_id: 15,
        user: { user_id: 88, role: 'DEPARTMENT_HEAD', is_active: true },
      }),
      findMany: async () => [],
      update: async () => {},
      updateMany: async () => {},
    },
    departmentHeadAssignment: {
      updateMany: async () => {},
      create: async () => ({ assignment_id: 1 }),
    },
    teacher: { updateMany: async () => {} },
  };

  await assignDepartmentHead(client, {
    departmentId: 7,
    deptHeadId: 15,
    assignedBy: 5,
    replace: false,
  });

  assert.ok(departmentUpdates.some(({ data }) => data.head_of_department_id === 15));
  assert.ok(!departmentUpdates.some(({ data }) => data.head_of_department_id === 88));
});

test('department assignment refuses to overwrite an unmapped legacy head department', async () => {
  const client = {
    department: {
      findUnique: async () => ({
        department_id: 7,
        name: 'Mathematics',
        is_active: true,
        head_of_department_id: null,
      }),
      findFirst: async () => null,
      update: async () => assert.fail('invalid assignment must not be written'),
    },
    departmentHead: {
      findUnique: async () => ({
        dept_head_id: 15,
        department: 'Science',
        user: { user_id: 88, role: 'DEPARTMENT_HEAD', is_active: true },
      }),
    },
  };

  await assert.rejects(
    assignDepartmentHead(client, { departmentId: 7, deptHeadId: 15 }),
    { status: 409 },
  );
});

test('renaming a department updates case-insensitive teacher and head references', async () => {
  const teacherUpdates = [];
  const headUpdates = [];
  const client = {
    teacher: { updateMany: async (args) => teacherUpdates.push(args) },
    departmentHead: { updateMany: async (args) => headUpdates.push(args) },
  };

  await renameDepartmentReferences(client, 'Natural Science', 'Science');

  assert.deepEqual(teacherUpdates[0].where.department, { equals: 'Natural Science', mode: 'insensitive' });
  assert.deepEqual(headUpdates[0].where.department, { equals: 'Natural Science', mode: 'insensitive' });
});
