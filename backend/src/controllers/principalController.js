const prisma = require('../config/prisma');
const { sendCredentialsEmail, isEmailConfigured } = require('../config/mailer');
const { generateEmployeeId } = require('../utils/employeeId');
const { logError } = require('../utils/safeLog');
const { notifyAudience } = require('../utils/schoolCommunications');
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
  isFlexiblePhoneValid,
  validateStaffBase,
} = require('../utils/principalValidators');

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

/**
 * Send staff login credentials via email when SMTP is configured and report status cleanly.
 */
async function deliverCredentialsEmail(email, fullName, password, role, employeeId) {
  if (!isEmailConfigured()) {
    return { email_sent: false, email_error: 'SMTP is not configured on the server.' };
  }
  try {
    await sendCredentialsEmail(email, fullName, password, role, employeeId);
    return { email_sent: true, email_error: null };
  } catch (err) {
    logError('Failed to send credentials email', err);
    return { email_sent: false, email_error: err.message || 'Failed to send credentials email.' };
  }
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

// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get Executive Dashboard Data
 * GET /api/principal/dashboard
 */
async function getExecutiveDashboard(req, res) {
  try {
    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Get total enrollment
    const totalStudents = await prisma.student.count();
    
    // Get today's attendance
    const today = new Date().toISOString().split('T')[0];
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: { date: new Date(today) }
    });
    const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? ((presentCount / attendanceRecords.length) * 100).toFixed(1) 
      : 0;

    // Get staff count
    const staffCount = await prisma.teacher.count();

    // Get average grades by grade level
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            student: {
              include: {
                current_class: true
              }
            }
          }
        }
      }
    });

    const gradeLevelAverages = {};
    grades.forEach(grade => {
      const className = grade.submission.student.current_class?.class_name || 'Unknown';
      const gradeLevel = className.match(/\d+/)?.[0] || 'Unknown';
      
      if (!gradeLevelAverages[gradeLevel]) {
        gradeLevelAverages[gradeLevel] = { total: 0, count: 0 };
      }
      gradeLevelAverages[gradeLevel].total += Number(grade.score);
      gradeLevelAverages[gradeLevel].count += 1;
    });

    const averageGrades = {};
    Object.keys(gradeLevelAverages).forEach(level => {
      averageGrades[level] = (
        gradeLevelAverages[level].total / gradeLevelAverages[level].count
      ).toFixed(2);
    });

    // Get budget summary
    const budget = await prisma.budget.findFirst({
      where: { 
        academic_year: currentYear?.year_name || '2024-2025',
        status: 'ACTIVE'
      }
    });

    const financialHealth = budget ? {
      total_budget: Number(budget.total_amount),
      spent: Number(budget.spent_amount),
      remaining: Number(budget.remaining_amount),
      utilization_rate: budget.total_amount > 0 
        ? ((budget.spent_amount / budget.total_amount) * 100).toFixed(1)
        : 0
    } : null;

    return res.json({
      total_enrollment: totalStudents,
      attendance_rate: parseFloat(attendanceRate),
      staff_count: staffCount,
      average_grades_by_level: averageGrades,
      financial_health: financialHealth,
      academic_year: currentYear?.year_name || '2024-2025'
    });
  } catch (error) {
    logError('Dashboard error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Key Performance Indicators
 * GET /api/principal/kpi
 */
async function getKPIs(req, res) {
  try {
    // Mock data for national exam performance
    const nationalExamPerformance = {
      egsece_pass_rate: 78.5,
      esslce_pass_rate: 82.3,
      school_ranking: 3,
      total_schools_in_district: 15
    };

    // Budget utilization
    const budget = await prisma.budget.findFirst({
      where: { status: 'ACTIVE' }
    });

    const budgetUtilization = budget ? {
      utilization_rate: ((budget.spent_amount / budget.total_amount) * 100).toFixed(1)
    } : null;

    // Teacher-student ratio
    const studentCount = await prisma.student.count();
    const teacherCount = await prisma.teacher.count();
    const teacherStudentRatio = teacherCount > 0 
      ? (studentCount / teacherCount).toFixed(1) 
      : 0;

    return res.json({
      national_exam_performance: nationalExamPerformance,
      budget_utilization: budgetUtilization,
      teacher_student_ratio: parseFloat(teacherStudentRatio)
    });
  } catch (error) {
    logError('KPI error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Compliance Status
 * GET /api/principal/compliance
 */
async function getComplianceStatus(req, res) {
  try {
    // Check compliance items
    const complianceItems = {
      teacher_licensing: { status: 'COMPLIANT', last_checked: new Date() },
      safety_requirements: { status: 'COMPLIANT', last_checked: new Date() },
      reporting_deadlines: { status: 'WARNING', last_checked: new Date() },
      budget_submission: { status: 'COMPLIANT', last_checked: new Date() }
    };

    // Overall status
    const hasWarning = Object.values(complianceItems).some(item => item.status === 'WARNING');
    const hasNonCompliant = Object.values(complianceItems).some(item => item.status === 'NON_COMPLIANT');
    
    const overallStatus = hasNonCompliant ? 'NON_COMPLIANT' : (hasWarning ? 'WARNING' : 'COMPLIANT');

    return res.json({
      overall_status: overallStatus,
      items: complianceItems
    });
  } catch (error) {
    logError('Compliance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Recent Alerts & Actions
 * GET /api/principal/alerts
 */
async function getRecentAlerts(req, res) {
  try {
    const alerts = [];

    // Pending approval requests
    const pendingExpenditures = await prisma.expenditure.count({
      where: { status: 'PENDING' }
    });
    if (pendingExpenditures > 0) {
      alerts.push({
        type: 'BUDGET_APPROVAL',
        message: `${pendingExpenditures} expenditure requests pending approval`,
        priority: 'HIGH',
        created_at: new Date()
      });
    }

    // Grievances
    const pendingGrievances = await prisma.grievance.count({
      where: { status: 'PENDING' }
    });
    if (pendingGrievances > 0) {
      alerts.push({
        type: 'GRIEVANCE',
        message: `${pendingGrievances} grievances require attention`,
        priority: 'MEDIUM',
        created_at: new Date()
      });
    }

    // PTSA feedback
    const pendingPTSAFeedback = await prisma.pTSAFeedback.count({
      where: { status: 'PENDING' }
    });
    if (pendingPTSAFeedback > 0) {
      alerts.push({
        type: 'PTSA_FEEDBACK',
        message: `${pendingPTSAFeedback} PTSA feedback items pending response`,
        priority: 'MEDIUM',
        created_at: new Date()
      });
    }

    return res.json(alerts);
  } catch (error) {
    logError('Alerts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Notification & Pending Approval Summary
 * GET /api/principal/notifications/summary
 */
async function getNotificationSummary(req, res) {
  try {
    const [
      pendingExpenditures,
      pendingPurchaseRequests,
      pendingFacilities,
      pendingSIPs,
      pendingPTSAFeedback,
      pendingGrievances,
      pendingDiscipline,
      pendingLeaves,
      pendingTransfers,
      activeBudget,
    ] = await Promise.all([
      prisma.expenditure.count({ where: { status: 'PENDING' } }),
      prisma.purchaseRequest.count({ where: { status: 'PENDING' } }),
      prisma.facilityBooking.count({ where: { status: 'PENDING' } }),
      prisma.schoolImprovementPlan.count({ where: { status: 'PENDING' } }),
      prisma.pTSAFeedback.count({ where: { status: 'PENDING' } }),
      prisma.grievance.count({ where: { status: { in: ['PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'OPEN'] } } }),
      prisma.disciplinaryAction.count({ where: { status: 'PENDING' } }),
      prisma.staffLeaveRequest.count({ where: { status: 'PENDING' } }),
      prisma.staffTransfer.count({ where: { status: 'PENDING' } }),
      prisma.budget.findFirst({ where: { status: 'ACTIVE' }, include: { expenditures: true } }),
    ]);

    const normalizedAllocations = buildNormalizedAllocations(activeBudget);
    const pendingAllocations = normalizedAllocations.filter((a) => a.status === 'PENDING').length;

    const counts = {
      expenditures: pendingExpenditures,
      purchase_requests: pendingPurchaseRequests,
      allocations: pendingAllocations,
      facility_bookings: pendingFacilities,
      financial_total: pendingExpenditures + pendingPurchaseRequests + pendingAllocations + pendingFacilities,
      sips: pendingSIPs,
      ptsa_feedback: pendingPTSAFeedback,
      governance_total: pendingSIPs + pendingPTSAFeedback,
      grievances: pendingGrievances,
      discipline: pendingDiscipline,
      leave_requests: pendingLeaves,
      transfers: pendingTransfers,
      grievances_total: pendingGrievances + pendingDiscipline + pendingLeaves + pendingTransfers,
    };
    const total = counts.financial_total + counts.governance_total + counts.grievances_total;

    const items = [];
    if (pendingAllocations > 0) {
      items.push({
        id: 'allocations',
        category: 'FINANCIAL',
        title: `${pendingAllocations} budget allocation${pendingAllocations > 1 ? 's' : ''} awaiting review`,
        description: 'Review and approve or flag category allocations from Finance',
        href: '/principal/financial',
        count: pendingAllocations,
        priority: 'HIGH',
      });
    }
    if (pendingExpenditures > 0) {
      items.push({
        id: 'expenditures',
        category: 'FINANCIAL',
        title: `${pendingExpenditures} expenditure request${pendingExpenditures > 1 ? 's' : ''} pending`,
        description: 'Approve or reject submitted school expenses',
        href: '/principal/financial',
        count: pendingExpenditures,
        priority: 'HIGH',
      });
    }
    if (pendingPurchaseRequests > 0) {
      items.push({
        id: 'purchase_requests',
        category: 'FINANCIAL',
        title: `${pendingPurchaseRequests} purchase request${pendingPurchaseRequests > 1 ? 's' : ''} pending`,
        description: 'Approve or reject Finance Officer purchase requests',
        href: '/principal/financial',
        count: pendingPurchaseRequests,
        priority: 'MEDIUM',
      });
    }
    if (pendingFacilities > 0) {
      items.push({
        id: 'facility_bookings',
        category: 'FINANCIAL',
        title: `${pendingFacilities} facility booking${pendingFacilities > 1 ? 's' : ''} pending`,
        description: 'Approve or decline requested campus facilities',
        href: '/principal/financial',
        count: pendingFacilities,
        priority: 'MEDIUM',
      });
    }
    if (pendingSIPs > 0) {
      items.push({
        id: 'sips',
        category: 'GOVERNANCE',
        title: `${pendingSIPs} School Improvement Plan${pendingSIPs > 1 ? 's' : ''} awaiting approval`,
        description: 'Review SIC improvement plan submissions',
        href: '/principal/governance',
        count: pendingSIPs,
        priority: 'HIGH',
      });
    }
    if (pendingPTSAFeedback > 0) {
      items.push({
        id: 'ptsa_feedback',
        category: 'GOVERNANCE',
        title: `${pendingPTSAFeedback} PTSA feedback item${pendingPTSAFeedback > 1 ? 's' : ''} awaiting response`,
        description: 'Respond to parent & community feedback',
        href: '/principal/governance',
        count: pendingPTSAFeedback,
        priority: 'MEDIUM',
      });
    }
    if (pendingGrievances > 0) {
      items.push({
        id: 'grievances',
        category: 'GRIEVANCES',
        title: `${pendingGrievances} grievance${pendingGrievances > 1 ? 's' : ''} require resolution`,
        description: 'Resolve or escalate active grievances',
        href: '/principal/grievances',
        count: pendingGrievances,
        priority: 'HIGH',
      });
    }
    if (pendingDiscipline > 0) {
      items.push({
        id: 'discipline',
        category: 'DISCIPLINE',
        title: `${pendingDiscipline} disciplinary action${pendingDiscipline > 1 ? 's' : ''} pending approval`,
        description: 'Review recommended student disciplinary actions',
        href: '/principal/grievances',
        count: pendingDiscipline,
        priority: 'HIGH',
      });
    }
    if (pendingLeaves > 0) {
      items.push({
        id: 'leave_requests',
        category: 'WELFARE',
        title: `${pendingLeaves} staff leave request${pendingLeaves > 1 ? 's' : ''} pending`,
        description: 'Approve or reject staff leave requests',
        href: '/principal/grievances',
        count: pendingLeaves,
        priority: 'MEDIUM',
      });
    }
    if (pendingTransfers > 0) {
      items.push({
        id: 'transfers',
        category: 'WELFARE',
        title: `${pendingTransfers} staff transfer request${pendingTransfers > 1 ? 's' : ''} pending`,
        description: 'Review pending staff transfer requests',
        href: '/principal/grievances',
        count: pendingTransfers,
        priority: 'MEDIUM',
      });
    }

    return res.json({
      total,
      counts,
      items,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    logError('Get notification summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== STAFF MANAGEMENT ====================

/**
 * Register Senior Staff (VP Academic, VP Admin, Department Head)
 * POST /api/principal/staff/register
 */
async function registerSeniorStaff(req, res) {
  try {
    const {
      full_name,
      email,
      phone_number,
      password,
      role,
      department,
      appointment_date,
      age,
      gender
    } = req.body;

    // Validate role - only principal-manageable staff roles allowed
    if (!role || !PRINCIPAL_STAFF_ROLES.includes(role)) {
      return res.status(400).json({
        error: 'Invalid role. Principal can only register senior staff or non-academic roles (Registrar, Financial Officer, Non-Academic Staff)'
      });
    }

    const baseErrors = validateStaffBase({ full_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const ageCheck = validateSeniorStaffAge(age, { required: true });
    if (!ageCheck.valid) {
      return res.status(400).json({ error: ageCheck.error });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    const cleanName = normalizeTrimmedString(full_name);
    const cleanEmail = normalizeTrimmedString(email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(phone_number) || null;
    const cleanDept = normalizeTrimmedString(department);

    let parsedAppointmentDate = null;
    if (appointment_date) {
      parsedAppointmentDate = parseValidDate(appointment_date);
      if (!parsedAppointmentDate) {
        return res.status(400).json({ error: 'Invalid appointment_date format' });
      }
    }

    if (role === 'DEPARTMENT_HEAD') {
      if (!cleanDept) {
        return res.status(400).json({ error: 'Department is required for Department Head registration.' });
      }
      const existingDept = await prisma.department.findUnique({
        where: { name: cleanDept }
      });
      if (!existingDept || !existingDept.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    } else if (cleanDept) {
      const existingDept = await prisma.department.findUnique({
        where: { name: cleanDept }
      });
      if (!existingDept || !existingDept.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Generate strong temporary password if not explicitly provided
    const bcrypt = require('bcrypt');
    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);

    // Auto-generate Employee ID (Year-RoleCode-Sequence)
    const registrationDate = new Date();
    const generatedEmployeeId = await generateEmployeeId(role, registrationDate);

    // Create user and role-specific record atomically
    const { user, roleRecord } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role,
          is_active: true,
          must_change_password: true
        }
      });

      let createdRoleRecord;
      if (role === 'VP_ACADEMIC') {
        createdRoleRecord = await tx.vPAcademic.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            appointment_date: parsedAppointmentDate
          }
        });
      } else if (role === 'VP_ADMINISTRATION') {
        createdRoleRecord = await tx.vPAdministration.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            appointment_date: parsedAppointmentDate
          }
        });
      } else if (role === 'DEPARTMENT_HEAD') {
        createdRoleRecord = await tx.departmentHead.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            department: cleanDept || null,
            appointment_date: parsedAppointmentDate
          }
        });

        if (cleanDept) {
          const dept = await tx.department.findUnique({
            where: { name: cleanDept }
          });

          if (dept) {
            await tx.department.update({
              where: { department_id: dept.department_id },
              data: { head_of_department_id: createdUser.user_id }
            });
          }
        }
      } else if (NON_ACADEMIC_ROLES.includes(role)) {
        createdRoleRecord = await tx.nonAcademicStaff.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            role,
            department: cleanDept || null,
            hire_date: registrationDate
          }
        });
      }

      return { user: createdUser, roleRecord: createdRoleRecord };
    });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      role,
      roleRecord.employee_id
    );

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'REGISTER_SENIOR_STAFF', {
      target_user_id: user.user_id,
      employee_id: roleRecord.employee_id,
      role: user.role,
      email: user.email,
      age: ageCheck.value,
      gender: cleanGender,
      email_sent: emailResult.email_sent
    }, req);

    return res.status(201).json({
      message: `${role} registered successfully`,
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      employee_id: roleRecord.employee_id,
      age: ageCheck.value,
      email_sent: emailResult.email_sent,
      email_error: emailResult.email_error
    });
  } catch (error) {
    logError('Register senior staff error:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email or employee ID already exists' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get All Senior Staff
 * GET /api/principal/staff/senior
 */
async function getSeniorStaff(req, res) {
  try {
    const vpsAcademic = await prisma.vPAcademic.findMany({
      include: { user: true }
    });

    const vpsAdmin = await prisma.vPAdministration.findMany({
      include: { user: true }
    });

    const deptHeads = await prisma.departmentHead.findMany({
      include: { user: true }
    });

    const nonAcademicStaff = await prisma.nonAcademicStaff.findMany({
      include: { user: true }
    });

    const seniorStaff = [
      ...vpsAcademic.map(vp => ({
        ...vp.user,
        role: 'VP_ACADEMIC',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...vpsAdmin.map(vp => ({
        ...vp.user,
        role: 'VP_ADMINISTRATION',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...deptHeads.map(dh => ({
        ...dh.user,
        role: 'DEPARTMENT_HEAD',
        employee_id: dh.employee_id,
        department: dh.department,
        appointment_date: dh.appointment_date,
        status: dh.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...nonAcademicStaff.map(s => ({
        ...s.user,
        role: s.user.role,
        employee_id: s.employee_id,
        department: s.department,
        hire_date: s.hire_date,
        status: s.user.is_active ? 'ACTIVE' : 'INACTIVE'
      }))
    ];

    return res.json(seniorStaff);
  } catch (error) {
    logError('Get senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update Senior Staff Details
 * PUT /api/principal/staff/senior/:id
 */
async function updateSeniorStaff(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid staff user ID' });
    }
    const { full_name, email, phone_number, department } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if user is principal-manageable staff
    if (!PRINCIPAL_STAFF_ROLES.includes(user.role)) {
      return res.status(403).json({ error: 'Can only update staff managed by the principal' });
    }

    const baseErrors = validateStaffBase({ full_name, email, phone_number, isCreate: false });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail !== undefined && cleanEmail !== user.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (emailTaken) {
        return res.status(409).json({ error: 'Email already registered' });
      }
    }

    const cleanDept = department !== undefined ? normalizeTrimmedString(department) : undefined;
    if (cleanDept) {
      const deptExists = await prisma.department.findUnique({ where: { name: cleanDept } });
      if (!deptExists || !deptExists.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    }
    if (user.role === 'DEPARTMENT_HEAD' && cleanDept !== undefined && !cleanDept) {
      return res.status(400).json({ error: 'Department cannot be empty for a Department Head.' });
    }

    // Build user update data
    const userData = {};
    if (full_name !== undefined) userData.full_name = normalizeTrimmedString(full_name);
    if (cleanEmail !== undefined) userData.email = cleanEmail;
    if (phone_number !== undefined) userData.phone_number = normalizeTrimmedString(phone_number) || null;

    // Update user
    const updatedUser = await prisma.user.update({
      where: { user_id: userId },
      data: userData
    });

    // Update department if department head
    let updatedDepartment = null;
    if (user.role === 'DEPARTMENT_HEAD' && cleanDept !== undefined) {
      const oldDeptHead = await prisma.departmentHead.findUnique({
        where: { user_id: userId }
      });

      // Remove this user as head from old department if it existed
      if (oldDeptHead && oldDeptHead.department) {
        const oldDept = await prisma.department.findUnique({
          where: { name: oldDeptHead.department }
        });
        if (oldDept && oldDept.head_of_department_id === userId) {
          await prisma.department.update({
            where: { department_id: oldDept.department_id },
            data: { head_of_department_id: null }
          });
        }
      }

      // Update department head's department
      const updatedDeptHead = await prisma.departmentHead.update({
        where: { user_id: userId },
        data: { department: cleanDept || null }
      });
      updatedDepartment = updatedDeptHead.department;

      // If new department is provided, assign this user as head
      if (cleanDept) {
        const newDept = await prisma.department.findUnique({
          where: { name: cleanDept }
        });

        if (newDept) {
          await prisma.department.update({
            where: { department_id: newDept.department_id },
            data: { head_of_department_id: userId }
          });
        }
      }
    } else if (NON_ACADEMIC_ROLES.includes(user.role) && cleanDept !== undefined) {
      const updatedStaff = await prisma.nonAcademicStaff.update({
        where: { user_id: userId },
        data: { department: cleanDept || null }
      });
      updatedDepartment = updatedStaff.department;
    }

    // Fetch updated staff data to return
    let staffData;
    if (user.role === 'VP_ACADEMIC') {
      const vp = await prisma.vPAcademic.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...vp.user,
        role: 'VP_ACADEMIC',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (user.role === 'VP_ADMINISTRATION') {
      const vp = await prisma.vPAdministration.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...vp.user,
        role: 'VP_ADMINISTRATION',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (user.role === 'DEPARTMENT_HEAD') {
      const dh = await prisma.departmentHead.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...dh.user,
        role: 'DEPARTMENT_HEAD',
        employee_id: dh.employee_id,
        department: dh.department,
        appointment_date: dh.appointment_date,
        status: dh.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (NON_ACADEMIC_ROLES.includes(user.role)) {
      const staff = await prisma.nonAcademicStaff.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      if (staff) {
        staffData = {
          ...staff.user,
          role: staff.user.role,
          employee_id: staff.employee_id,
          department: staff.department,
          status: staff.user.is_active ? 'ACTIVE' : 'INACTIVE'
        };
      }
    }

    return res.json({
      message: 'Senior staff updated successfully',
      user_id: updatedUser.user_id,
      staff: staffData
    });
  } catch (error) {
    logError('Update senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Terminate/Transfer Senior Staff
 * DELETE /api/principal/staff/senior/:id
 */
async function terminateSeniorStaff(req, res) {
  try {
    const targetUserId = parsePositiveInt(req.params.id);
    if (!targetUserId) {
      return res.status(400).json({ error: 'Invalid staff user ID' });
    }
    const { reason, transfer_to } = req.body || {};

    const user = await prisma.user.findUnique({
      where: { user_id: targetUserId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!PRINCIPAL_STAFF_ROLES.includes(user.role)) {
      return res.status(403).json({ error: 'Can only terminate staff managed by the principal' });
    }

    // Create audit log
    const principalUserId = await getPrincipalId(req);
    await prisma.auditLog.create({
      data: {
        user_id: principalUserId,
        action: req.query.permanent === 'true' ? 'DELETE_SENIOR_STAFF' : 'TERMINATE_SENIOR_STAFF',
        details: {
          target_user_id: targetUserId,
          reason: normalizeTrimmedString(reason) || null,
          transfer_to: normalizeTrimmedString(transfer_to) || null
        }
      }
    });

    if (req.query.permanent === 'true') {
      try {
        await prisma.user.delete({ where: { user_id: targetUserId } });
      } catch (deleteError) {
        if (deleteError.code === 'P2003' || deleteError.code === 'P2014') {
          return res.status(409).json({
            error: 'Cannot permanently delete this staff member because they are still referenced by other records (e.g. classes, departments). Reassign those records first or deactivate instead.'
          });
        }
        throw deleteError;
      }

      return res.json({
        message: 'Staff member deleted permanently',
        user_id: targetUserId
      });
    }

    // Deactivate user
    await prisma.user.update({
      where: { user_id: targetUserId },
      data: { is_active: false }
    });

    return res.json({
      message: 'Senior staff terminated/transferred successfully',
      user_id: targetUserId
    });
  } catch (error) {
    logError('Terminate senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * View Staff Performance Summaries
 * GET /api/principal/staff/performance
 */
async function getStaffPerformance(req, res) {
  try {
    const { academic_year, term } = req.query;

    const performances = await prisma.staffPerformance.findMany({
      where: {
        academic_year: academic_year || '2024-2025',
        term: term || '1'
      }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(performances.map(p => p.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = performances.map(p => ({
      ...p,
      user: userMap.get(p.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get All Departments
 * GET /api/principal/departments
 */
async function getDepartments(req, res) {
  try {
    const departments = await prisma.department.findMany({
      include: {
        head_of_department: {
          include: { user: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    return res.json(departments);
  } catch (error) {
    logError('Get departments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create Department
 * POST /api/principal/departments
 */
async function createDepartment(req, res) {
  try {
    const { name, code, description, head_of_department_id } = req.body;
    const cleanName = normalizeTrimmedString(name);
    const cleanCode = normalizeTrimmedString(code).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Department name must be between 2 and 100 characters.' });
    }

    if (cleanCode && !/^[A-Z0-9_-]{2,20}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Department code must be 2–20 alphanumeric characters (dashes/underscores allowed).' });
    }

    if (cleanDesc.length > 500) {
      return res.status(400).json({ error: 'Department description must be 500 characters or fewer.' });
    }

    let headId = null;
    if (head_of_department_id !== undefined && head_of_department_id !== null && head_of_department_id !== '') {
      headId = parsePositiveInt(head_of_department_id);
      if (!headId) {
        return res.status(400).json({ error: 'Invalid head_of_department_id' });
      }
    }

    // Check if department name already exists
    const existingDept = await prisma.department.findUnique({
      where: { name: cleanName }
    });

    if (existingDept) {
      return res.status(409).json({ error: 'Department with this name already exists' });
    }

    // Check if code already exists (if provided)
    if (cleanCode) {
      const existingCode = await prisma.department.findUnique({
        where: { code: cleanCode }
      });

      if (existingCode) {
        return res.status(409).json({ error: 'Department with this code already exists' });
      }
    }

    const department = await prisma.department.create({
      data: {
        name: cleanName,
        code: cleanCode || null,
        description: cleanDesc || null,
        head_of_department_id: headId
      },
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.status(201).json(department);
  } catch (error) {
    logError('Create department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update Department
 * PUT /api/principal/departments/:id
 */
async function updateDepartment(req, res) {
  try {
    const deptId = parsePositiveInt(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID' });
    }
    const { name, code, description, head_of_department_id, is_active } = req.body;

    const existingDept = await prisma.department.findUnique({
      where: { department_id: deptId }
    });

    if (!existingDept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const cleanName = name !== undefined ? normalizeTrimmedString(name) : undefined;
    const cleanCode = code !== undefined ? normalizeTrimmedString(code).toUpperCase() : undefined;
    const cleanDesc = description !== undefined ? normalizeTrimmedString(description) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 100)) {
      return res.status(400).json({ error: 'Department name must be between 2 and 100 characters.' });
    }

    if (cleanCode && !/^[A-Z0-9_-]{2,20}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Department code must be 2–20 alphanumeric characters (dashes/underscores allowed).' });
    }

    if (cleanDesc !== undefined && cleanDesc.length > 500) {
      return res.status(400).json({ error: 'Department description must be 500 characters or fewer.' });
    }

    // Check if name is being changed and if new name already exists
    if (cleanName && cleanName !== existingDept.name) {
      const nameExists = await prisma.department.findUnique({
        where: { name: cleanName }
      });

      if (nameExists) {
        return res.status(409).json({ error: 'Department with this name already exists' });
      }
    }

    // Check if code is being changed and if new code already exists
    if (cleanCode && cleanCode !== existingDept.code) {
      const codeExists = await prisma.department.findUnique({
        where: { code: cleanCode }
      });

      if (codeExists) {
        return res.status(409).json({ error: 'Department with this code already exists' });
      }
    }

    // Build update data object
    const updateData = {};
    if (cleanName !== undefined) updateData.name = cleanName;
    if (cleanCode !== undefined) updateData.code = cleanCode || null;
    if (cleanDesc !== undefined) updateData.description = cleanDesc || null;
    if (head_of_department_id !== undefined) {
      if (head_of_department_id === null || head_of_department_id === '') {
        updateData.head_of_department_id = null;
      } else {
        const headId = parsePositiveInt(head_of_department_id);
        if (!headId) {
          return res.status(400).json({ error: 'Invalid head_of_department_id' });
        }
        updateData.head_of_department_id = headId;
      }
    }
    if (is_active !== undefined) updateData.is_active = Boolean(is_active);

    const department = await prisma.department.update({
      where: { department_id: deptId },
      data: updateData,
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.json(department);
  } catch (error) {
    logError('Update department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Department
 * DELETE /api/principal/departments/:id
 */
async function deleteDepartment(req, res) {
  try {
    const deptId = parsePositiveInt(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID' });
    }

    const existingDept = await prisma.department.findUnique({
      where: { department_id: deptId }
    });

    if (!existingDept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    // Check if department has any teachers
    const teachersCount = await prisma.teacher.count({
      where: { department: existingDept.name }
    });

    if (teachersCount > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete department with assigned teachers. Please reassign teachers first.' 
      });
    }

    // Soft delete by setting is_active to false
    const department = await prisma.department.update({
      where: { department_id: deptId },
      data: { is_active: false },
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.json({ 
      message: 'Department deactivated successfully',
      department 
    });
  } catch (error) {
    logError('Delete department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get All Teachers
 * GET /api/principal/staff/teachers
 */
async function getTeachers(req, res) {
  try {
    const teachers = await prisma.teacher.findMany({
      include: { user: true }
    });

    const teacherData = teachers.map(teacher => ({
      user_id: teacher.user.user_id,
      full_name: teacher.user.full_name,
      email: teacher.user.email,
      phone_number: teacher.user.phone_number,
      role: 'TEACHER',
      employee_id: teacher.employee_id,
      department: teacher.department,
      qualification: teacher.degree_level,
      years_of_experience: teacher.experience_years,
      gender: teacher.gender,
      age: teacher.age,
      status: teacher.user.is_active ? 'ACTIVE' : 'INACTIVE'
    }));

    return res.json(teacherData);
  } catch (error) {
    logError('Get teachers error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}

/**
 * Create Teacher
 * POST /api/principal/staff/teachers
 */
async function createTeacher(req, res) {
  try {
    const {
      full_name,
      email,
      phone_number,
      password,
      department,
      qualification,
      years_of_experience,
      gender,
      age,
      hire_date
    } = req.body;

    const baseErrors = validateStaffBase({ full_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const cleanName = normalizeTrimmedString(full_name);
    const cleanEmail = normalizeTrimmedString(email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(phone_number) || null;
    const cleanDept = normalizeTrimmedString(department) || null;

    const validQualifications = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    const cleanQualification = normalizeTrimmedString(qualification).toUpperCase() || null;
    if (cleanQualification && !validQualifications.includes(cleanQualification)) {
      return res.status(400).json({ error: 'Invalid qualification. Allowed: BACHELOR, MASTER, PHD, DIPLOMA, OTHER.' });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    let parsedExperience = 0;
    if (years_of_experience !== undefined && years_of_experience !== null && years_of_experience !== '') {
      const exp = parseNonNegativeInt(years_of_experience);
      if (exp === null || exp > 60) {
        return res.status(400).json({ error: 'Years of experience must be an integer between 0 and 60.' });
      }
      parsedExperience = exp;
    }

    let parsedAge = null;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const numAge = parsePositiveInt(age);
      if (!numAge || numAge < 18 || numAge > 100) {
        return res.status(400).json({ error: 'Teacher age must be between 18 and 100.' });
      }
      parsedAge = numAge;
    }

    let parsedHireDate = null;
    if (hire_date) {
      parsedHireDate = parseValidDate(hire_date);
      if (!parsedHireDate) {
        return res.status(400).json({ error: 'Invalid hire_date format.' });
      }
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Generate strong temporary password if omitted
    const bcrypt = require('bcrypt');
    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);

    // Auto-generate Employee ID (Year-TCH-Sequence)
    const generatedEmployeeId = await generateEmployeeId('TEACHER', new Date());

    const { user, teacher } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role: 'TEACHER',
          is_active: true,
          must_change_password: true
        }
      });

      const createdTeacher = await tx.teacher.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: generatedEmployeeId,
          department: cleanDept,
          degree_level: cleanQualification,
          experience_years: parsedExperience,
          gender: cleanGender,
          age: parsedAge,
          hire_date: parsedHireDate
        }
      });

      return { user: createdUser, teacher: createdTeacher };
    });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      'TEACHER',
      teacher.employee_id
    );

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'CREATE_TEACHER', {
      target_user_id: user.user_id,
      employee_id: teacher.employee_id,
      email: user.email,
      department: cleanDept,
      email_sent: emailResult.email_sent
    }, req);

    return res.status(201).json({
      message: 'Teacher created successfully',
      user_id: user.user_id,
      email: user.email,
      employee_id: teacher.employee_id,
      email_sent: emailResult.email_sent,
      email_error: emailResult.email_error
    });
  } catch (error) {
    logError('Create teacher error:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email or employee ID already exists' });
    }
    return res.status(500).json({
      error: 'Internal server error',
      ...(process.env.NODE_ENV !== 'production' && { details: error.message })
    });
  }
}

/**
 * Update Teacher Details
 * PUT /api/principal/staff/teachers/:id
 */
async function updateTeacher(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid teacher user ID' });
    }
    const { full_name, email, phone_number, department, qualification, years_of_experience, gender, age } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Can only update teachers' });
    }

    const baseErrors = validateStaffBase({ full_name, email, phone_number, isCreate: false });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail !== undefined && cleanEmail !== user.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (emailTaken) {
        return res.status(409).json({ error: 'Email already registered' });
      }
    }

    const validQualifications = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    let cleanQualification;
    if (qualification !== undefined) {
      cleanQualification = normalizeTrimmedString(qualification).toUpperCase() || null;
      if (cleanQualification && !validQualifications.includes(cleanQualification)) {
        return res.status(400).json({ error: 'Invalid qualification. Allowed: BACHELOR, MASTER, PHD, DIPLOMA, OTHER.' });
      }
    }

    let cleanGender;
    if (gender !== undefined) {
      cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
      if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
        return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
      }
    }

    let parsedExperience;
    if (years_of_experience !== undefined && years_of_experience !== null && years_of_experience !== '') {
      const exp = parseNonNegativeInt(years_of_experience);
      if (exp === null || exp > 60) {
        return res.status(400).json({ error: 'Years of experience must be an integer between 0 and 60.' });
      }
      parsedExperience = exp;
    }

    let parsedAge;
    if (age !== undefined) {
      if (age === null || age === '' || Number(age) === 0) {
        parsedAge = null;
      } else {
        const numAge = parsePositiveInt(age);
        if (!numAge || numAge < 18 || numAge > 100) {
          return res.status(400).json({ error: 'Teacher age must be between 18 and 100.' });
        }
        parsedAge = numAge;
      }
    }

    // Build update data object only with provided fields
    const userData = {};
    if (full_name !== undefined) userData.full_name = normalizeTrimmedString(full_name);
    if (cleanEmail !== undefined) userData.email = cleanEmail;
    if (phone_number !== undefined) userData.phone_number = normalizeTrimmedString(phone_number) || null;

    // Update user
    const updatedUser = await prisma.user.update({
      where: { user_id: userId },
      data: userData
    });

    // Build teacher update data
    const teacherData = {};
    if (department !== undefined) teacherData.department = normalizeTrimmedString(department) || null;
    if (qualification !== undefined) teacherData.degree_level = cleanQualification;
    if (parsedExperience !== undefined) teacherData.experience_years = parsedExperience;
    if (gender !== undefined) teacherData.gender = cleanGender;
    if (age !== undefined) teacherData.age = parsedAge;

    // Update teacher record
    const updatedTeacher = await prisma.teacher.update({
      where: { user_id: userId },
      data: teacherData
    });

    return res.json({
      message: 'Teacher updated successfully',
      user_id: updatedUser.user_id,
      staff: {
        user_id: updatedUser.user_id,
        full_name: updatedUser.full_name,
        email: updatedUser.email,
        phone_number: updatedUser.phone_number,
        role: 'TEACHER',
        employee_id: updatedTeacher.employee_id,
        department: updatedTeacher.department,
        qualification: updatedTeacher.degree_level,
        years_of_experience: updatedTeacher.experience_years,
        gender: updatedTeacher.gender,
        age: updatedTeacher.age,
        status: updatedUser.is_active ? 'ACTIVE' : 'INACTIVE'
      }
    });
  } catch (error) {
    logError('Update teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Teacher
 * DELETE /api/principal/staff/teachers/:id
 */
async function deleteTeacher(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid teacher user ID' });
    }

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Can only delete teachers' });
    }

    if (req.query.permanent === 'true') {
      try {
        await prisma.user.delete({ where: { user_id: userId } });
      } catch (deleteError) {
        if (deleteError.code === 'P2003' || deleteError.code === 'P2014') {
          return res.status(409).json({
            error: 'Cannot permanently delete this teacher because they are still referenced by other records (e.g. classes, subjects). Reassign those records first or deactivate instead.'
          });
        }
        throw deleteError;
      }

      return res.json({
        message: 'Teacher deleted permanently',
        user_id: userId
      });
    }

    // Deactivate user instead of deleting
    await prisma.user.update({
      where: { user_id: userId },
      data: { is_active: false }
    });

    return res.json({
      message: 'Teacher deleted successfully',
      user_id: userId
    });
  } catch (error) {
    logError('Delete teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== SCHOOL SETTINGS ====================

/**
 * Get School Settings (general endpoint for frontend)
 * GET /api/principal/settings
 */
async function getSchoolSettings(req, res) {
  try {
    let profile = await prisma.schoolProfile.findFirst();
    
    if (!profile) {
      // Create default profile
      profile = await prisma.schoolProfile.create({
        data: {
          school_name: 'Default High School',
          address: 'Addis Ababa, Ethiopia',
          phone_number: '+251911000000',
          email: 'school@example.com',
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: 'Principal Name'
        }
      });
    }

    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Transform to match frontend expectations
    const settings = {
      school_id: profile.profile_id,
      school_name: profile.school_name,
      address: profile.address,
      phone: profile.phone_number,
      email: profile.email,
      principal_name: profile.principal_name,
      academic_year: currentYear?.year_name || '2024-2025',
      current_term: profile.current_term || 'First Semester',
      school_type: profile.school_type || 'High School',
      grades_offered: profile.grades_offered || '9-12',
      established_year: profile.established_date ? new Date(profile.established_date).getFullYear() : 2010,
      student_capacity: profile.student_capacity || 2000,
      mission_statement: profile.motto || '',
      vision_statement: profile.vision_statement || ''
    };

    return res.json(settings);
  } catch (error) {
    logError('Get school settings error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Manage School Profile
 * GET /api/principal/settings/profile
 */
async function getSchoolProfile(req, res) {
  try {
    let profile = await prisma.schoolProfile.findFirst();
    
    if (!profile) {
      // Create default profile
      profile = await prisma.schoolProfile.create({
        data: {
          school_name: 'Default High School',
          address: 'Addis Ababa, Ethiopia',
          phone_number: '+251911000000',
          email: 'school@example.com',
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: 'Principal Name'
        }
      });
    }

    return res.json(profile);
  } catch (error) {
    logError('Get school profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update School Profile
 * PUT /api/principal/settings/profile
 */
async function updateSchoolProfile(req, res) {
  try {
    const { school_name, address, phone_number, email, logo_url, motto, principal_name } = req.body;
    const cleanName = school_name !== undefined ? normalizeTrimmedString(school_name) : undefined;
    const cleanAddress = address !== undefined ? normalizeTrimmedString(address) : undefined;
    const cleanPhone = phone_number !== undefined ? normalizeTrimmedString(phone_number) : undefined;
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    const cleanPrincipal = principal_name !== undefined ? normalizeTrimmedString(principal_name) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 150)) {
      return res.status(400).json({ error: 'School name must be between 2 and 150 characters.' });
    }
    if (cleanAddress !== undefined && (cleanAddress.length < 3 || cleanAddress.length > 255)) {
      return res.status(400).json({ error: 'Address must be between 3 and 255 characters.' });
    }
    if (cleanEmail !== undefined && cleanEmail !== '' && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid school email address.' });
    }
    if (cleanPhone !== undefined && cleanPhone !== '' && !isFlexiblePhoneValid(cleanPhone)) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }

    const profile = await prisma.schoolProfile.findFirst();

    if (profile) {
      const updated = await prisma.schoolProfile.update({
        where: { profile_id: profile.profile_id },
        data: {
          school_name: cleanName || profile.school_name,
          address: cleanAddress || profile.address,
          phone_number: cleanPhone !== undefined ? (cleanPhone || profile.phone_number) : profile.phone_number,
          email: cleanEmail !== undefined ? (cleanEmail || profile.email) : profile.email,
          logo_url: logo_url !== undefined ? logo_url : profile.logo_url,
          motto: motto !== undefined ? normalizeTrimmedString(motto) : profile.motto,
          principal_name: cleanPrincipal || profile.principal_name
        }
      });
      return res.json(updated);
    } else {
      if (!cleanName || !cleanAddress || !cleanEmail || !cleanPhone) {
        return res.status(400).json({ error: 'school_name, address, phone_number, and email are required to create a school profile.' });
      }
      const created = await prisma.schoolProfile.create({
        data: {
          school_name: cleanName,
          address: cleanAddress,
          phone_number: cleanPhone,
          email: cleanEmail,
          logo_url,
          motto: normalizeTrimmedString(motto) || null,
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: cleanPrincipal || null
        }
      });
      return res.status(201).json(created);
    }
  } catch (error) {
    logError('Update school profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update School Settings (general endpoint for frontend)
 * PUT /api/principal/settings
 */
async function updateSchoolSettings(req, res) {
  try {
    const {
      school_name,
      address,
      phone,
      email,
      principal_name,
      academic_year,
      current_term,
      school_type,
      grades_offered,
      established_year,
      student_capacity,
      mission_statement,
      vision_statement
    } = req.body;

    const cleanName = school_name !== undefined ? normalizeTrimmedString(school_name) : undefined;
    const cleanAddress = address !== undefined ? normalizeTrimmedString(address) : undefined;
    const cleanPhone = phone !== undefined ? normalizeTrimmedString(phone) : undefined;
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    const cleanPrincipal = principal_name !== undefined ? normalizeTrimmedString(principal_name) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 150)) {
      return res.status(400).json({ error: 'School name must be between 2 and 150 characters.' });
    }
    if (cleanAddress !== undefined && (cleanAddress.length < 3 || cleanAddress.length > 255)) {
      return res.status(400).json({ error: 'Address must be between 3 and 255 characters.' });
    }
    if (cleanEmail !== undefined && cleanEmail !== '' && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid school email address.' });
    }
    if (cleanPhone !== undefined && cleanPhone !== '' && !isFlexiblePhoneValid(cleanPhone)) {
      return res.status(400).json({ error: 'Please provide a valid school phone number.' });
    }
    if (cleanPrincipal !== undefined && cleanPrincipal !== '' && cleanPrincipal.length < 2) {
      return res.status(400).json({ error: 'Principal name must be at least 2 characters.' });
    }

    let parsedCapacity;
    if (student_capacity !== undefined && student_capacity !== null && student_capacity !== '') {
      const cap = parsePositiveInt(student_capacity);
      if (!cap || cap > 100000) {
        return res.status(400).json({ error: 'Student capacity must be between 1 and 100,000.' });
      }
      parsedCapacity = cap;
    }

    let parsedEstablishedYear;
    if (established_year !== undefined && established_year !== null && established_year !== '') {
      const yr = parsePositiveInt(established_year);
      const maxYear = new Date().getFullYear();
      if (!yr || yr < 1900 || yr > maxYear) {
        return res.status(400).json({ error: `Established year must be between 1900 and ${maxYear}.` });
      }
      parsedEstablishedYear = yr;
    }

    const profile = await prisma.schoolProfile.findFirst();

    if (profile) {
      const updated = await prisma.schoolProfile.update({
        where: { profile_id: profile.profile_id },
        data: {
          school_name: cleanName || profile.school_name,
          address: cleanAddress || profile.address,
          phone_number: cleanPhone !== undefined ? (cleanPhone || profile.phone_number) : profile.phone_number,
          email: cleanEmail !== undefined ? (cleanEmail || profile.email) : profile.email,
          principal_name: cleanPrincipal !== undefined ? (cleanPrincipal || profile.principal_name) : profile.principal_name,
          motto: mission_statement !== undefined ? normalizeTrimmedString(mission_statement) : profile.motto,
          vision_statement: vision_statement !== undefined ? normalizeTrimmedString(vision_statement) : profile.vision_statement,
          school_type: school_type !== undefined ? normalizeTrimmedString(school_type) : profile.school_type,
          grades_offered: grades_offered !== undefined ? normalizeTrimmedString(grades_offered) : profile.grades_offered,
          student_capacity: parsedCapacity !== undefined ? parsedCapacity : profile.student_capacity,
          current_term: current_term !== undefined ? normalizeTrimmedString(current_term) : profile.current_term,
          established_date: parsedEstablishedYear ? new Date(parsedEstablishedYear, 0, 1) : profile.established_date
        }
      });
      return res.json(updated);
    } else {
      if (!cleanName || !cleanAddress || !cleanPhone || !cleanEmail) {
        return res.status(400).json({ error: 'school_name, address, phone, and email are required.' });
      }
      const created = await prisma.schoolProfile.create({
        data: {
          school_name: cleanName,
          address: cleanAddress,
          phone_number: cleanPhone,
          email: cleanEmail,
          principal_name: cleanPrincipal || null,
          motto: normalizeTrimmedString(mission_statement) || null,
          vision_statement: normalizeTrimmedString(vision_statement) || null,
          school_type: normalizeTrimmedString(school_type) || null,
          grades_offered: normalizeTrimmedString(grades_offered) || null,
          student_capacity: parsedCapacity ?? null,
          current_term: normalizeTrimmedString(current_term) || null,
          established_date: parsedEstablishedYear ? new Date(parsedEstablishedYear, 0, 1) : null,
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa'
        }
      });
      return res.status(201).json(created);
    }
  } catch (error) {
    logError('Update school settings error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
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

async function getAcademicCalendar(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    if (!currentYear) {
      const yr = new Date().getFullYear();
      const defaultTerms = buildTwoTermCalendar(null);
      return res.json({
        calendar_id: 0,
        academic_year: `${yr}-${yr + 1}`,
        term_start_date: defaultTerms[0].start_date,
        term_end_date: defaultTerms[1].end_date,
        exam_period_start: defaultTerms[1].exam_start_date,
        exam_period_end: defaultTerms[1].exam_end_date,
        break_periods: '',
        terms: defaultTerms,
        status: 'ACTIVE'
      });
    }

    const termsList = buildTwoTermCalendar(currentYear);
    const calendar = {
      calendar_id: currentYear.year_id,
      academic_year: currentYear.year_name,
      term_start_date: currentYear.start_date ? currentYear.start_date.toISOString() : null,
      term_end_date: currentYear.end_date ? currentYear.end_date.toISOString() : null,
      exam_period_start: termsList[1]?.exam_start_date || (currentYear.end_date ? currentYear.end_date.toISOString() : null),
      exam_period_end: termsList[1]?.exam_end_date || (currentYear.end_date ? currentYear.end_date.toISOString() : null),
      break_periods: typeof currentYear.breaks === 'string' ? currentYear.breaks : JSON.stringify(currentYear.breaks || []),
      terms: termsList,
      status: currentYear.is_current ? 'ACTIVE' : 'INACTIVE'
    };

    return res.json(calendar);
  } catch (error) {
    logError('Get academic calendar error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Update Academic Calendar (2-Term Calendar)
 * PUT /api/principal/academic-calendar
 */
async function updateAcademicCalendar(req, res) {
  try {
    const { academic_year, term_start_date, term_end_date, exam_period_start, exam_period_end, break_periods, terms } = req.body;
    const cleanYear = normalizeTrimmedString(academic_year);

    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required and must be 20 characters or fewer.' });
    }

    let normalizedTerms = [];
    let yearStartDate = null;
    let yearEndDate = null;

    if (Array.isArray(terms) && terms.length === 2) {
      for (let i = 0; i < 2; i++) {
        const term = terms[i] || {};
        const tStart = parseValidDate(term.start_date);
        const tEnd = parseValidDate(term.end_date);
        if (!tStart || !tEnd) {
          return res.status(400).json({ error: `Valid start and end dates are required for Term ${i + 1}.` });
        }
        if (tEnd <= tStart) {
          return res.status(400).json({ error: `Term ${i + 1} end date must be after its start date.` });
        }

        let exStartStr = null;
        let exEndStr = null;
        if (term.exam_start_date || term.exam_end_date) {
          const exStart = parseValidDate(term.exam_start_date);
          const exEnd = parseValidDate(term.exam_end_date);
          if (!exStart || !exEnd) {
            return res.status(400).json({ error: `Term ${i + 1} exam start and end must both be valid dates.` });
          }
          if (exEnd < exStart) {
            return res.status(400).json({ error: `Term ${i + 1} exam end date cannot be before exam start date.` });
          }
          exStartStr = exStart.toISOString().split('T')[0];
          exEndStr = exEnd.toISOString().split('T')[0];
        }

        normalizedTerms.push({
          term_number: i + 1,
          name: normalizeTrimmedString(term.name) || `Term ${i + 1} (Semester ${i + 1})`,
          start_date: tStart.toISOString().split('T')[0],
          end_date: tEnd.toISOString().split('T')[0],
          exam_start_date: exStartStr,
          exam_end_date: exEndStr,
          break_periods: normalizeTrimmedString(term.break_periods) || '',
        });
      }

      if (new Date(normalizedTerms[1].start_date) < new Date(normalizedTerms[0].end_date)) {
        return res.status(400).json({ error: 'Term 2 start date cannot be earlier than Term 1 end date.' });
      }
      yearStartDate = new Date(normalizedTerms[0].start_date);
      yearEndDate = new Date(normalizedTerms[1].end_date);
    } else {
      yearStartDate = parseValidDate(term_start_date);
      yearEndDate = parseValidDate(term_end_date);
      if (!yearStartDate || !yearEndDate) {
        return res.status(400).json({ error: 'Valid term_start_date and term_end_date (or 2 terms) are required.' });
      }
      if (yearEndDate <= yearStartDate) {
        return res.status(400).json({ error: 'Term end date must be after term start date.' });
      }
      if (exam_period_start || exam_period_end) {
        const examStart = parseValidDate(exam_period_start);
        const examEnd = parseValidDate(exam_period_end);
        if (!examStart || !examEnd || examEnd < examStart) {
          return res.status(400).json({ error: 'Exam period dates must be valid and properly ordered.' });
        }
      }
      const existingCurrent = await prisma.academicYear.findFirst({ where: { is_current: true } });
      normalizedTerms = buildTwoTermCalendar({
        start_date: yearStartDate,
        end_date: yearEndDate,
        terms: existingCurrent?.terms,
      });
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    let updatedYear;

    if (currentYear) {
      updatedYear = await prisma.academicYear.update({
        where: { year_id: currentYear.year_id },
        data: {
          year_name: cleanYear,
          start_date: yearStartDate,
          end_date: yearEndDate,
          terms: normalizedTerms,
          breaks: break_periods !== undefined ? break_periods : currentYear.breaks
        }
      });
    } else {
      updatedYear = await prisma.academicYear.create({
        data: {
          year_name: cleanYear,
          start_date: yearStartDate,
          end_date: yearEndDate,
          terms: normalizedTerms,
          breaks: break_periods || '',
          is_current: true
        }
      });
    }

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'UPDATE_ACADEMIC_CALENDAR', {
      academic_year: updatedYear.year_name,
      term1: `${normalizedTerms[0]?.start_date} to ${normalizedTerms[0]?.end_date}`,
      term2: `${normalizedTerms[1]?.start_date} to ${normalizedTerms[1]?.end_date}`,
    }, req);

    const calendar = {
      calendar_id: updatedYear.year_id,
      academic_year: updatedYear.year_name,
      term_start_date: updatedYear.start_date.toISOString(),
      term_end_date: updatedYear.end_date.toISOString(),
      exam_period_start: normalizedTerms[1]?.exam_start_date || updatedYear.end_date.toISOString(),
      exam_period_end: normalizedTerms[1]?.exam_end_date || updatedYear.end_date.toISOString(),
      break_periods: typeof updatedYear.breaks === 'string' ? updatedYear.breaks : JSON.stringify(updatedYear.breaks || []),
      terms: normalizedTerms,
      status: updatedYear.is_current ? 'ACTIVE' : 'INACTIVE'
    };

    return res.json(calendar);
  } catch (error) {
    logError('Update academic calendar error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Configure Academic Year
 * POST /api/principal/settings/academic-year
 */
async function createAcademicYear(req, res) {
  try {
    const { year_name, start_date, end_date, terms, breaks } = req.body;
    const cleanYear = normalizeTrimmedString(year_name);
    const startDate = parseValidDate(start_date);
    const endDate = parseValidDate(end_date);

    if (!cleanYear || !/^\d{4}(-\d{4})?$/.test(cleanYear)) {
      return res.status(400).json({ error: 'Academic year name is required (e.g. 2025-2026).' });
    }
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Valid start_date and end_date are required.' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ error: 'End date must be after start date.' });
    }

    const duplicateYear = await prisma.academicYear.findUnique({ where: { year_name: cleanYear } });
    if (duplicateYear) {
      return res.status(409).json({ error: `Academic year "${cleanYear}" already exists.` });
    }

    const academicYear = await prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        data: { is_current: false }
      });

      return tx.academicYear.create({
        data: {
          year_name: cleanYear,
          start_date: startDate,
          end_date: endDate,
          is_current: true,
          terms: terms ?? [],
          breaks: breaks ?? []
        }
      });
    });

    return res.status(201).json(academicYear);
  } catch (error) {
    logError('Create academic year error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Academic Years
 * GET /api/principal/settings/academic-year
 */
async function getAcademicYears(req, res) {
  try {
    const years = await prisma.academicYear.findMany({
      orderBy: { year_name: 'desc' }
    });
    return res.json(years);
  } catch (error) {
    logError('Get academic years error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Set Grading Scale
 * POST /api/principal/settings/grading-scale
 */
async function createGradingScale(req, res) {
  try {
    const { scale_name, grade_level, min_pass_score, grading_criteria } = req.body;
    const cleanName = normalizeTrimmedString(scale_name);
    const parsedGradeLevel = grade_level === 0 || grade_level === '0' ? 0 : parsePositiveInt(grade_level);
    const parsedMinPass = Number(min_pass_score);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Scale name must be between 2 and 100 characters.' });
    }
    if (parsedGradeLevel === null || parsedGradeLevel < 0 || parsedGradeLevel > 12) {
      return res.status(400).json({ error: 'Grade level must be 0 (all grades) or between 1 and 12.' });
    }
    if (!Number.isFinite(parsedMinPass) || parsedMinPass < 0 || parsedMinPass > 100) {
      return res.status(400).json({ error: 'Minimum pass score must be between 0 and 100.' });
    }
    if (!grading_criteria || (Array.isArray(grading_criteria) && grading_criteria.length === 0)) {
      return res.status(400).json({ error: 'Grading criteria is required.' });
    }

    const scale = await prisma.gradingScale.create({
      data: {
        scale_name: cleanName,
        grade_level: parsedGradeLevel,
        min_pass_score: parsedMinPass,
        grading_criteria
      }
    });

    return res.status(201).json(scale);
  } catch (error) {
    logError('Create grading scale error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Grading Scales
 * GET /api/principal/settings/grading-scale
 */
async function getGradingScales(req, res) {
  try {
    const scales = await prisma.gradingScale.findMany();
    return res.json(scales);
  } catch (error) {
    logError('Get grading scales error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Manage School Fees
 * POST /api/principal/settings/fees
 */
async function createSchoolFee(req, res) {
  try {
    const { fee_name, fee_type, grade_level, amount, description, academic_year } = req.body;
    const cleanName = normalizeTrimmedString(fee_name);
    const cleanType = normalizeTrimmedString(fee_type).toUpperCase();
    const cleanYear = normalizeTrimmedString(academic_year);
    const parsedGradeLevel = grade_level === 0 || grade_level === '0' ? 0 : parsePositiveInt(grade_level);
    const parsedAmount = Number(amount);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Fee name must be between 2 and 100 characters.' });
    }
    const validFeeTypes = ['TUITION', 'REGISTRATION', 'LAB', 'LIBRARY', 'EXTRACURRICULAR', 'SPORTS', 'EXAM', 'OTHER'];
    if (!cleanType || !validFeeTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Fee type must be one of: ${validFeeTypes.join(', ')}.` });
    }
    if (parsedGradeLevel === null || parsedGradeLevel < 0 || parsedGradeLevel > 12) {
      return res.status(400).json({ error: 'Grade level must be 0 (all grades) or between 1 and 12.' });
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 10000000) {
      return res.status(400).json({ error: 'Fee amount must be greater than 0.' });
    }
    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required (max 20 characters).' });
    }

    const fee = await prisma.schoolFee.create({
      data: {
        fee_name: cleanName,
        fee_type: cleanType,
        grade_level: parsedGradeLevel,
        amount: parsedAmount,
        description: normalizeTrimmedString(description) || null,
        academic_year: cleanYear
      }
    });

    return res.status(201).json(fee);
  } catch (error) {
    logError('Create school fee error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Fees
 * GET /api/principal/settings/fees
 */
async function getSchoolFees(req, res) {
  try {
    const { academic_year } = req.query;
    const fees = await prisma.schoolFee.findMany({
      where: academic_year ? { academic_year } : undefined
    });
    return res.json(fees);
  } catch (error) {
    logError('Get school fees error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create Academic Policy
 * POST /api/principal/settings/policies
 */
async function createAcademicPolicy(req, res) {
  try {
    const { policy_name, policy_type, content, effective_date } = req.body;
    const cleanName = normalizeTrimmedString(policy_name);
    const cleanType = normalizeTrimmedString(policy_type).toUpperCase();
    const cleanContent = normalizeTrimmedString(content);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Policy name must be between 3 and 200 characters.' });
    }
    if (!cleanType || cleanType.length > 50) {
      return res.status(400).json({ error: 'Policy type is required (max 50 characters).' });
    }
    if (!cleanContent || cleanContent.length < 10) {
      return res.status(400).json({ error: 'Policy content must be at least 10 characters.' });
    }

    const effectiveDate = parseValidDate(effective_date);
    if (!effectiveDate) {
      return res.status(400).json({ error: 'Valid effective_date is required.' });
    }

    const policy = await prisma.academicPolicy.create({
      data: {
        policy_name: cleanName,
        policy_type: cleanType,
        content: cleanContent,
        effective_date: effectiveDate,
        file_url: req.file ? `/uploads/policies/${req.file.filename}` : null,
        file_name: req.file ? req.file.originalname : null
      }
    });

    return res.status(201).json(policy);
  } catch (error) {
    logError('Create academic policy error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Get Academic Policies
 * GET /api/principal/settings/policies
 */
async function getAcademicPolicies(req, res) {
  try {
    const policies = await prisma.academicPolicy.findMany({
      where: { is_active: true },
      orderBy: { policy_type: 'asc' }
    });
    return res.json(policies);
  } catch (error) {
    logError('Get academic policies error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Update Academic Policy
 * PUT /api/principal/settings/policies/:id
 */
async function updateAcademicPolicy(req, res) {
  try {
    const policyId = parsePositiveInt(req.params.id);
    if (!policyId) {
      return res.status(400).json({ error: 'Invalid policy ID' });
    }
    const { policy_name, policy_type, content, effective_date } = req.body;
    const cleanName = normalizeTrimmedString(policy_name);
    const cleanType = normalizeTrimmedString(policy_type).toUpperCase();
    const cleanContent = normalizeTrimmedString(content);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Policy name must be between 3 and 200 characters.' });
    }
    if (!cleanType || cleanType.length > 50) {
      return res.status(400).json({ error: 'Policy type is required (max 50 characters).' });
    }
    if (!cleanContent || cleanContent.length < 10) {
      return res.status(400).json({ error: 'Policy content must be at least 10 characters.' });
    }

    const effectiveDate = parseValidDate(effective_date);
    if (!effectiveDate) {
      return res.status(400).json({ error: 'Valid effective_date is required.' });
    }

    const existing = await prisma.academicPolicy.findUnique({ where: { policy_id: policyId } });
    if (!existing) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    const policy = await prisma.academicPolicy.update({
      where: { policy_id: policyId },
      data: {
        policy_name: cleanName,
        policy_type: cleanType,
        content: cleanContent,
        effective_date: effectiveDate,
        ...(req.file
          ? { file_url: `/uploads/policies/${req.file.filename}`, file_name: req.file.originalname }
          : {})
      }
    });

    return res.json(policy);
  } catch (error) {
    logError('Update academic policy error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Academic Policy
 * DELETE /api/principal/settings/policies/:id
 */
async function deleteAcademicPolicy(req, res) {
  try {
    const policyId = parsePositiveInt(req.params.id);
    if (!policyId) {
      return res.status(400).json({ error: 'Invalid policy ID' });
    }

    const existing = await prisma.academicPolicy.findUnique({ where: { policy_id: policyId } });
    if (!existing) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    await prisma.academicPolicy.update({
      where: { policy_id: policyId },
      data: { is_active: false }
    });

    return res.json({ message: 'Policy deleted successfully' });
  } catch (error) {
    logError('Delete academic policy error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== FINANCIAL OVERSIGHT ====================

/**
 * Get Financial Summary
 * GET /api/principal/financial/summary
 */
async function getFinancialSummary(req, res) {
  try {
    const budget = await prisma.budget.findFirst({
      where: { status: 'ACTIVE' },
      include: {
        expenditures: true
      },
      orderBy: { created_at: 'desc' }
    });

    if (!budget) {
      return res.json({
        budget_id: null,
        budget_name: null,
        total_budget: 0,
        allocated_amount: 0,
        spent: 0,
        remaining: 0,
        utilization_rate: '0%',
        fiscal_year: null
      });
    }

    const totalBudget = Number(budget.total_amount);
    const allocatedAmount = Number(budget.allocated_amount || 0);
    const spent = Number(budget.spent_amount);
    const remaining = Number(budget.remaining_amount);
    const utilizationRate = totalBudget > 0 ? ((spent / totalBudget) * 100).toFixed(1) + '%' : '0%';

    return res.json({
      budget_id: budget.budget_id,
      budget_name: budget.budget_name,
      total_budget: totalBudget,
      allocated_amount: allocatedAmount,
      spent,
      remaining,
      utilization_rate: utilizationRate,
      fiscal_year: budget.academic_year
    });
  } catch (error) {
    logError('Get financial summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create or Update Yearly School Budget
 * POST /api/principal/financial/budget
 */
async function createOrUpdateBudget(req, res) {
  try {
    const { budget_name, academic_year, total_amount, allocations } = req.body;
    const cleanName = normalizeTrimmedString(budget_name) || `Annual School Budget ${normalizeTrimmedString(academic_year)}`;
    const cleanYear = normalizeTrimmedString(academic_year);
    const parsedTotal = Number(total_amount);

    if (!cleanYear || cleanYear.length < 4 || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Valid academic/fiscal year (e.g. 2025-2026) is required.' });
    }
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      return res.status(400).json({ error: 'Total yearly budget amount must be greater than 0.' });
    }

    const allowedCategories = ['SALARIES', 'MATERIALS', 'INFRASTRUCTURE', 'MAINTENANCE', 'EXTRACURRICULAR', 'EQUIPMENT', 'UTILITIES', 'OTHER'];
    const normalizedItems = [];
    let allocatedSum = 0;

    if (Array.isArray(allocations) && allocations.length > 0) {
      for (let i = 0; i < allocations.length; i++) {
        const item = allocations[i];
        const cat = normalizeTrimmedString(item?.category).toUpperCase();
        const amt = Number(item?.allocated_amount);
        if (!cat || !allowedCategories.includes(cat)) {
          return res.status(400).json({ error: `Invalid category "${cat}". Allowed: ${allowedCategories.join(', ')}.` });
        }
        if (!Number.isFinite(amt) || amt <= 0) {
          return res.status(400).json({ error: `Allocated amount for ${cat} must be greater than 0.` });
        }
        allocatedSum += amt;
        normalizedItems.push({
          allocation_id: i + 1,
          category: cat,
          allocated_amount: amt,
          status: ['PENDING', 'APPROVED', 'REJECTED'].includes(String(item?.status || '').toUpperCase())
            ? String(item.status).toUpperCase()
            : 'APPROVED',
          proposed_by: item?.proposed_by || 'Principal',
          note: normalizeTrimmedString(item?.note) || null,
          reviewed_at: new Date().toISOString()
        });
      }
      if (allocatedSum > parsedTotal) {
        return res.status(400).json({ error: 'Total allocated category amounts cannot exceed the yearly budget amount.' });
      }
    }

    const breakdownPayload = { allocations: normalizedItems };
    normalizedItems.forEach((item) => {
      breakdownPayload[item.category] = item.allocated_amount;
    });

    const principalId = await getPrincipalId(req).catch(() => null);

    const budget = await prisma.$transaction(async (tx) => {
      const existing = await tx.budget.findFirst({
        where: { academic_year: cleanYear }
      });

      await tx.budget.updateMany({
        where: { academic_year: { not: cleanYear }, status: 'ACTIVE' },
        data: { status: 'CLOSED' }
      });

      if (existing) {
        const spent = Number(existing.spent_amount || 0);
        if (parsedTotal < spent) {
          throw Object.assign(new Error(`Yearly budget cannot be less than already spent amount (${spent}).`), { statusCode: 400 });
        }
        return tx.budget.update({
          where: { budget_id: existing.budget_id },
          data: {
            budget_name: cleanName,
            total_amount: parsedTotal,
            allocated_amount: normalizedItems.length > 0 ? allocatedSum : Number(existing.allocated_amount || 0),
            remaining_amount: parsedTotal - spent,
            status: 'ACTIVE',
            breakdown: normalizedItems.length > 0 ? breakdownPayload : existing.breakdown
          }
        });
      }

      return tx.budget.create({
        data: {
          budget_name: cleanName,
          academic_year: cleanYear,
          total_amount: parsedTotal,
          allocated_amount: allocatedSum,
          spent_amount: 0,
          remaining_amount: parsedTotal,
          status: 'ACTIVE',
          breakdown: breakdownPayload
        }
      });
    });

    await recordAuditLog(principalId, 'SET_YEARLY_BUDGET', {
      budget_id: budget.budget_id,
      budget_name: budget.budget_name,
      academic_year: budget.academic_year,
      total_amount: Number(budget.total_amount),
      allocated_amount: Number(budget.allocated_amount),
      categories_count: normalizedItems.length
    }, req);

    return res.status(201).json({
      message: 'Yearly school budget saved successfully',
      budget
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    logError('Create or update budget error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Budget Allocations
 * GET /api/principal/financial/allocations
 */
async function getBudgetAllocations(req, res) {
  try {
    const budget = await prisma.budget.findFirst({
      where: { status: 'ACTIVE' },
      include: {
        expenditures: true
      },
      orderBy: { created_at: 'desc' }
    });

    if (!budget) {
      return res.json([]);
    }

    return res.json(buildNormalizedAllocations(budget));
  } catch (error) {
    logError('Get budget allocations error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve or Reject/Flag a Budget Allocation
 * PUT /api/principal/financial/allocations/:id/approve
 */
async function approveBudgetAllocation(req, res) {
  try {
    const allocationId = parsePositiveInt(req.params.id);
    if (!allocationId) {
      return res.status(400).json({ error: 'Invalid allocation ID' });
    }
    const approval = req.body?.approval !== false;
    const note = normalizeTrimmedString(req.body?.note || req.body?.reason) || null;
    if (!approval && (!note || note.length < 3)) {
      return res.status(400).json({ error: 'Please provide a brief reason (at least 3 characters) when flagging or rejecting an allocation.' });
    }

    const budget = await prisma.budget.findFirst({
      where: { status: 'ACTIVE' },
      include: { expenditures: true },
      orderBy: { created_at: 'desc' }
    });
    if (!budget) {
      return res.status(404).json({ error: 'No active yearly budget found' });
    }

    const currentAllocations = buildNormalizedAllocations(budget);
    const targetIdx = currentAllocations.findIndex((a) => a.allocation_id === allocationId);
    if (targetIdx === -1) {
      return res.status(404).json({ error: 'Budget allocation item not found' });
    }

    const principalId = await getPrincipalId(req).catch(() => null);
    const nextStatus = approval ? 'APPROVED' : 'REJECTED';
    const updatedAllocations = currentAllocations.map((item, idx) =>
      idx === targetIdx
        ? {
            ...item,
            status: nextStatus,
            note: note || item.note,
            reviewed_by: principalId,
            reviewed_at: new Date().toISOString()
          }
        : item
    );

    const newAllocatedTotal = updatedAllocations
      .filter((a) => a.status !== 'REJECTED')
      .reduce((sum, a) => sum + Number(a.allocated_amount || 0), 0);

    const breakdownPayload = { allocations: updatedAllocations };
    updatedAllocations.forEach((a) => {
      if (a.status !== 'REJECTED') {
        breakdownPayload[a.category] = a.allocated_amount;
      }
    });

    await prisma.budget.update({
      where: { budget_id: budget.budget_id },
      data: {
        allocated_amount: newAllocatedTotal,
        breakdown: breakdownPayload
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_BUDGET_ALLOCATION' : 'REJECT_BUDGET_ALLOCATION', {
      budget_id: budget.budget_id,
      allocation_id: allocationId,
      category: updatedAllocations[targetIdx].category,
      allocated_amount: updatedAllocations[targetIdx].allocated_amount,
      note
    }, req);

    return res.json({
      message: `Budget allocation ${approval ? 'approved' : 'flagged/rejected'} successfully`,
      allocation: updatedAllocations[targetIdx]
    });
  } catch (error) {
    logError('Approve budget allocation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Finance Officer Purchase Requests for Principal Oversight
 * GET /api/principal/financial/purchase-requests
 */
async function getFinancialPurchaseRequests(req, res) {
  try {
    const requests = await prisma.purchaseRequest.findMany({
      include: {
        requester: { select: { user_id: true, full_name: true, role: true } },
        supplier: { select: { supplier_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });
    return res.json(requests.map((r) => ({
      request_id: r.request_id,
      request_number: r.request_number,
      item_name: r.item_name,
      quantity: r.quantity,
      unit_cost: Number(r.unit_cost),
      total_cost: Number(r.total_cost),
      category: r.category,
      priority: r.priority,
      status: r.status,
      justification: r.justification,
      requested_by_name: r.requester?.full_name || `User #${r.requested_by}`,
      supplier_name: r.supplier?.supplier_name || null,
      created_at: r.created_at
    })));
  } catch (error) {
    logError('Get financial purchase requests error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve or Reject Purchase Request from Finance
 * PUT /api/principal/financial/purchase-requests/:id/approve
 */
async function approveFinancialPurchaseRequest(req, res) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      return res.status(400).json({ error: 'Invalid purchase request ID' });
    }
    const approval = req.body?.approval !== false;
    const existing = await prisma.purchaseRequest.findUnique({ where: { request_id: requestId } });
    if (!existing) {
      return res.status(404).json({ error: 'Purchase request not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Purchase request is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req).catch(() => null);
    const updated = await prisma.purchaseRequest.update({
      where: { request_id: requestId },
      data: {
        status: approval ? 'APPROVED' : 'REJECTED',
        approved_by: principalId,
        approved_at: approval ? new Date() : null
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_PURCHASE_REQUEST' : 'REJECT_PURCHASE_REQUEST', {
      request_id: requestId,
      request_number: existing.request_number,
      item_name: existing.item_name,
      total_cost: Number(existing.total_cost)
    }, req);

    return res.json({
      message: `Purchase request ${approval ? 'approved' : 'rejected'} successfully`,
      purchase_request: updated
    });
  } catch (error) {
    logError('Approve financial purchase request error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Structured Finance Report (Downloadable)
 * GET /api/principal/financial/report
 */
async function getFinancialReport(req, res) {
  try {
    const [budget, income, purchaseRequests, allExpenditures] = await Promise.all([
      prisma.budget.findFirst({
        where: { status: 'ACTIVE' },
        include: { expenditures: { orderBy: { expenditure_date: 'desc' } } },
        orderBy: { created_at: 'desc' }
      }),
      prisma.incomeTransaction.findMany({ orderBy: { income_date: 'desc' } }),
      prisma.purchaseRequest.findMany({ orderBy: { created_at: 'desc' } }),
      prisma.expenditure.findMany({ orderBy: { expenditure_date: 'desc' } })
    ]);

    const allocations = buildNormalizedAllocations(budget);
    const expenditures = allExpenditures.map((e) => ({
      expenditure_id: e.expenditure_id,
      category: e.category,
      description: e.description,
      amount: Number(e.amount),
      date: e.expenditure_date || e.created_at,
      status: e.status
    }));
    const totalIncome = income.reduce((sum, i) => sum + Number(i.amount || 0), 0);

    const payload = {
      generated_at: new Date().toISOString(),
      fiscal_year: budget?.academic_year || new Date().getFullYear().toString(),
      budget_name: budget?.budget_name || 'School Annual Budget',
      summary: {
        total_budget: Number(budget?.total_amount || 0),
        allocated_amount: Number(budget?.allocated_amount || 0),
        spent_amount: Number(budget?.spent_amount || 0),
        remaining_amount: Number(budget?.remaining_amount || 0),
        total_income: totalIncome,
        pending_expenditures: expenditures.filter((e) => e.status === 'PENDING').length,
        pending_allocations: allocations.filter((a) => a.status === 'PENDING').length,
        pending_purchase_requests: purchaseRequests.filter((p) => p.status === 'PENDING').length,
      },
      allocations,
      expenditures,
      income: income.map((i) => ({
        income_id: i.income_id,
        source: i.income_source,
        description: i.description,
        amount: Number(i.amount),
        date: i.income_date,
        reference: i.reference
      })),
      purchase_requests: purchaseRequests.map((p) => ({
        request_id: p.request_id,
        request_number: p.request_number,
        item_name: p.item_name,
        category: p.category,
        total_cost: Number(p.total_cost),
        status: p.status,
        created_at: p.created_at
      }))
    };

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'GENERATE_FINANCE_REPORT', {
      fiscal_year: payload.fiscal_year,
      total_budget: payload.summary.total_budget,
      spent_amount: payload.summary.spent_amount
    }, req);

    return res.json(payload);
  } catch (error) {
    logError('Get financial report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Expenses
 * GET /api/principal/financial/expenses
 */
async function getExpenses(req, res) {
  try {
    const expenditures = await prisma.expenditure.findMany({
      include: {
        budget: {
          select: {
            budget_id: true,
            budget_name: true,
            academic_year: true,
            status: true
          }
        }
      },
      orderBy: { expenditure_date: 'desc' }
    });

    const expenses = expenditures.map(exp => ({
      expense_id: exp.expenditure_id,
      budget_id: exp.budget_id,
      budget_name: exp.budget?.budget_name || null,
      academic_year: exp.budget?.academic_year || null,
      description: exp.description,
      amount: Number(exp.amount),
      category: exp.category,
      date: exp.expenditure_date ? exp.expenditure_date.toISOString() : exp.created_at.toISOString(),
      status: exp.status,
      approved_by: exp.approved_by ? 'Principal' : null
    }));

    return res.json(expenses);
  } catch (error) {
    logError('Get expenses error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Income Transactions
 * GET /api/principal/financial/income
 */
async function getIncomeTransactions(req, res) {
  try {
    const incomeTransactions = await prisma.incomeTransaction.findMany({
      orderBy: { income_date: 'desc' }
    });

    return res.json(incomeTransactions.map((income) => ({
      income_id: income.income_id,
      budget_id: income.budget_id,
      income_source: income.income_source,
      amount: Number(income.amount),
      description: income.description,
      date: income.income_date ? income.income_date.toISOString() : income.created_at.toISOString(),
      reference: income.reference,
      received_by: income.received_by,
      created_at: income.created_at
    })));
  } catch (error) {
    logError('Get income transactions error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Budget Summary
 * GET /api/principal/financial/budget
 */
async function getBudgetSummary(req, res) {
  try {
    const { academic_year } = req.query;
    
    const budget = await prisma.budget.findFirst({
      where: academic_year ? { academic_year } : { status: 'ACTIVE' },
      include: {
        expenditures: true
      }
    });

    if (!budget) {
      return res.json([]);
    }

    // Calculate breakdown by category
    const breakdown = {};
    budget.expenditures.forEach(exp => {
      if (!breakdown[exp.category]) {
        breakdown[exp.category] = 0;
      }
      breakdown[exp.category] += Number(exp.amount);
    });

    return res.json({
      ...budget,
      expenditure_breakdown: breakdown
    });
  } catch (error) {
    logError('Get budget summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve Expenditure
 * PUT /api/principal/financial/expenditures/:id/approve
 */
async function approveExpenditure(req, res) {
  try {
    const expenditureId = parsePositiveInt(req.params.id);
    if (!expenditureId) {
      return res.status(400).json({ error: 'Invalid expenditure ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.expenditure.findUnique({
      where: { expenditure_id: expenditureId }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Expenditure not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Expenditure is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);

    if (approval) {
      const budget = await prisma.budget.findUnique({
        where: { budget_id: existing.budget_id }
      });
      if (budget && Number(budget.remaining_amount) < Number(existing.amount)) {
        return res.status(400).json({ error: 'Insufficient remaining budget for this expenditure.' });
      }

      const expenditure = await prisma.$transaction(async (tx) => {
        const updatedExp = await tx.expenditure.update({
          where: { expenditure_id: expenditureId },
          data: {
            status: 'APPROVED',
            approved_by: principalId
          }
        });

        if (budget) {
          await tx.budget.update({
            where: { budget_id: budget.budget_id },
            data: {
              spent_amount: { increment: existing.amount },
              remaining_amount: { decrement: existing.amount }
            }
          });
        }

        return updatedExp;
      });

      await recordAuditLog(principalId, 'APPROVE_EXPENDITURE', {
        expenditure_id: expenditureId,
        category: existing.category,
        amount: Number(existing.amount),
        description: existing.description
      }, req);

      return res.json({
        message: 'Expenditure approved successfully',
        expenditure
      });
    } else {
      const expenditure = await prisma.expenditure.update({
        where: { expenditure_id: expenditureId },
        data: {
          status: 'REJECTED',
          approved_by: principalId
        }
      });

      await recordAuditLog(principalId, 'REJECT_EXPENDITURE', {
        expenditure_id: expenditureId,
        category: existing.category,
        amount: Number(existing.amount),
        description: existing.description
      }, req);

      return res.json({
        message: 'Expenditure rejected successfully',
        expenditure
      });
    }
  } catch (error) {
    logError('Approve expenditure error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Asset Inventory
 * GET /api/principal/financial/assets
 */
async function getAssetInventory(req, res) {
  try {
    const { category, status } = req.query;

    const assets = await prisma.assetInventory.findMany({
      where: {
        category: category || undefined,
        status: status || undefined
      },
      orderBy: { asset_name: 'asc' }
    });

    return res.json(assets);
  } catch (error) {
    logError('Get asset inventory error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Facility Bookings
 * GET /api/principal/financial/facilities
 */
async function getFacilityBookings(req, res) {
  try {
    const bookings = await prisma.facilityBooking.findMany({
      include: {
        facility: true
      },
      orderBy: { booking_date: 'desc' }
    });

    const userIds = [...new Set(bookings.map(b => b.booked_by).filter(Boolean))];
    const users = userIds.length > 0
      ? await prisma.user.findMany({
          where: { user_id: { in: userIds } },
          select: { user_id: true, full_name: true, role: true }
        })
      : [];
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const formatted = bookings.map(b => ({
      booking_id: b.booking_id,
      facility_id: b.facility_id,
      facility_name: b.facility?.facility_name || `Facility #${b.facility_id}`,
      facility_type: b.facility?.facility_type || '',
      booking_date: b.booking_date,
      start_time: b.start_time,
      end_time: b.end_time,
      purpose: b.purpose,
      booked_by_name: userMap.get(b.booked_by)?.full_name || `User #${b.booked_by}`,
      status: b.status
    }));

    return res.json(formatted);
  } catch (error) {
    logError('Get facility bookings error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve or Reject Facility Booking
 * PUT /api/principal/financial/facilities/:id/approve
 */
async function approveFacilityBooking(req, res) {
  try {
    const bookingId = parsePositiveInt(req.params.id);
    if (!bookingId) {
      return res.status(400).json({ error: 'Invalid booking ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.facilityBooking.findUnique({
      where: { booking_id: bookingId }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Facility booking not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Facility booking is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const booking = await prisma.facilityBooking.update({
      where: { booking_id: bookingId },
      data: {
        status: approval ? 'APPROVED' : 'REJECTED',
        approved_by: principalId
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_FACILITY_BOOKING' : 'REJECT_FACILITY_BOOKING', {
      booking_id: bookingId,
      facility_id: existing.facility_id,
      purpose: existing.purpose
    }, req);

    return res.json({
      message: `Facility booking ${approval ? 'approved' : 'rejected'} successfully`,
      booking
    });
  } catch (error) {
    logError('Approve facility booking error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== GOVERNANCE & COMPLIANCE ====================

/**
 * Get Governance Overview
 * GET /api/principal/governance
 */
async function getGovernanceOverview(req, res) {
  try {
    const { academic_year } = req.query;

    // Get School Improvement Plans
    const sips = await prisma.schoolImprovementPlan.findMany({
      where: academic_year ? { academic_year } : undefined,
      include: {
        progress_items: true,
        feedback: true
      },
      orderBy: { created_at: 'desc' }
    });

    // Get PTSA Executive members (no user relation defined - fetch users separately)
    const ptsaExecutives = await prisma.pTSAExecutive.findMany({
      where: { is_active: true },
      orderBy: { term_start: 'desc' }
    });

    // Get PTSA Feedback
    const ptsaFeedback = await prisma.pTSAFeedback.findMany({
      include: {
        submitted_by_user: true,
        responded_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Get Budget Advisories
    const budgetAdvisories = await prisma.budgetAdvisory.findMany({
      include: {
        submitted_by_user: true,
        reviewed_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Get Grievances
    const grievances = await prisma.grievance.findMany({
      include: {
        submitted_by_user: true,
        assigned_to_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Attach user details to PTSA executives (relation not defined in schema)
    const execUserIds = [...new Set(ptsaExecutives.map(e => e.user_id).filter(Boolean))];
    const execUsers = await prisma.user.findMany({
      where: { user_id: { in: execUserIds } }
    });
    const execUserMap = new Map(execUsers.map(u => [u.user_id, u]));
    const executivesWithUsers = ptsaExecutives.map(e => ({
      ...e,
      user: execUserMap.get(e.user_id) || null
    }));

    // Normalize grievance relations to the `user`/`assigned_to` shape
    const normalizedGrievances = grievances.map(g => ({
      ...g,
      user: g.submitted_by_user || null
    }));

    // Calculate summary statistics
    const summary = {
      total_sips: sips.length,
      approved_sips: sips.filter(sip => sip.status === 'APPROVED').length,
      pending_sips: sips.filter(sip => sip.status === 'SUBMITTED').length,
      active_ptsa_executives: ptsaExecutives.length,
      pending_ptsa_feedback: ptsaFeedback.filter(f => f.status === 'PENDING').length,
      pending_budget_advisories: budgetAdvisories.filter(b => b.status === 'PENDING').length,
      pending_grievances: grievances.filter(g => g.status === 'PENDING').length
    };

    return res.json({
      summary,
      school_improvement_plans: sips,
      ptsa_executives: executivesWithUsers,
      ptsa_feedback: ptsaFeedback,
      budget_advisories: budgetAdvisories,
      grievances: normalizedGrievances
    });
  } catch (error) {
    logError('Get governance overview error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Improvement Plans
 * GET /api/principal/governance/sip
 */
async function getSIPs(req, res) {
  try {
    const { academic_year } = req.query;

    const sips = await prisma.schoolImprovementPlan.findMany({
      where: academic_year ? { academic_year } : undefined,
      include: {
        progress_items: true,
        feedback: true
      },
      orderBy: { created_at: 'desc' }
    });

    // Format SIPs for frontend
    const formattedSIPs = sips.map(sip => ({
      sip_id: sip.sip_id,
      title: sip.title,
      description: sip.description,
      academic_year: sip.academic_year,
      term: sip.term,
      status: sip.status,
      submission_date: sip.created_at,
      approval_date: sip.approved_at,
      approved_by: sip.approved_by
    }));

    return res.json(formattedSIPs);
  } catch (error) {
    logError('Get SIPs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve SIP
 * PUT /api/principal/governance/sip/:id/approve
 */
async function approveSIP(req, res) {
  try {
    const sipId = parsePositiveInt(req.params.id);
    if (!sipId) {
      return res.status(400).json({ error: 'Invalid SIP ID' });
    }

    const existing = await prisma.schoolImprovementPlan.findUnique({ where: { sip_id: sipId } });
    if (!existing) {
      return res.status(404).json({ error: 'School Improvement Plan not found' });
    }
    if (existing.status === 'APPROVED') {
      return res.status(400).json({ error: 'School Improvement Plan is already approved.' });
    }

    const principalId = await getPrincipalId(req);
    const sip = await prisma.schoolImprovementPlan.update({
      where: { sip_id: sipId },
      data: {
        status: 'APPROVED',
        approved_by: principalId,
        approved_at: new Date()
      }
    });

    await recordAuditLog(principalId, 'APPROVE_SIP', {
      sip_id: sipId,
      title: existing.title,
      academic_year: existing.academic_year
    }, req);

    return res.json({
      message: 'School Improvement Plan approved successfully',
      sip
    });
  } catch (error) {
    logError('Approve SIP error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get PTSA Executives
 * GET /api/principal/governance/ptsa/executive
 */
async function getPTSAExecutives(req, res) {
  try {
    const executives = await prisma.pTSAExecutive.findMany({
      where: { is_active: true },
      orderBy: { term_start: 'desc' }
    });
    const userIds = [...new Set(executives.map(exec => exec.user_id))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } },
      select: { user_id: true, full_name: true, email: true }
    });
    const usersById = new Map(users.map(user => [user.user_id, user]));

    const formattedExecutives = executives.map(exec => ({
      member_id: exec.executive_id,
      user_id: exec.user_id,
      name: usersById.get(exec.user_id)?.full_name || 'Unknown',
      role: exec.position,
      term_start: exec.term_start,
      term_end: exec.term_end,
      status: exec.is_active ? 'ACTIVE' : 'INACTIVE',
      contact_info: usersById.get(exec.user_id)?.email || ''
    }));

    return res.json(formattedExecutives);
  } catch (error) {
    logError('Get PTSA executives error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get PTSA Executive Candidates (PTSA Representatives & Parents)
 * GET /api/principal/governance/ptsa/candidates
 */
async function getPTSACandidates(req, res) {
  try {
    const users = await prisma.user.findMany({
      where: {
        is_active: true,
        role: { in: ['PTSA_REPRESENTATIVE', 'PARENT', 'TEACHER'] }
      },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        role: true
      },
      orderBy: { full_name: 'asc' }
    });
    return res.json(users);
  } catch (error) {
    logError('Get PTSA candidates error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Recognize PTSA Executive
 * POST /api/principal/governance/ptsa/executive
 */
async function recognizePTSAExecutive(req, res) {
  try {
    const { user_id, position, term_start, term_end } = req.body;
    const parsedUserId = parsePositiveInt(user_id);
    const cleanPosition = normalizeTrimmedString(position).toUpperCase();
    const startDate = parseValidDate(term_start);
    const endDate = parseValidDate(term_end);

    if (!parsedUserId) {
      return res.status(400).json({ error: 'Please select a valid user.' });
    }
    const validPositions = ['PRESIDENT', 'VICE_PRESIDENT', 'SECRETARY', 'TREASURER', 'MEMBER'];
    if (!cleanPosition || !validPositions.includes(cleanPosition)) {
      return res.status(400).json({ error: `Position must be one of: ${validPositions.join(', ')}.` });
    }
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Valid term_start and term_end dates are required.' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ error: 'Term end date must be after term start date.' });
    }

    const candidate = await prisma.user.findUnique({ where: { user_id: parsedUserId } });
    if (!candidate || !candidate.is_active) {
      return res.status(404).json({ error: 'Selected user not found or inactive.' });
    }

    const executive = await prisma.pTSAExecutive.create({
      data: {
        user_id: parsedUserId,
        position: cleanPosition,
        term_start: startDate,
        term_end: endDate,
        recognized_by: await getPrincipalId(req),
        recognized_at: new Date()
      }
    });

    return res.status(201).json(executive);
  } catch (error) {
    logError('Recognize PTSA executive error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get PTSA Feedback
 * GET /api/principal/governance/ptsa/feedback
 */
async function getPTSAFeedback(req, res) {
  try {
    const feedback = await prisma.pTSAFeedback.findMany({
      include: {
        submitted_by_user: true,
        responded_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Format feedback for frontend
    const formattedFeedback = feedback.map(fb => ({
      feedback_id: fb.feedback_id,
      title: fb.title || 'PTSA Feedback',
      description: fb.description,
      submitted_by: fb.submitted_by_user?.full_name || 'Unknown',
      submission_date: fb.submitted_at,
      status: fb.status,
      response: fb.response,
      response_date: fb.responded_at
    }));

    return res.json(formattedFeedback);
  } catch (error) {
    logError('Get PTSA feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Respond to PTSA Feedback
 * PUT /api/principal/governance/ptsa/feedback/:id/respond
 */
async function respondPTSAFeedback(req, res) {
  try {
    const feedbackId = parsePositiveInt(req.params.id);
    if (!feedbackId) {
      return res.status(400).json({ error: 'Invalid feedback ID' });
    }
    const cleanResponse = normalizeTrimmedString(req.body?.response);
    if (!cleanResponse || cleanResponse.length < 3) {
      return res.status(400).json({ error: 'Response must be at least 3 characters.' });
    }

    const existing = await prisma.pTSAFeedback.findUnique({ where: { feedback_id: feedbackId } });
    if (!existing) {
      return res.status(404).json({ error: 'PTSA feedback not found' });
    }

    const feedback = await prisma.pTSAFeedback.update({
      where: { feedback_id: feedbackId },
      data: {
        response: cleanResponse,
        responded_by: await getPrincipalId(req),
        responded_at: new Date(),
        status: 'RESPONDED'
      }
    });

    return res.json({
      message: 'PTSA feedback responded successfully',
      feedback
    });
  } catch (error) {
    logError('Respond PTSA feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== GRIEVANCES & DISCIPLINE ====================

/**
 * Get All Grievances
 * GET /api/principal/grievances
 */
async function getGrievances(req, res) {
  try {
    const { status, priority } = req.query;

    const grievances = await prisma.grievance.findMany({
      where: {
        status: status || undefined,
        priority: priority || undefined
      },
      include: {
        submitted_by_user: true
      },
      orderBy: { submitted_at: 'desc' }
    });

    // Map to frontend expected format
    const mapped = grievances.map(g => ({
      grievance_id: g.grievance_id,
      complainant_name: g.submitted_by_user?.full_name || 'Unknown',
      complainant_type: g.submitted_by_user?.role || 'UNKNOWN',
      subject: g.subject,
      description: g.description,
      category: g.category || 'GENERAL',
      priority: g.priority || 'MEDIUM',
      status: g.status || 'PENDING',
      submitted_date: g.submitted_at,
      resolution: g.resolution,
      resolved_date: g.resolved_at
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get grievances error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Resolve Grievance
 * PUT /api/principal/grievances/:id/resolve
 */
async function resolveGrievance(req, res) {
  try {
    const grievanceId = parsePositiveInt(req.params.id);
    if (!grievanceId) {
      return res.status(400).json({ error: 'Invalid grievance ID' });
    }
    const cleanResolution = normalizeTrimmedString(req.body?.resolution);
    if (!cleanResolution || cleanResolution.length < 5) {
      return res.status(400).json({ error: 'Resolution details must be at least 5 characters.' });
    }

    const existing = await prisma.grievance.findUnique({ where: { grievance_id: grievanceId } });
    if (!existing) {
      return res.status(404).json({ error: 'Grievance not found' });
    }
    if (existing.status === 'RESOLVED') {
      return res.status(400).json({ error: 'Grievance is already resolved.' });
    }

    const grievance = await prisma.grievance.update({
      where: { grievance_id: grievanceId },
      data: {
        resolution: cleanResolution,
        status: 'RESOLVED',
        resolved_at: new Date()
      }
    });

    await recordAuditLog(await getPrincipalId(req).catch(() => null), 'RESOLVE_GRIEVANCE', {
      grievance_id: grievanceId,
      subject: existing.subject,
      resolution: cleanResolution
    }, req);

    return res.json(grievance);
  } catch (error) {
    logError('Resolve grievance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Discipline Records
 * GET /api/principal/discipline
 */
async function getDisciplineRecords(req, res) {
  try {
    const disciplinaryActions = await prisma.disciplinaryAction.findMany({
      orderBy: { created_at: 'desc' }
    });
    const studentIds = [...new Set(disciplinaryActions.map(action => action.student_id))];
    const recommenderIds = [...new Set(disciplinaryActions.map(action => action.recommended_by))];
    const [students, recommenders] = await Promise.all([
      prisma.student.findMany({
        where: { student_id: { in: studentIds } },
        include: { user: true }
      }),
      prisma.user.findMany({
        where: { user_id: { in: recommenderIds } },
        select: { user_id: true, full_name: true }
      })
    ]);
    const studentsById = new Map(students.map(student => [student.student_id, student]));
    const recommendersById = new Map(recommenders.map(user => [user.user_id, user]));

    // Map to frontend expected format
    const mapped = disciplinaryActions.map(d => ({
      record_id: d.action_id,
      student_name: studentsById.get(d.student_id)?.user?.full_name || 'Unknown',
      student_id: studentsById.get(d.student_id)?.student_id || 'Unknown',
      infraction: d.action_type || 'Unknown',
      description: d.reason || 'No description provided',
      severity: d.action_type === 'EXPULSION' ? 'HIGH' : d.action_type === 'SUSPENSION' ? 'HIGH' : d.action_type === 'PROBATION' ? 'MEDIUM' : 'LOW',
      action_taken: d.action_type || 'Unknown',
      action_date: d.start_date || d.created_at,
      reported_by: recommendersById.get(d.recommended_by)?.full_name || 'Unknown',
      status: d.status || 'ACTIVE'
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get discipline records error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Escalate Grievance to Woreda
 * PUT /api/principal/grievances/:id/escalate
 */
async function escalateGrievance(req, res) {
  try {
    const grievanceId = parsePositiveInt(req.params.id);
    if (!grievanceId) {
      return res.status(400).json({ error: 'Invalid grievance ID' });
    }

    const existing = await prisma.grievance.findUnique({ where: { grievance_id: grievanceId } });
    if (!existing) {
      return res.status(404).json({ error: 'Grievance not found' });
    }
    if (existing.status === 'ESCALATED' || existing.status === 'RESOLVED') {
      return res.status(400).json({ error: `Cannot escalate grievance with status ${existing.status}.` });
    }

    const grievance = await prisma.grievance.update({
      where: { grievance_id: grievanceId },
      data: {
        status: 'ESCALATED',
        escalated_to_woreda: true,
        escalation_date: new Date()
      }
    });

    return res.json({
      message: 'Grievance escalated to Woreda successfully',
      grievance
    });
  } catch (error) {
    logError('Escalate grievance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve Disciplinary Action
 * PUT /api/principal/discipline/:id/approve
 */
async function approveDisciplinaryAction(req, res) {
  try {
    const actionId = parsePositiveInt(req.params.id);
    if (!actionId) {
      return res.status(400).json({ error: 'Invalid disciplinary action ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.disciplinaryAction.findUnique({ where: { action_id: actionId } });
    if (!existing) {
      return res.status(404).json({ error: 'Disciplinary action not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Disciplinary action is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: actionId },
      data: {
        status: approval ? 'APPROVED' : 'CANCELLED',
        approved_by: principalId
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_DISCIPLINE_ACTION' : 'CANCEL_DISCIPLINE_ACTION', {
      action_id: actionId,
      student_id: existing.student_id,
      action_type: existing.action_type
    }, req);

    return res.json({
      message: `Disciplinary action ${approval ? 'approved' : 'cancelled'} successfully`,
      action
    });
  } catch (error) {
    logError('Approve disciplinary action error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== STAFF WELFARE ====================

/**
 * Get Staff Leave Requests
 * GET /api/principal/staff/leave
 */
async function getStaffLeaveRequests(req, res) {
  try {
    const { status } = req.query;

    const leaveRequests = await prisma.staffLeaveRequest.findMany({
      where: {
        status: status || undefined
      },
      orderBy: { created_at: 'desc' }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(leaveRequests.map(l => l.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = leaveRequests.map(l => ({
      ...l,
      user: userMap.get(l.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff leave requests error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve Senior Staff Leave
 * PUT /api/principal/staff/leave/:id/approve
 */
async function approveStaffLeave(req, res) {
  try {
    const leaveId = parsePositiveInt(req.params.id);
    if (!leaveId) {
      return res.status(400).json({ error: 'Invalid leave request ID' });
    }
    if (typeof req.body?.approval !== 'boolean') {
      return res.status(400).json({ error: 'approval must be a boolean (true to approve, false to reject).' });
    }
    const { approval, rejection_reason } = req.body;
    const cleanReason = normalizeTrimmedString(rejection_reason);
    if (!approval && (!cleanReason || cleanReason.length < 3)) {
      return res.status(400).json({ error: 'Rejection reason (at least 3 characters) is required when rejecting leave.' });
    }

    const existing = await prisma.staffLeaveRequest.findUnique({ where: { leave_id: leaveId } });
    if (!existing) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Leave request is already ${existing.status}.` });
    }

    const leaveRequest = await prisma.staffLeaveRequest.update({
      where: { leave_id: leaveId },
      data: {
        status: approval ? 'APPROVED' : 'REJECTED',
        approved_by: await getPrincipalId(req),
        approved_at: new Date(),
        rejection_reason: approval ? null : cleanReason
      }
    });

    return res.json({
      message: `Leave request ${approval ? 'approved' : 'rejected'} successfully`,
      leaveRequest
    });
  } catch (error) {
    logError('Approve staff leave error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Staff Transfers
 * GET /api/principal/staff/transfers
 */
async function getStaffTransfers(req, res) {
  try {
    const { status } = req.query;

    const transfers = await prisma.staffTransfer.findMany({
      where: {
        status: status || undefined
      },
      orderBy: { created_at: 'desc' }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(transfers.map(t => t.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = transfers.map(t => ({
      ...t,
      user: userMap.get(t.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff transfers error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve Staff Transfer
 * PUT /api/principal/staff/transfers/:id/approve
 */
async function approveStaffTransfer(req, res) {
  try {
    const transferId = parsePositiveInt(req.params.id);
    if (!transferId) {
      return res.status(400).json({ error: 'Invalid transfer ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.staffTransfer.findUnique({ where: { transfer_id: transferId } });
    if (!existing) {
      return res.status(404).json({ error: 'Staff transfer request not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Staff transfer is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const transfer = await prisma.staffTransfer.update({
      where: { transfer_id: transferId },
      data: {
        status: approval ? 'COMPLETED' : 'REJECTED',
        approved_by: principalId,
        approved_at: new Date()
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_STAFF_TRANSFER' : 'REJECT_STAFF_TRANSFER', {
      transfer_id: transferId,
      user_id: existing.user_id,
      destination_school: existing.destination_school || null
    }, req);

    return res.json({
      message: `Staff transfer ${approval ? 'approved' : 'rejected'} successfully`,
      transfer
    });
  } catch (error) {
    logError('Approve staff transfer error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== COMMUNICATION ====================

/**
 * Create School Announcement
 * POST /api/principal/communications/announcements
 */
async function createAnnouncement(req, res) {
  try {
    const { title, content, announcement_type, target_audience, is_urgent, attachment_url, expire_date } = req.body;
    const cleanTitle = normalizeTrimmedString(title);
    const cleanContent = normalizeTrimmedString(content);
    const cleanAudience = normalizeTrimmedString(target_audience || 'ALL').toUpperCase();

    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Title must be between 3 and 200 characters.' });
    }
    if (!cleanContent || cleanContent.length < 5) {
      return res.status(400).json({ error: 'Announcement content must be at least 5 characters.' });
    }
    const validAudiences = ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF'];
    if (!validAudiences.includes(cleanAudience)) {
      return res.status(400).json({ error: `Target audience must be one of: ${validAudiences.join(', ')}.` });
    }

    let parsedExpireDate = null;
    if (expire_date) {
      parsedExpireDate = parseValidDate(expire_date);
      if (!parsedExpireDate) {
        return res.status(400).json({ error: 'Invalid expire_date format.' });
      }
    }

    const principalId = await getPrincipalId(req);
    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: cleanTitle,
        content: cleanContent,
        announcement_type: normalizeTrimmedString(announcement_type || 'GENERAL').toUpperCase(),
        target_audience: cleanAudience,
        created_by: principalId,
        is_urgent: Boolean(is_urgent),
        attachment_url: normalizeTrimmedString(attachment_url) || null,
        status: 'PUBLISHED',
        publish_date: new Date(),
        expire_date: parsedExpireDate
      }
    });

    // Fan out to every user in the target audience, then log to communication log
    const delivery = await notifyAudience(cleanAudience, {
      kind: 'ANNOUNCEMENT',
      title: cleanTitle,
      content: cleanContent,
      refId: announcement.announcement_id,
    });

    await prisma.communicationLog.create({
      data: {
        communication_type: 'ANNOUNCEMENT',
        title: cleanTitle,
        recipient_count: delivery.delivered,
        sent_by: principalId,
        status: 'SENT',
        details: { target_audience: cleanAudience }
      }
    });

    return res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Announcements
 * GET /api/principal/communications/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const announcements = await prisma.schoolAnnouncement.findMany({
      orderBy: { created_at: 'desc' }
    });
    const creatorIds = [...new Set(announcements.map(announcement => announcement.created_by))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorsById = new Map(creators.map(user => [user.user_id, user]));

    // Format announcements for frontend
    const formattedAnnouncements = announcements.map(ann => ({
      announcement_id: ann.announcement_id,
      title: ann.title,
      content: ann.content,
      created_by: creatorsById.get(ann.created_by)?.full_name || 'Unknown',
      created_at: ann.created_at,
      target_audience: ann.target_audience,
      status: ann.status,
      announcement_type: ann.announcement_type,
      is_urgent: ann.is_urgent,
      attachment_url: ann.attachment_url,
      expire_date: ann.expire_date
    }));

    return res.json(formattedAnnouncements);
  } catch (error) {
    logError('Get announcements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Delete Announcement
 * DELETE /api/principal/communications/announcements/:id
 */
async function deleteAnnouncement(req, res) {
  try {
    const announcementId = parsePositiveInt(req.params.id);
    if (!announcementId) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }

    const existing = await prisma.schoolAnnouncement.findUnique({ where: { announcement_id: announcementId } });
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    await prisma.schoolAnnouncement.delete({
      where: { announcement_id: announcementId }
    });

    return res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    logError('Delete announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Send Urgent Alert
 * POST /api/principal/communications/alerts
 */
async function sendUrgentAlert(req, res) {
  try {
    const { alert_type, title, message, severity, target_audience, delivery_method } = req.body;
    const cleanType = normalizeTrimmedString(alert_type).toUpperCase();
    const cleanTitle = normalizeTrimmedString(title);
    const cleanMessage = normalizeTrimmedString(message);
    const cleanSeverity = normalizeTrimmedString(severity || 'HIGH').toUpperCase();
    const cleanAudience = normalizeTrimmedString(target_audience || 'ALL').toUpperCase();
    const cleanMethod = normalizeTrimmedString(delivery_method || 'SMS_EMAIL').toUpperCase();

    const validTypes = ['SCHOOL_CLOSURE', 'SECURITY', 'WEATHER', 'HEALTH', 'GENERAL'];
    if (!cleanType || !validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Alert type must be one of: ${validTypes.join(', ')}.` });
    }
    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Alert title must be between 3 and 200 characters.' });
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      return res.status(400).json({ error: 'Alert message must be at least 5 characters.' });
    }
    const validSeverities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    if (!validSeverities.includes(cleanSeverity)) {
      return res.status(400).json({ error: `Severity must be one of: ${validSeverities.join(', ')}.` });
    }
    const validMethods = ['SMS', 'EMAIL', 'SMS_EMAIL', 'IN_APP'];
    if (!validMethods.includes(cleanMethod)) {
      return res.status(400).json({ error: `Delivery method must be one of: ${validMethods.join(', ')}.` });
    }

    const principalId = await getPrincipalId(req);
    const alert = await prisma.urgentAlert.create({
      data: {
        alert_type: cleanType,
        title: cleanTitle,
        message: cleanMessage,
        severity: cleanSeverity,
        created_by: principalId,
        target_audience: cleanAudience,
        delivery_method: cleanMethod,
        status: 'SENT'
      }
    });

    // Fan out to every user in the target audience, then log to communication log
    const delivery = await notifyAudience(cleanAudience, {
      kind: 'URGENT_ALERT',
      title: `[${cleanSeverity}] ${cleanTitle}`,
      content: cleanMessage,
      refId: alert.alert_id,
    });

    await prisma.communicationLog.create({
      data: {
        communication_type: 'ALERT',
        title: cleanTitle,
        recipient_count: delivery.delivered,
        sent_by: principalId,
        status: 'SENT',
        details: { alert_type: cleanType, severity: cleanSeverity, target_audience: cleanAudience }
      }
    });

    return res.status(201).json(alert);
  } catch (error) {
    logError('Send urgent alert error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Urgent Alerts
 * GET /api/principal/communications/alerts
 */
async function getUrgentAlerts(req, res) {
  try {
    const alerts = await prisma.urgentAlert.findMany({
      orderBy: { sent_at: 'desc' }
    });
    return res.json(alerts);
  } catch (error) {
    logError('Get urgent alerts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Communication Log
 * GET /api/principal/communications/log
 */
async function getCommunicationLog(req, res) {
  try {
    const logs = await prisma.communicationLog.findMany({
      orderBy: { sent_at: 'desc' }
    });
    return res.json(logs);
  } catch (error) {
    logError('Get communication log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== REPORTING ====================

/**
 * Get Academic Reports
 * GET /api/principal/reports/academic
 */
async function getAcademicReports(req, res) {
  try {
    const reports = await prisma.report.findMany({
      orderBy: { generated_at: 'desc' }
    });

    // Map to frontend expected format
    const mapped = reports.map(r => ({
      report_id: r.report_id,
      report_type: r.data?.type || 'GENERAL',
      title: r.title,
      description: r.data?.description || '',
      academic_year: r.data?.academic_year || new Date().getFullYear().toString(),
      generated_date: r.generated_at,
      data: r.data
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get academic reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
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

/**
 * Get Audit Logs
 * GET /api/principal/reports/audit-logs
 */
async function getAuditLogs(req, res) {
  try {
    const { action, search, start_date, end_date, limit } = req.query;
    const where = {};
    if (action && String(action).trim() && String(action).toUpperCase() !== 'ALL') {
      where.action = { contains: String(action).trim(), mode: 'insensitive' };
    }
    if (start_date || end_date) {
      where.timestamp = {};
      if (start_date) {
        const start = parseValidDate(start_date);
        if (start) where.timestamp.gte = start;
      }
      if (end_date) {
        const end = parseValidDate(end_date);
        if (end) {
          end.setHours(23, 59, 59, 999);
          where.timestamp.lte = end;
        }
      }
    }

    const takeCount = Math.min(Math.max(parsePositiveInt(limit) || 150, 10), 500);
    const logs = await prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { user_id: true, full_name: true, email: true, role: true }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: takeCount
    });

    let mapped = logs.map(log => {
      const formatted = formatAuditDetails(log.details);
      return {
        log_id: log.log_id,
        user_id: log.user_id,
        action: log.action || 'SYSTEM_EVENT',
        performed_by: log.user?.full_name || 'System',
        user_role: log.user?.role || 'SYSTEM',
        ip_address: log.ip_address || null,
        timestamp: log.timestamp,
        details: formatted
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      mapped = mapped.filter(
        l =>
          l.action.toLowerCase().includes(q) ||
          l.performed_by.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
      );
    }

    return res.json(mapped);
  } catch (error) {
    logError('Get audit logs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Generate Report
 * POST /api/principal/reports/generate
 */
async function generateReport(req, res) {
  try {
    const { report_type } = req.body;

    let report;
    const principalId = await getPrincipalId(req);
    const currentYear = new Date().getFullYear().toString();

    switch (report_type) {
      case 'ENROLLMENT':
        // Fetch real enrollment data
        const students = await prisma.student.findMany({
          include: {
            current_class: true
          }
        });

        // Calculate enrollment by grade
        const enrollmentByGrade = {};
        const enrollmentByGender = { male: 0, female: 0, other: 0 };
        const enrollmentByStatus = { active: 0, inactive: 0 };
        
        students.forEach(student => {
          const grade = student.current_class?.class_name?.match(/\d+/)?.[0] || 'Unknown';
          enrollmentByGrade[grade] = (enrollmentByGrade[grade] || 0) + 1;
          
          if (student.gender === 'MALE') enrollmentByGender.male++;
          else if (student.gender === 'FEMALE') enrollmentByGender.female++;
          else enrollmentByGender.other++;

          if (student.is_active) enrollmentByStatus.active++;
          else enrollmentByStatus.inactive++;
        });

        report = await prisma.report.create({
          data: {
            title: 'Enrollment Report',
            data: {
              type: 'ENROLLMENT',
              description: 'Student enrollment statistics by grade and gender',
              academic_year: currentYear,
              total_students: students.length,
              enrollment_by_grade: enrollmentByGrade,
              enrollment_by_gender: enrollmentByGender,
              enrollment_by_status: enrollmentByStatus,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      case 'PERFORMANCE':
        // Fetch real performance data
        const grades = await prisma.grade.findMany({
          include: {
            submission: {
              include: {
                student: {
                  include: {
                    current_class: true
                  }
                }
              }
            }
          }
        });

        // Calculate average grades by grade level
        const performanceByGrade = {};
        const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
        let totalScore = 0;
        
        grades.forEach(grade => {
          const gradeLevel = grade.submission?.student?.current_class?.class_name?.match(/\d+/)?.[0] || 'Unknown';
          if (!performanceByGrade[gradeLevel]) {
            performanceByGrade[gradeLevel] = { total: 0, count: 0 };
          }
          performanceByGrade[gradeLevel].total += Number(grade.score || 0);
          performanceByGrade[gradeLevel].count += 1;
          
          if (grade.letter_grade) {
            gradeDistribution[grade.letter_grade] = (gradeDistribution[grade.letter_grade] || 0) + 1;
          }

          totalScore += Number(grade.score || 0);
        });

        // Calculate averages
        Object.keys(performanceByGrade).forEach(grade => {
          performanceByGrade[grade].average = performanceByGrade[grade].count > 0 
            ? (performanceByGrade[grade].total / performanceByGrade[grade].count).toFixed(2)
            : 0;
        });

        const averageScore = grades.length > 0 ? (totalScore / grades.length).toFixed(2) : 0;

        report = await prisma.report.create({
          data: {
            title: 'Academic Performance Report',
            data: {
              type: 'PERFORMANCE',
              description: 'Student performance metrics and grade distribution',
              academic_year: currentYear,
              total_grades: grades.length,
              performance_by_grade: performanceByGrade,
              grade_distribution: gradeDistribution,
              average_score: averageScore,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      case 'ATTENDANCE':
        // Fetch real attendance data
        const attendanceRecords = await prisma.attendanceRecord.findMany({
          include: {
            student: true
          },
          orderBy: { date: 'desc' },
          take: 1000
        });

        // Calculate attendance statistics
        const totalRecords = attendanceRecords.length;
        const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
        const absentCount = attendanceRecords.filter(r => r.status === 'ABSENT').length;
        const lateCount = attendanceRecords.filter(r => r.status === 'LATE').length;
        const excusedCount = attendanceRecords.filter(r => r.status === 'EXCUSED').length;
        const attendanceRate = totalRecords > 0 ? ((presentCount / totalRecords) * 100).toFixed(1) : 0;

        // Calculate attendance by date
        const attendanceByDate = {};
        attendanceRecords.forEach(record => {
          const date = record.date ? record.date.toISOString().split('T')[0] : 'Unknown';
          if (!attendanceByDate[date]) {
            attendanceByDate[date] = { present: 0, absent: 0, late: 0, excused: 0 };
          }
          if (record.status === 'PRESENT') attendanceByDate[date].present++;
          else if (record.status === 'ABSENT') attendanceByDate[date].absent++;
          else if (record.status === 'LATE') attendanceByDate[date].late++;
          else if (record.status === 'EXCUSED') attendanceByDate[date].excused++;
        });

        report = await prisma.report.create({
          data: {
            title: 'Attendance Report',
            data: {
              type: 'ATTENDANCE',
              description: 'Student attendance statistics and trends',
              academic_year: currentYear,
              total_records: totalRecords,
              present_count: presentCount,
              absent_count: absentCount,
              late_count: lateCount,
              excused_count: excusedCount,
              attendance_rate: parseFloat(attendanceRate),
              attendance_by_date: attendanceByDate,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      case 'COMPLIANCE':
        report = await prisma.complianceReport.create({
          data: {
            report_name: 'Compliance Report',
            academic_year: currentYear,
            compliance_type: 'GENERAL',
            status: 'PENDING',
            findings: [],
            action_required: false,
            reviewed_by: principalId
          }
        });
        break;
      case 'AUDIT':
        // Export audit logs
        const logs = await prisma.auditLog.findMany({
          orderBy: { timestamp: 'desc' }
        });
        return res.json({ logs, message: 'Audit log exported successfully' });
      default:
        return res.status(400).json({ error: 'Invalid report type' });
    }

    return res.status(201).json(report);
  } catch (error) {
    logError('Generate report error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

/**
 * Generate Annual School Report
 * POST /api/principal/reports/annual
 */
async function generateAnnualReport(req, res) {
  try {
    const cleanYear = normalizeTrimmedString(req.body?.academic_year);
    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required (e.g. 2025-2026).' });
    }

    // Gather comprehensive data
    const [enrollment, staffCount, budgetSummary] = await Promise.all([
      prisma.student.count(),
      prisma.teacher.count(),
      prisma.budget.findFirst({
        where: { academic_year: cleanYear }
      })
    ]);

    const reportData = {
      academic_year: cleanYear,
      generated_at: new Date(),
      enrollment,
      staff_count: staffCount,
      budget_summary: budgetSummary
    };

    const report = await prisma.annualSchoolReport.create({
      data: {
        academic_year: cleanYear,
        report_data: reportData,
        generated_by: await getPrincipalId(req)
      }
    });

    return res.status(201).json(report);
  } catch (error) {
    logError('Generate annual report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Annual Reports
 * GET /api/principal/reports/annual
 */
async function getAnnualReports(req, res) {
  try {
    const reports = await prisma.annualSchoolReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    return res.json(reports);
  } catch (error) {
    logError('Get annual reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Submit Report to Woreda
 * PUT /api/principal/reports/annual/:id/submit
 */
async function submitReportToWoreda(req, res) {
  try {
    const reportId = parsePositiveInt(req.params.id);
    if (!reportId) {
      return res.status(400).json({ error: 'Invalid annual report ID' });
    }

    const existing = await prisma.annualSchoolReport.findUnique({ where: { report_id: reportId } });
    if (!existing) {
      return res.status(404).json({ error: 'Annual report not found' });
    }
    if (existing.submitted_to_woreda) {
      return res.status(400).json({ error: 'This annual report has already been submitted to Woreda.' });
    }

    const report = await prisma.annualSchoolReport.update({
      where: { report_id: reportId },
      data: {
        submitted_to_woreda: true,
        submission_date: new Date()
      }
    });

    return res.json({
      message: 'Report submitted to Woreda successfully',
      report
    });
  } catch (error) {
    logError('Submit report to Woreda error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Compliance Reports
 * GET /api/principal/reports/compliance
 */
async function getComplianceReports(req, res) {
  try {
    const reports = await prisma.complianceReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    // Format for frontend
    const formatted = reports.map(r => ({
      report_id: r.compliance_id,
      report_type: r.compliance_type || 'COMPLIANCE',
      title: r.report_name,
      description: `Academic Year: ${r.academic_year}`,
      generated_date: r.created_at,
      status: r.status,
      submitted_date: r.review_date
    }));

    return res.json(formatted);
  } catch (error) {
    logError('Get compliance reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get National Exam Reports
 * GET /api/principal/reports/national-exams
 */
async function getNationalExamReports(req, res) {
  try {
    const reports = await prisma.nationalExamReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    return res.json(reports);
  } catch (error) {
    logError('Get national exam reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== AUDIT LOG ====================

/**
 * Get Full Audit Log
 * GET /api/principal/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const { user_id, action, start_date, end_date } = req.query;

    const where = {};
    const parsedUserId = parsePositiveInt(user_id);
    if (parsedUserId) where.user_id = parsedUserId;
    if (action && String(action).trim()) {
      where.action = { contains: String(action).trim(), mode: 'insensitive' };
    }
    if (start_date || end_date) {
      where.timestamp = {};
      const parsedStart = parseValidDate(start_date);
      const parsedEnd = parseValidDate(end_date);
      if (parsedStart) where.timestamp.gte = parsedStart;
      if (parsedEnd) where.timestamp.lte = parsedEnd;
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      include: {
        user: { select: { user_id: true, full_name: true, email: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: 150
    });

    return res.json(auditLogs.map(log => ({
      log_id: log.log_id,
      user_id: log.user_id,
      action: log.action,
      performed_by: log.user?.full_name || 'System',
      user_role: log.user?.role || 'SYSTEM',
      ip_address: log.ip_address || null,
      timestamp: log.timestamp,
      details: formatAuditDetails(log.details),
      raw_details: log.details
    })));
  } catch (error) {
    logError('Get audit log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== EXTERNAL RELATIONS ====================

/**
 * Create School Event
 * POST /api/principal/events
 */
async function createSchoolEvent(req, res) {
  try {
    const { event_name, event_type, description, event_date, start_time, end_time, location } = req.body;
    const cleanName = normalizeTrimmedString(event_name);
    const cleanType = normalizeTrimmedString(event_type).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);
    const cleanLocation = normalizeTrimmedString(location);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Event name must be between 3 and 200 characters.' });
    }
    const validEventTypes = ['OPEN_DAY', 'SPORTS', 'CULTURAL', 'EXAM', 'PARENT_TEACHER', 'OTHER'];
    if (!cleanType || !validEventTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Event type must be one of: ${validEventTypes.join(', ')}.` });
    }

    const parsedEventDate = parseValidDate(event_date);
    const parsedStartTime = parseTimeOrDate(start_time);
    const parsedEndTime = parseTimeOrDate(end_time);

    if (!parsedEventDate) {
      return res.status(400).json({ error: 'Valid event_date is required.' });
    }
    if (!parsedStartTime || !parsedEndTime) {
      return res.status(400).json({ error: 'Valid start_time and end_time are required.' });
    }
    if (parsedEndTime <= parsedStartTime) {
      return res.status(400).json({ error: 'Event end time must be after start time.' });
    }

    const event = await prisma.schoolEvent.create({
      data: {
        event_name: cleanName,
        event_type: cleanType,
        description: cleanDesc || null,
        event_date: parsedEventDate,
        start_time: parsedStartTime,
        end_time: parsedEndTime,
        location: cleanLocation || null,
        organized_by: await getPrincipalId(req)
      }
    });

    // School events are school-wide — notify every user
    const formatTime = (d) => {
      if (!d) return '';
      const date = new Date(d);
      return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
    };
    const eventDateStr = parsedEventDate.toISOString().split('T')[0];
    await notifyAudience('ALL', {
      kind: 'SCHOOL_EVENT',
      title: `Event: ${cleanName}`,
      content: [
        cleanDesc || cleanName,
        `${eventDateStr} ${formatTime(parsedStartTime)}-${formatTime(parsedEndTime)}`,
        cleanLocation ? `@ ${cleanLocation}` : null,
      ].filter(Boolean).join(' — '),
      refId: event.event_id,
    });

    return res.status(201).json(event);
  } catch (error) {
    logError('Create school event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Events
 * GET /api/principal/events
 */
async function getSchoolEvents(req, res) {
  try {
    const { status } = req.query;

    const events = await prisma.schoolEvent.findMany({
      where: { status: status || undefined },
      orderBy: { event_date: 'asc' }
    });

    return res.json(events);
  } catch (error) {
    logError('Get school events error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create School Partnership
 * POST /api/principal/partnerships
 */
async function createSchoolPartnership(req, res) {
  try {
    const { partner_name, partner_type, partnership_type, description, start_date, contact_person, contact_email, contact_phone } = req.body;
    const cleanName = normalizeTrimmedString(partner_name);
    const cleanPartnerType = normalizeTrimmedString(partner_type).toUpperCase();
    const cleanPartnershipType = normalizeTrimmedString(partnership_type).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);
    const cleanPerson = normalizeTrimmedString(contact_person);
    const cleanEmail = normalizeTrimmedString(contact_email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(contact_phone);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Partner name must be between 2 and 200 characters.' });
    }
    const validPartnerTypes = ['NGO', 'UNIVERSITY', 'GOVERNMENT', 'PRIVATE_COMPANY', 'OTHER'];
    if (!cleanPartnerType || !validPartnerTypes.includes(cleanPartnerType)) {
      return res.status(400).json({ error: `Partner type must be one of: ${validPartnerTypes.join(', ')}.` });
    }
    const validPartnershipTypes = ['ACADEMIC', 'FINANCIAL', 'TECHNICAL', 'COMMUNITY', 'OTHER'];
    if (!cleanPartnershipType || !validPartnershipTypes.includes(cleanPartnershipType)) {
      return res.status(400).json({ error: `Partnership type must be one of: ${validPartnershipTypes.join(', ')}.` });
    }
    if (!cleanDesc || cleanDesc.length < 5) {
      return res.status(400).json({ error: 'Description must be at least 5 characters.' });
    }
    const parsedStartDate = parseValidDate(start_date);
    if (!parsedStartDate) {
      return res.status(400).json({ error: 'Valid start_date is required.' });
    }
    if (cleanEmail && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid contact_email format.' });
    }
    if (cleanPhone && (!isFlexiblePhoneValid(cleanPhone) || cleanPhone.length > 20)) {
      return res.status(400).json({ error: 'Invalid contact_phone format (max 20 chars).' });
    }

    const partnership = await prisma.schoolPartnership.create({
      data: {
        partner_name: cleanName,
        partner_type: cleanPartnerType,
        partnership_type: cleanPartnershipType,
        description: cleanDesc,
        start_date: parsedStartDate,
        contact_person: cleanPerson || null,
        contact_email: cleanEmail || null,
        contact_phone: cleanPhone || null
      }
    });

    await notifyAudience('STAFF', {
      kind: 'PARTNERSHIP',
      title: `New Partnership: ${cleanName}`,
      content: [
        cleanDesc,
        `Type: ${cleanPartnershipType} • Partner: ${cleanPartnerType}`,
        cleanPerson ? `Contact: ${cleanPerson}` : null,
      ].filter(Boolean).join(' — '),
      refId: partnership.partnership_id,
    });

    return res.status(201).json(partnership);
  } catch (error) {
    logError('Create school partnership error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Partnerships
 * GET /api/principal/partnerships
 */
async function getSchoolPartnerships(req, res) {
  try {
    const partnerships = await prisma.schoolPartnership.findMany({
      orderBy: { start_date: 'desc' }
    });

    return res.json(partnerships);
  } catch (error) {
    logError('Get school partnerships error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  // Dashboard
  getExecutiveDashboard,
  getKPIs,
  getComplianceStatus,
  getRecentAlerts,
  getNotificationSummary,
  
  // Staff Management
  registerSeniorStaff,
  getSeniorStaff,
  updateSeniorStaff,
  terminateSeniorStaff,
  getStaffPerformance,
  getTeachers,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  
  // School Settings
  getSchoolSettings,
  getSchoolProfile,
  updateSchoolSettings,
  updateSchoolProfile,
  getAcademicCalendar,
  updateAcademicCalendar,
  createAcademicYear,
  getAcademicYears,
  createGradingScale,
  getGradingScales,
  createSchoolFee,
  getSchoolFees,
  createAcademicPolicy,
  getAcademicPolicies,
  updateAcademicPolicy,
  deleteAcademicPolicy,
  
  // Financial Oversight
  getFinancialSummary,
  createOrUpdateBudget,
  getBudgetAllocations,
  approveBudgetAllocation,
  getExpenses,
  getIncomeTransactions,
  getBudgetSummary,
  approveExpenditure,
  getFinancialPurchaseRequests,
  approveFinancialPurchaseRequest,
  getFinancialReport,
  getAssetInventory,
  getFacilityBookings,
  approveFacilityBooking,
  
  // Governance & Compliance
  getGovernanceOverview,
  getPTSAExecutives,
  getPTSACandidates,
  getSIPs,
  approveSIP,
  recognizePTSAExecutive,
  getPTSAFeedback,
  respondPTSAFeedback,
  
  // Grievances & Discipline
  getGrievances,
  resolveGrievance,
  getDisciplineRecords,
  escalateGrievance,
  approveDisciplinaryAction,
  
  // Staff Welfare
  getStaffLeaveRequests,
  approveStaffLeave,
  getStaffTransfers,
  approveStaffTransfer,
  
  // Communication
  createAnnouncement,
  getAnnouncements,
  deleteAnnouncement,
  sendUrgentAlert,
  getUrgentAlerts,
  getCommunicationLog,
  
  // Reporting
  getAcademicReports,
  getAuditLogs,
  generateReport,
  generateAnnualReport,
  getAnnualReports,
  submitReportToWoreda,
  getComplianceReports,
  getNationalExamReports,
  getAuditLog,
  
  // External Relations
  createSchoolEvent,
  getSchoolEvents,
  createSchoolPartnership,
  getSchoolPartnerships
};
