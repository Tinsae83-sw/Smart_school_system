const prisma = require('../config/prisma');

const ROLE_ID_CODES = {
  PRINCIPAL: 'PRI',
  VP_ACADEMIC: 'VPA',
  VP_ADMINISTRATION: 'VPAD',
  DEPARTMENT_HEAD: 'DH',
  TEACHER: 'TCH',
  ADMIN: 'ADM',
  SUPER_ADMIN: 'SADM',
  FINANCIAL_OFFICER: 'FIN',
  NON_ACADEMIC_STAFF: 'NAS',
  REGISTRAR: 'REG',
  SECURITY_STAFF: 'SEC',
};

const ROLE_TABLE_DELEGATES = {
  PRINCIPAL: 'principal',
  VP_ACADEMIC: 'vPAcademic',
  VP_ADMINISTRATION: 'vPAdministration',
  DEPARTMENT_HEAD: 'departmentHead',
  TEACHER: 'teacher',
  ADMIN: 'administrator',
  SUPER_ADMIN: 'administrator',
  NON_ACADEMIC_STAFF: 'nonAcademicStaff',
  FINANCIAL_OFFICER: 'nonAcademicStaff',
  REGISTRAR: 'nonAcademicStaff',
  SECURITY_STAFF: 'securityStaff',
};

function getRoleIdCode(role) {
  return ROLE_ID_CODES[role] || 'STF';
}

/**
 * Generates an automatic employee ID in the format `<YEAR>-<ROLE_CODE>-<0001>`.
 * Max length is <= 16 chars to fit every `@db.VarChar(20)` column in the schema.
 */
async function generateEmployeeId(role, registrationDate = new Date(), tx = prisma) {
  const year = new Date(registrationDate).getFullYear();
  const roleCode = getRoleIdCode(role);
  const prefix = `${year}-${roleCode}-`;

  const delegateName = ROLE_TABLE_DELEGATES[role];
  const delegate = delegateName ? tx[delegateName] : null;

  let maxSequence = 0;
  if (delegate) {
    const existing = await delegate.findMany({
      where: {
        employee_id: {
          startsWith: prefix,
        },
      },
      select: { employee_id: true },
    });

    for (const row of existing) {
      const suffix = row.employee_id.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (Number.isInteger(parsed) && parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  let nextSequence = maxSequence + 1;
  while (true) {
    const candidate = `${prefix}${String(nextSequence).padStart(4, '0')}`;
    if (!delegate) return candidate;

    const collision = await delegate.findUnique({
      where: { employee_id: candidate },
      select: { employee_id: true },
    });
    if (!collision) {
      return candidate;
    }
    nextSequence += 1;
  }
}

module.exports = {
  ROLE_ID_CODES,
  getRoleIdCode,
  generateEmployeeId,
};
