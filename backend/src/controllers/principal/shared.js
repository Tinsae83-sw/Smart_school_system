const prisma = require('../../config/prisma');
const { sendCredentialsEmail, isEmailConfigured } = require('../../config/mailer');
const { generateEmployeeId } = require('../../utils/employeeId');
const { logError } = require('../../utils/safeLog');
const { notifyAudience } = require('../../utils/schoolCommunications');
const {
  ALLOWED_GENDERS,
  generateStrongPassword,
  validateSeniorStaffAge,
  validateEmail,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  parseTimeOrDate,
  normalizeTrimmedString,
  normalizeNamePart,
  validateSplitName,
  validatePhone,
  buildFullName,
  isFlexiblePhoneValid,
  validateStaffBase,
} = require('../../utils/principalValidators');

// Roles the principal can manage through the staff-management endpoints
const PRINCIPAL_STAFF_ROLES = [
  'VP_ACADEMIC',
  'VP_ADMINISTRATION',
  'DEPARTMENT_HEAD',
  'REGISTRAR',
  'FINANCIAL_OFFICER',
  'NON_ACADEMIC_STAFF'
];

// Roles stored in the non_academic_staff table
const NON_ACADEMIC_ROLES = ['REGISTRAR', 'FINANCIAL_OFFICER', 'NON_ACADEMIC_STAFF'];


/**
 * PRINCIPAL CONTROLLER
 * Comprehensive controller for Principal operations
 */

// Helper function to get principal ID (with or without authentication)
async function getPrincipalId(req) {
  // If authenticated, use the authenticated principal ID
  if (req.user_id) {
    return req.user_id;
  }
  
  // For development without authentication, use the first principal in the database
  const principal = await prisma.principal.findFirst({
    where: { user: { role: 'PRINCIPAL' } },
    include: { user: true }
  });
  
  if (!principal) {
    throw new Error('No principal found in database');
  }
  
  return principal.user_id;
}


/**
 * Record a principal action in the AuditLog table safely without interrupting workflow on log errors.
 */
async function recordAuditLog(userId, action, details, req = null) {
  try {
    await prisma.auditLog.create({
      data: {
        user_id: userId || null,
        action: String(action || 'PRINCIPAL_ACTION').slice(0, 255),
        ip_address: req?.ip || req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || null,
        details: details === undefined ? {} : details,
      },
    });
  } catch (err) {
    console.error('Audit log write warning:', err.message);
  }
}


const { sendAndRecordCredentials } = require('../../services/credentialDeliveryService');

/**
 * Send staff login credentials via email when SMTP is configured, persist a
 * CredentialDelivery record, and report status cleanly.
 */
async function deliverCredentialsEmail(email, fullName, password, role, employeeId, options = {}) {
  const result = await sendAndRecordCredentials({
    userId: options.userId || null,
    role,
    email,
    fullName,
    password,
    employeeId,
    expiresAt: options.expiresAt,
    attemptedBy: options.attemptedBy || null,
  });
  return {
    email_sent: result.status === 'SENT',
    email_error: result.status === 'SENT' ? null : (result.reason || 'Failed to send credentials email.'),
    delivery: result,
  };
}


/**
 * Build structured category allocations from Budget.breakdown (supports both array format and legacy key map).
 */
function buildNormalizedAllocations(budget) {
  if (!budget) return [];
  const spentByCategory = {};
  (budget.expenditures || []).forEach((exp) => {
    if (exp.status !== 'REJECTED') {
      const cat = String(exp.category || 'OTHER').toUpperCase();
      spentByCategory[cat] = (spentByCategory[cat] || 0) + Number(exp.amount || 0);
    }
  });

  const raw = budget.breakdown;
  if (raw && typeof raw === 'object' && Array.isArray(raw.allocations)) {
    return raw.allocations.map((item, idx) => {
      const cat = String(item.category || `CATEGORY_${idx + 1}`).toUpperCase();
      const allocated = Number(item.allocated_amount || 0);
      const spent = spentByCategory[cat] || Number(item.spent_amount || 0);
      return {
        allocation_id: Number(item.allocation_id) || idx + 1,
        budget_id: budget.budget_id,
        category: cat,
        allocated_amount: allocated,
        spent_amount: spent,
        remaining_amount: allocated - spent,
        fiscal_year: budget.academic_year,
        status: item.status || 'PENDING',
        note: item.note || null,
        proposed_by: item.proposed_by || 'Finance Officer',
        reviewed_at: item.reviewed_at || null,
      };
    });
  }

  // Legacy flat map e.g. { SALARIES: 100000, MATERIALS: 50000 } (excluding metadata keys)
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const entries = Object.entries(raw).filter(([k, v]) => typeof v === 'number' || (!Number.isNaN(Number(v)) && k !== 'allocations'));
    if (entries.length > 0) {
      return entries.map(([cat, amount], idx) => {
        const key = String(cat).toUpperCase();
        const allocated = Number(amount || 0);
        const spent = spentByCategory[key] || 0;
        return {
          allocation_id: idx + 1,
          budget_id: budget.budget_id,
          category: key,
          allocated_amount: allocated,
          spent_amount: spent,
          remaining_amount: allocated - spent,
          fiscal_year: budget.academic_year,
          status: 'APPROVED',
          note: null,
          proposed_by: 'System',
          reviewed_at: null,
        };
      });
    }
  }

  // Derive from expenditure categories if breakdown is empty
  const categories = Object.keys(spentByCategory);
  if (categories.length === 0) return [];
  const totalBudget = Number(budget.total_amount || 0);
  const perCategory = Math.round(totalBudget / categories.length);
  return categories.map((cat, idx) => {
    const spent = spentByCategory[cat] || 0;
    return {
      allocation_id: idx + 1,
      budget_id: budget.budget_id,
      category: cat,
      allocated_amount: perCategory,
      spent_amount: spent,
      remaining_amount: perCategory - spent,
      fiscal_year: budget.academic_year,
      status: 'PENDING',
      note: null,
      proposed_by: 'Finance Officer',
      reviewed_at: null,
    };
  });
}


