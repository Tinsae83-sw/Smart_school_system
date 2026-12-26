const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { createNotificationsForUsers } = require('../../utils/notificationEvents');

const MONEY = (value) => Math.round(Number(value || 0) * 100) / 100;

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function parseId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Record an entry in the financial audit log. Never throws.
 */
async function recordFinanceAudit({ userId, action, entityType, entityId, details, ip }) {
  try {
    await prisma.financialAuditLog.create({
      data: {
        user_id: userId || null,
        action: String(action || 'FINANCE_ACTION').slice(0, 100),
        entity_type: String(entityType || 'UNKNOWN').slice(0, 50),
        entity_id: entityId || null,
        details: details === undefined ? {} : details,
        ip_address: ip ? String(ip).slice(0, 50) : null,
      },
    });
  } catch (err) {
    logError('Financial audit log write failed:', err);
  }
}

/**
 * Resolve the Department row a DEPARTMENT_HEAD belongs to.
 * Falls back to matching the profile's free-text department name.
 */
async function getHeadDepartment(userId) {
  const head = await prisma.departmentHead.findUnique({
    where: { user_id: userId },
    include: { managed_departments: true },
  });
  if (!head) return null;

  if (head.managed_departments && head.managed_departments.length > 0) {
    return head.managed_departments[0];
  }
  if (head.department) {
    const byName = await prisma.department.findFirst({
      where: { name: { equals: head.department, mode: 'insensitive' }, is_active: true },
    });
    if (byName) return byName;
  }
  return null;
}

/**
 * Resolve the department a request acts on.
 * - DEPARTMENT_HEAD: forced to their own department (ignores client input).
 * - VP_ADMINISTRATION: may pass department_id; otherwise unrestricted.
 * - Others (PRINCIPAL, FINANCIAL_OFFICER): may pass department_id.
 */
async function resolveRequestDepartment(req, requestedDepartmentId) {
  if (req.user.role === 'DEPARTMENT_HEAD') {
    const dept = await getHeadDepartment(req.user.user_id);
    return dept ? { department: dept, forced: true } : { department: null, forced: true };
  }
  const id = parseId(requestedDepartmentId);
  if (!id) return { department: null, forced: false };
  const dept = await prisma.department.findUnique({ where: { department_id: id } });
  return { department: dept, forced: false };
}

/**
 * Find the approved AnnualBudget + DepartmentBudget row for a department
 * in an academic year. Returns nulls when nothing is approved yet.
 */
async function findApprovedDepartmentBudget(departmentId, academicYear) {
  if (!departmentId) return { annualBudget: null, departmentBudget: null };
  const annualBudget = await prisma.annualBudget.findFirst({
    where: { status: 'APPROVED', academic_year: academicYear },
    orderBy: { reviewed_at: 'desc' },
  });
  if (!annualBudget) return { annualBudget: null, departmentBudget: null };
  const departmentBudget = await prisma.departmentBudget.findFirst({
    where: { annual_budget_id: annualBudget.annual_budget_id, department_id: departmentId },
  });
  return { annualBudget, departmentBudget };
}

/**
 * Compute remaining balance for a DepartmentBudget inside a transaction,
 * locking the row to prevent concurrent overspending.
 * remaining = allocated - spent - pendingApprovedExpenditures? We keep it
 * simple and authoritative: allocated_amount - spent_amount where spent is
 * maintained transactionally. Returns null when the budget row is missing.
 */
async function lockDepartmentBudget(tx, departmentBudgetId) {
  const rows = await tx.$queryRaw`
    SELECT department_budget_id, allocated_amount, spent_amount
    FROM department_budgets
    WHERE department_budget_id = ${departmentBudgetId}
    FOR UPDATE
  `;
  if (!rows || rows.length === 0) return null;
  const row = rows[0];
  const allocated = Number(row.allocated_amount);
  const spent = Number(row.spent_amount);
  return { allocated, spent, remaining: MONEY(allocated - spent), raw: row };
}

/**
 * Notify all active users holding any of the given roles.
 */
async function notifyRoles(prismaClient, io, roles, notification) {
  try {
    const users = await prismaClient.user.findMany({
      where: { role: { in: roles }, is_active: true },
      select: { user_id: true },
    });
    return await createNotificationsForUsers(prismaClient, io, users.map((u) => u.user_id), notification);
  } catch (err) {
    logError('Role notification failed:', err);
    return 0;
  }
}

function currentAcademicYear() {
  const now = new Date();
  const year = now.getFullYear();
  // Ethiopian academic year roughly runs September–August; keep it simple:
  // if month >= September, year is "YYYY-(YYYY+1)", else "(YYYY-1)-YYYY".
  const start = now.getMonth() >= 8 ? year : year - 1;
  return `${start}-${start + 1}`;
}

module.exports = {
  prisma,
  MONEY,
  isValidDate,
  parseId,
  recordFinanceAudit,
  getHeadDepartment,
  resolveRequestDepartment,
  findApprovedDepartmentBudget,
  lockDepartmentBudget,
  notifyRoles,
  currentAcademicYear,
};
