const SINGLE_ACTIVE_POSITION_ROLES = new Set([
  'PRINCIPAL',
  'VP_ACADEMIC',
  'VP_ADMINISTRATION',
  'FINANCIAL_OFFICER',
]);

function integrityError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function assertActivePositionAvailable(client, role, excludeUserId) {
  if (!SINGLE_ACTIVE_POSITION_ROLES.has(role)) return;

  const conflict = await client.user.findFirst({
    where: {
      role,
      is_active: true,
      ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}),
    },
    select: { user_id: true },
  });
  if (conflict) {
    const label = role.replaceAll('_', ' ').toLowerCase();
    throw integrityError(409, `An active ${label} already exists.`);
  }
}

async function requireActiveDepartment(client, name) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanName) throw integrityError(400, 'An active department is required.');

  const department = await client.department.findFirst({
    where: { name: { equals: cleanName, mode: 'insensitive' }, is_active: true },
    select: { department_id: true, name: true },
  });
  if (!department) throw integrityError(400, `Active department "${cleanName}" was not found.`);
  return department;
}

async function endDepartmentAssignment(client, departmentId) {
  await client.departmentHeadAssignment.updateMany({
    where: { department_id: departmentId, status: 'ACTIVE' },
    data: { status: 'ENDED', end_date: new Date() },
  });
}

async function assignDepartmentHead(client, { departmentId, deptHeadId, assignedBy = null, replace = true }) {
  const department = await client.department.findUnique({
    where: { department_id: departmentId },
    select: { department_id: true, name: true, is_active: true, head_of_department_id: true },
  });
  if (!department) throw integrityError(404, 'Department not found.');

  if (deptHeadId === null || deptHeadId === undefined) {
    const previousHeadId = department.head_of_department_id;
    if (previousHeadId) {
      await endDepartmentAssignment(client, departmentId);
      await client.departmentHead.updateMany({
        where: { dept_head_id: previousHeadId, department: { equals: department.name, mode: 'insensitive' } },
        data: { department: null },
      });
    }
    await client.department.update({
      where: { department_id: departmentId },
      data: { head_of_department_id: null },
    });
    return null;
  }
  if (!department.is_active) throw integrityError(409, 'An inactive department cannot have an assigned head.');

  const head = await client.departmentHead.findUnique({
    where: { dept_head_id: deptHeadId },
    include: { user: { select: { user_id: true, role: true, is_active: true } } },
  });
  if (!head || head.user.role !== 'DEPARTMENT_HEAD' || !head.user.is_active) {
    throw integrityError(400, 'The selected Department Head must have an active Department Head account.');
  }
  if (head.department && head.department.trim().toLowerCase() !== department.name.toLowerCase()) {
    const recordedDepartment = await client.department.findFirst({
      where: { name: { equals: head.department.trim(), mode: 'insensitive' } },
      select: { department_id: true, head_of_department_id: true },
    });
    if (!recordedDepartment || recordedDepartment.head_of_department_id !== head.dept_head_id) {
      throw integrityError(409, 'Department Head assignment data is inconsistent; resolve the existing assignment first.');
    }
  }
  if (department.head_of_department_id === deptHeadId) {
    await client.departmentHead.update({
      where: { dept_head_id: deptHeadId },
      data: { department: department.name },
    });
    return null;
  }

  const claimedByOther = await client.departmentHead.findMany({
    where: {
      department: { equals: department.name, mode: 'insensitive' },
      dept_head_id: { notIn: [deptHeadId, ...(department.head_of_department_id ? [department.head_of_department_id] : [])] },
    },
    select: { dept_head_id: true },
  });
  if (claimedByOther.length) {
    throw integrityError(409, 'Department assignment data is inconsistent; resolve existing Department Head assignments first.');
  }

  if (department.head_of_department_id && department.head_of_department_id !== deptHeadId && !replace) {
    throw integrityError(409, 'This department already has a Department Head.');
  }

  const otherDepartments = await client.department.findMany({
    where: { head_of_department_id: head.dept_head_id, department_id: { not: departmentId } },
    select: { department_id: true, name: true },
  });

  for (const previousDepartment of otherDepartments) {
    await endDepartmentAssignment(client, previousDepartment.department_id);
    await client.department.update({
      where: { department_id: previousDepartment.department_id },
      data: { head_of_department_id: null },
    });
  }

  if (department.head_of_department_id && department.head_of_department_id !== deptHeadId) {
    await client.departmentHead.updateMany({
      where: {
        dept_head_id: department.head_of_department_id,
        department: { equals: department.name, mode: 'insensitive' },
      },
      data: { department: null },
    });
  }
  for (const previousDepartment of otherDepartments) {
    await client.departmentHead.updateMany({
      where: {
        dept_head_id: head.dept_head_id,
        department: { equals: previousDepartment.name, mode: 'insensitive' },
      },
      data: { department: null },
    });
  }

  await client.departmentHead.update({
    where: { dept_head_id: deptHeadId },
    data: { department: department.name, appointment_date: new Date() },
  });
  await client.department.update({
    where: { department_id: departmentId },
    data: { head_of_department_id: deptHeadId },
  });
  await endDepartmentAssignment(client, departmentId);

  return client.departmentHeadAssignment.create({
    data: {
      department_id: departmentId,
      dept_head_id: deptHeadId,
      assigned_by: assignedBy,
      status: 'ACTIVE',
    },
  });
}

async function renameDepartmentReferences(client, oldName, newName) {
  if (oldName === newName) return;
  const departmentName = { equals: oldName, mode: 'insensitive' };
  await client.teacher.updateMany({ where: { department: departmentName }, data: { department: newName } });
  await client.departmentHead.updateMany({ where: { department: departmentName }, data: { department: newName } });
}

module.exports = {
  SINGLE_ACTIVE_POSITION_ROLES,
  assertActivePositionAvailable,
  requireActiveDepartment,
  assignDepartmentHead,
  renameDepartmentReferences,
};