/**
 * Get Academic Calendar
 * GET /api/principal/academic-calendar
 */
/**
 * Build normalized 2-term array from AcademicYear.terms JSON or fallback dates.
 */
function buildTwoTermCalendar(academicYearRow) {
  const startIso = academicYearRow?.start_date ? academicYearRow.start_date.toISOString().split('T')[0] : `${new Date().getFullYear()}-09-01`;
  const endIso = academicYearRow?.end_date ? academicYearRow.end_date.toISOString().split('T')[0] : `${new Date().getFullYear() + 1}-06-30`;
  const rawTerms = Array.isArray(academicYearRow?.terms)
    ? academicYearRow.terms
    : (typeof academicYearRow?.terms === 'string' ? (() => { try { return JSON.parse(academicYearRow.terms); } catch { return []; } })() : []);

  const defaultMidEnd = `${new Date(startIso).getFullYear() + 1}-01-20`;
  const defaultTerm2Start = `${new Date(startIso).getFullYear() + 1}-02-02`;

  const t1 = rawTerms.find((t) => Number(t?.term_number) === 1) || rawTerms[0] || {};
  const t2 = rawTerms.find((t) => Number(t?.term_number) === 2) || rawTerms[1] || {};

  const term1 = {
    term_number: 1,
    name: t1.name || 'Term 1 (Semester 1)',
    start_date: (t1.start_date || startIso).split('T')[0],
    end_date: (t1.end_date || defaultMidEnd).split('T')[0],
    exam_start_date: (t1.exam_start_date || t1.end_date || defaultMidEnd).split('T')[0],
    exam_end_date: (t1.exam_end_date || t1.end_date || defaultMidEnd).split('T')[0],
    break_periods: t1.break_periods || '',
  };
  const term2 = {
    term_number: 2,
    name: t2.name || 'Term 2 (Semester 2)',
    start_date: (t2.start_date || defaultTerm2Start).split('T')[0],
    end_date: (t2.end_date || endIso).split('T')[0],
    exam_start_date: (t2.exam_start_date || t2.end_date || endIso).split('T')[0],
    exam_end_date: (t2.exam_end_date || t2.end_date || endIso).split('T')[0],
    break_periods: t2.break_periods || '',
  };
  return [term1, term2];
}


function formatAuditDetails(raw) {
  if (raw === null || raw === undefined) return 'No additional details';
  if (typeof raw === 'string') return raw.trim() || 'No additional details';
  if (typeof raw === 'object') {
    const entries = Object.entries(raw).filter(([, v]) => v !== null && v !== undefined && v !== '');
    if (entries.length === 0) return 'Recorded action';
    return entries
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ');
  }
  return String(raw);
}

module.exports = {
  prisma,
  sendCredentialsEmail,
  isEmailConfigured,
  generateEmployeeId,
  logError,
  notifyAudience,
  ALLOWED_GENDERS,
  generateStrongPassword,
  validateSeniorStaffAge,
  validateEmail,
  parsePositiveInt,
  parseNonNegativeInt,
  parseValidDate,
  parseTimeOrDate,
  normalizeTrimmedString,
  normalizeNamePart,
  validateSplitName,
  validatePhone,
  buildFullName,
  isFlexiblePhoneValid,
  validateStaffBase,
  PRINCIPAL_STAFF_ROLES,
  NON_ACADEMIC_ROLES,
  getPrincipalId,
  recordAuditLog,
  deliverCredentialsEmail,
  buildNormalizedAllocations,
  buildTwoTermCalendar,
  formatAuditDetails,
};
