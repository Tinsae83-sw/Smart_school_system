const PERMISSION_CATALOG = Object.freeze({
  'users.manage': 'Create, view, update, deactivate, unlock, and safely delete accounts.',
  'roles.manage': 'View and manage role-to-permission assignments.',
  'system.dashboard.read': 'View non-academic account totals on the administrator dashboard.',
  'sessions.manage': 'View and revoke active sessions for any user.',
  'sessions.self.manage': 'View and revoke sessions belonging to the signed-in user.',
  'audit.read': 'Read the system audit log.',
  'backup.restore': 'Restore an approved system backup.',
  'settings.manage': 'View and update whitelisted system settings and gateway status.',
  'analytics.read': 'Read real system analytics.',
  'communications.manage': 'Create, archive, and review school communications.',
  'notifications.manage': 'Read and manage notifications owned by the signed-in administrator.',
  'transcripts.manage': 'Generate, revoke, and view official student transcripts.',
  'students.directory.manage': 'View and search the Registrar student directory.',
  'students.enrollment.manage': 'Assign, change, and unenroll student class placements.',
  'students.transfer.override': 'Approve clearance overrides for student transfers.',
  'guardianship.manage': 'Search, link, unlink, and review parent-student guardianship requests.',
  'academic.structure.read': 'Read subject, class, roster, and class-subject structure.',
  'academic.structure.manage': 'Create, update, and delete academic structure.',
  'academic.class_subject.delete': 'Remove class-subject assignments.',
  'academic.approve': 'Review and approve academic submissions.',
  'academic.records.read': 'Read legacy student grades and teacher assigned-grade records.',
  'admissions.manage': 'Manage admission applications and registration settings.',
  'admissions.approve': 'Approve or reject admission applications.',
  'admissions.documents.review': 'Verify, reject, or request corrections to admission documents.',
  'financial.manage': 'View and manage financial operations.',
  'financial.approve': 'Approve or reject financial requests and transactions.',
});

const ALL_USER_ROLES = Object.freeze([
  'ADMIN',
  'PRINCIPAL',
  'VP_ACADEMIC',
  'VP_ADMINISTRATION',
  'DEPARTMENT_HEAD',
  'TEACHER',
  'STUDENT',
  'PARENT',
  'PTSA_REPRESENTATIVE',
  'SIC_MEMBER',
  'NON_ACADEMIC_STAFF',
  'FINANCIAL_OFFICER',
  'REGISTRAR',
]);

const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  ADMIN: [
    'users.manage',
    'roles.manage',
    'system.dashboard.read',
    'sessions.manage',
    'audit.read',
    'backup.restore',
    'guardianship.manage',
    'settings.manage',
    'analytics.read',
    'communications.manage',
    'notifications.manage',
    'sessions.self.manage',
  ],
  PRINCIPAL: [
    'admissions.manage',
    'admissions.approve',
    'admissions.documents.review',
    'financial.approve',
    'audit.read',
    'students.enrollment.manage',
    'students.transfer.override',
    'sessions.self.manage',
  ],
  VP_ACADEMIC: [
    'academic.structure.read',
    'academic.structure.manage',
    'academic.approve',
    'academic.records.read',
    'sessions.self.manage',
  ],
  VP_ADMINISTRATION: [
    'admissions.documents.review',
    'financial.manage',
    'financial.approve',
    'sessions.self.manage',
  ],
  DEPARTMENT_HEAD: [
    'academic.structure.read',
    'academic.class_subject.delete',
    'academic.approve',
    'academic.records.read',
    'sessions.self.manage',
  ],
  TEACHER: ['sessions.self.manage'],
  STUDENT: ['sessions.self.manage'],
  PARENT: ['sessions.self.manage'],
  PTSA_REPRESENTATIVE: ['sessions.self.manage'],
  SIC_MEMBER: ['sessions.self.manage'],
  NON_ACADEMIC_STAFF: ['sessions.self.manage'],
  FINANCIAL_OFFICER: [
    'financial.manage',
    'financial.approve',
    'sessions.self.manage',
  ],
  REGISTRAR: [
    'admissions.manage',
    'admissions.documents.review',
    'students.directory.manage',
    'students.enrollment.manage',
    'transcripts.manage',
    'sessions.self.manage',
  ],
});

const CORE_ADMIN_PERMISSIONS = Object.freeze([
  'users.manage',
  'roles.manage',
  'backup.restore',
]);

const ADMIN_FORBIDDEN_PREFIXES = Object.freeze([
  'academic.',
  'admissions.',
  'financial.',
]);

function isKnownPermission(permission) {
  return Object.prototype.hasOwnProperty.call(PERMISSION_CATALOG, permission);
}

function isForbiddenAdminPermission(permission) {
  return ADMIN_FORBIDDEN_PREFIXES.some((prefix) => permission.startsWith(prefix));
}

async function hasPermission(role, permission, client) {
  if (!isKnownPermission(permission)) {
    throw new TypeError(`Unknown permission: ${permission}`);
  }
  if (role === 'ADMIN' && isForbiddenAdminPermission(permission)) {
    return false;
  }
  const db = client || require('../config/prisma');
  const grant = await db.rolePermission.findFirst({
    where: { role, permission },
    select: { role: true },
  });
  return Boolean(grant);
}

async function seedRolePermissions(client) {
  const db = client || require('../config/prisma');
  const rows = Object.entries(DEFAULT_ROLE_PERMISSIONS).flatMap(([role, permissions]) =>
    permissions.map((permission) => ({ role, permission }))
  );
  return db.rolePermission.createMany({ data: rows, skipDuplicates: true });
}

/** Roles whose permissions an administrator has changed, according to the audit log. */
async function listAdminEditedRoles(client) {
  const db = client || require('../config/prisma');
  const edits = await db.auditLog.findMany({
    where: { action: 'ROLE_PERMISSIONS_UPDATED', target_type: 'Role' },
    distinct: ['target_id'],
    select: { target_id: true },
  });
  return edits.map((edit) => edit.target_id);
}

module.exports = {
  ADMIN_FORBIDDEN_PREFIXES,
  ALL_USER_ROLES,
  CORE_ADMIN_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  hasPermission,
  isForbiddenAdminPermission,
  isKnownPermission,
  listAdminEditedRoles,
  seedRolePermissions,
};
