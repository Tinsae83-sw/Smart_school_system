const express = require('express');
const router = express.Router();
const principalController = require('../controllers/principalController');
const financeModule = require('../controllers/financeModule');
const { authenticatePrincipal } = require('../middleware/principalAuth');
const { principal: V } = require('../middleware/requestSchemas');
const { validate, intParams } = require('../middleware/apiValidation');
const { requirePermission, rejectIdentityFieldChanges } = require('../middleware/authMiddleware');
const staffRoleChange = require('../controllers/principal/staffRoleChange');

/**
 * PRINCIPAL ROUTES
 * All routes are prefixed with /api/principal
 */
router.use(authenticatePrincipal);

// ==================== DASHBOARD & OVERVIEW ====================

// Get Executive Dashboard
// GET /api/principal/dashboard
router.get('/dashboard', principalController.getExecutiveDashboard);

// Get Key Performance Indicators
// GET /api/principal/kpi
router.get('/kpi', principalController.getKPIs);

// Get Compliance Status
// GET /api/principal/compliance
router.get('/compliance', principalController.getComplianceStatus);

// Get Recent Alerts & Actions
// GET /api/principal/alerts
router.get('/alerts', principalController.getRecentAlerts);

// Get Notification & Pending Request Summary
// GET /api/principal/notifications/summary
router.get('/notifications/summary', principalController.getNotificationSummary);

// ==================== STAFF MANAGEMENT ====================

router.get('/staff/role-changes', staffRoleChange.listRoleChanges);
router.get('/staff/:id/id-card', validate({ params: intParams('id') }), staffRoleChange.getStaffIdCard);
router.post('/staff/:id/role-change', validate({
  params: intParams('id'),
  body: {
    fields: {
      to_role: { type: 'string', required: true, maxLength: 30, label: 'Target role' },
      reason: { type: 'string', required: true, minLength: 3, maxLength: 2000, label: 'Reason' },
      effective_date: { type: 'string', required: true, maxLength: 10, label: 'Effective date' },
      handover_notes: { type: 'string', maxLength: 5000, label: 'Handover notes' },
      exception_reason: { type: 'string', maxLength: 2000, label: 'Qualification exception reason' },
      target_department: { type: 'string', maxLength: 100, label: 'Target department' },
      duty_recipients: { type: 'object', label: 'Duty recipients' },
    },
    strict: true,
  }
}), staffRoleChange.requestRoleChange);
router.patch('/staff/role-changes/:id/duties/:dutyId/acknowledge', validate({
  params: intParams('id', 'dutyId'),
  body: {
    fields: {
      acknowledgement: { type: 'string', required: true, minLength: 3, maxLength: 2000, label: 'Acknowledgement' },
    },
    strict: true,
  }
}), staffRoleChange.acknowledgeRoleDuty);
router.patch('/staff/role-changes/:id/approve', validate({ params: intParams('id') }), staffRoleChange.approveRoleChange);
router.patch('/staff/role-changes/:id/reject', validate({
  params: intParams('id'),
  body: {
    fields: {
      reason: { type: 'string', required: true, minLength: 3, maxLength: 1000, label: 'Reason' },
    },
    strict: true,
  }
}), staffRoleChange.rejectRoleChangeRequest);
router.get('/staff/:id/qualifications', validate({ params: intParams('id') }), staffRoleChange.listQualifications);
router.post('/staff/:id/qualifications', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Invalid qualification upload.' });
    next();
  });
}, validate({ params: intParams('id') }), staffRoleChange.uploadQualification);
router.patch('/staff/qualifications/:evidenceId/verify', validate({
  params: intParams('evidenceId'),
  body: {
    fields: {
      status: { type: 'string', required: true, maxLength: 20, label: 'Verification status' },
      reason: { type: 'string', maxLength: 1000, label: 'Rejection reason' },
      notes: { type: 'string', maxLength: 2000, label: 'Notes' },
    },
    strict: true,
  }
}), staffRoleChange.verifyQualification);
router.get('/staff/qualifications/:evidenceId/download', validate({ params: intParams('evidenceId') }), staffRoleChange.downloadQualification);

// Register Senior Staff (VP Academic, VP Admin, Department Head)
// POST /api/principal/staff/register
router.post('/staff/register', V.registerSeniorStaff, principalController.registerSeniorStaff);

// Create Senior Staff (alternative endpoint for frontend compatibility)
// POST /api/principal/staff/senior
router.post('/staff/senior', V.registerSeniorStaff, principalController.registerSeniorStaff);

// Get All Senior Staff
// GET /api/principal/staff/senior
router.get('/staff/senior', principalController.getSeniorStaff);

// Update Senior Staff Details
// PUT /api/principal/staff/senior/:id
router.put('/staff/senior/:id', rejectIdentityFieldChanges, V.updateSeniorStaff, principalController.updateSeniorStaff);

// Terminate/Transfer Senior Staff
// DELETE /api/principal/staff/senior/:id
router.delete('/staff/senior/:id', V.terminateSeniorStaff, principalController.terminateSeniorStaff);

// Update Senior Staff Status (activate/deactivate)
// PATCH /api/principal/staff/senior/:id/status
router.patch('/staff/senior/:id/status', V.staffStatus, principalController.updateStaffStatus);

// Get All Teachers
// GET /api/principal/staff/teachers
router.get('/staff/teachers', principalController.getTeachers);

// Create Teacher
// POST /api/principal/staff/teachers
router.post('/staff/teachers', V.createTeacher, principalController.createTeacher);

// Update Teacher Details
// PUT /api/principal/staff/teachers/:id
router.put('/staff/teachers/:id', rejectIdentityFieldChanges, V.updateTeacher, principalController.updateTeacher);

// Delete Teacher
// DELETE /api/principal/staff/teachers/:id
router.delete('/staff/teachers/:id', V.deleteTeacherPermanent, principalController.deleteTeacher);

// Update Teacher Status (activate/deactivate)
// PATCH /api/principal/staff/teachers/:id/status
router.patch('/staff/teachers/:id/status', V.staffStatus, principalController.updateStaffStatus);

// View Staff Performance Summaries
// GET /api/principal/staff/performance
router.get('/staff/performance', principalController.getStaffPerformance);

// Get All Departments
// GET /api/principal/departments
router.get('/departments', principalController.getDepartments);

// Create Department
// POST /api/principal/departments
router.post('/departments', V.departmentWrite, principalController.createDepartment);

// Update Department
// PUT /api/principal/departments/:id
router.put('/departments/:id', V.departmentUpdate, principalController.updateDepartment);

// Delete Department
// DELETE /api/principal/departments/:id
router.delete('/departments/:id', validate(intParams('id')), principalController.deleteDepartment);

// ==================== SCHOOL SETTINGS ====================

// Get School Settings (general endpoint for frontend)
// GET /api/principal/settings
router.get('/settings', principalController.getSchoolSettings);

// Get School Profile
// GET /api/principal/settings/profile
router.get('/settings/profile', principalController.getSchoolProfile);

// Update School Profile
// PUT /api/principal/settings/profile
router.put('/settings/profile', V.schoolProfile, principalController.updateSchoolProfile);

// Update School Settings (general endpoint for frontend)
// PUT /api/principal/settings
router.put('/settings', V.schoolSettings, principalController.updateSchoolSettings);

// Get Academic Calendar
// GET /api/principal/academic-calendar
router.get('/academic-calendar', principalController.getAcademicCalendar);

// Update Academic Calendar
// PUT /api/principal/academic-calendar
router.put('/academic-calendar', V.academicCalendar, principalController.updateAcademicCalendar);

// Create Academic Year
// POST /api/principal/settings/academic-year
router.post('/settings/academic-year', V.academicYear, principalController.createAcademicYear);

// Get Academic Years
// GET /api/principal/settings/academic-year
router.get('/settings/academic-year', principalController.getAcademicYears);

// Registration window
router.get('/settings/registration-window', principalController.getRegistrationWindow);
router.put('/settings/registration-window', validate({
  body: {
    fields: {
      opens_at: { type: 'string', maxLength: 40, label: 'Opening date' },
      closes_at: { type: 'string', maxLength: 40, label: 'Closing date' },
      close_now: { type: 'boolean', label: 'Close immediately' }
    }
  }
}), principalController.updateRegistrationWindow);

// Create Grading Scale
// POST /api/principal/settings/grading-scale
router.post('/settings/grading-scale', V.gradingScale, principalController.createGradingScale);

// Get Grading Scales
// GET /api/principal/settings/grading-scale
router.get('/settings/grading-scale', principalController.getGradingScales);

// Create School Fee
// POST /api/principal/settings/fees
router.post('/settings/fees', V.schoolFee, principalController.createSchoolFee);

// Get School Fees
// GET /api/principal/settings/fees
router.get('/settings/fees', principalController.getSchoolFees);

// Create Academic Policy (supports optional file upload)
// POST /api/principal/settings/policies
router.post('/settings/policies', (req, res, next) => {
  const upload = req.upload;
  if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed' });
    }
    next();
  });
}, V.academicPolicy, principalController.createAcademicPolicy);

// Get Academic Policies
// GET /api/principal/settings/policies
router.get('/settings/policies', principalController.getAcademicPolicies);

// Update Academic Policy (supports optional file upload)
// PUT /api/principal/settings/policies/:id
router.put('/settings/policies/:id', (req, res, next) => {
  const upload = req.upload;
  if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed' });
    }
    next();
  });
}, V.academicPolicyUpdate, principalController.updateAcademicPolicy);

// Delete Academic Policy
// DELETE /api/principal/settings/policies/:id
router.delete('/settings/policies/:id', validate(intParams('id')), principalController.deleteAcademicPolicy);

// ==================== FINANCIAL OVERSIGHT ====================

// Get Financial Summary
// GET /api/principal/financial/summary
router.get('/financial/summary', principalController.getFinancialSummary);

// Get Budget Allocations
// GET /api/principal/financial/allocations
router.get('/financial/allocations', principalController.getBudgetAllocations);

// Get Expenses
// GET /api/principal/financial/expenses
router.get('/financial/expenses', principalController.getExpenses);

// Get Income Transactions
// GET /api/principal/financial/income
router.get('/financial/income', principalController.getIncomeTransactions);

// Get Budget Summary
// GET /api/principal/financial/budget
router.get('/financial/budget', principalController.getBudgetSummary);

// Create or Update Yearly School Budget
// POST /api/principal/financial/budget
router.post('/financial/budget', V.budget, principalController.createOrUpdateBudget);

// Approve or Reject Budget Allocation
// PUT /api/principal/financial/allocations/:id/approve
router.put('/financial/allocations/:id/approve', V.budgetAllocationApproval, principalController.approveBudgetAllocation);

// Approve Expenditure
// PUT /api/principal/financial/expenditures/:id/approve
router.put('/financial/expenditures/:id/approve', V.expenditureApproval, principalController.approveExpenditure);

// Purchase Requests Oversight
// GET /api/principal/financial/purchase-requests
router.get('/financial/purchase-requests', principalController.getFinancialPurchaseRequests);

// Approve or Reject Purchase Request
// PUT /api/principal/financial/purchase-requests/:id/approve
router.put('/financial/purchase-requests/:id/approve', V.purchaseRequestApproval, principalController.approveFinancialPurchaseRequest);

// Structured Finance Report
// GET /api/principal/financial/report
router.get('/financial/report', principalController.getFinancialReport);

// Get Asset Inventory
// GET /api/principal/financial/assets
router.get('/financial/assets', principalController.getAssetInventory);

// Get Facility Bookings
// GET /api/principal/financial/facilities
router.get('/financial/facilities', principalController.getFacilityBookings);

// Approve Facility Booking
// PUT /api/principal/financial/facilities/:id/approve
router.put('/financial/facilities/:id/approve', V.facilityApproval, principalController.approveFacilityBooking);

// ==================== MODULE J: BUDGET & PROCUREMENT ====================

// Budget proposals (UC-70/71/85)
// GET /api/principal/financial/budget-proposals
router.get('/financial/budget-proposals', financeModule.listBudgetProposals);
// POST /api/principal/financial/budget-proposals/:id/review  { decision, comments?, approved_items? }
router.post('/financial/budget-proposals/:id/review', validate(intParams('id')), financeModule.reviewBudgetProposal);
// GET /api/principal/financial/budget-overview?academic_year=
router.get('/financial/budget-overview', financeModule.getBudgetOverview);

// Purchase request review with comments/audit trail (UC-84)
// POST /api/principal/financial/purchase-requests/:id/review { decision, comments }
router.post('/financial/purchase-requests/:id/review', validate(intParams('id')), financeModule.reviewPurchaseRequest);
// GET /api/principal/financial/purchase-requests/detailed (items + approvals)
router.get('/financial/purchase-requests/detailed', financeModule.listPurchaseRequests);

// Financial reports & audit (UC-75/110)
// GET /api/principal/financial/reports/summary
router.get('/financial/reports/summary', financeModule.getFinancialSummaryReport);
// GET /api/principal/financial/reports/export?format=pdf|csv
router.get('/financial/reports/export', financeModule.exportReport);
// GET /api/principal/financial/audit-log
router.get('/financial/audit-log', financeModule.listAuditLog);
// GET /api/principal/financial/invoices (read-only oversight of UC-108)
router.get('/financial/invoices', financeModule.listInvoices);

// ==================== GOVERNANCE & COMPLIANCE ====================

// Get Governance Overview
// GET /api/principal/governance
router.get('/governance', principalController.getGovernanceOverview);

// Get School Improvement Plans
// GET /api/principal/governance/sip
router.get('/governance/sip', principalController.getSIPs);

// Approve SIP
// PUT /api/principal/governance/sip/:id/approve
router.put('/governance/sip/:id/approve', validate(intParams('id')), principalController.approveSIP);

// Get PTSA Executives
// GET /api/principal/governance/ptsa/executive
router.get('/governance/ptsa/executive', principalController.getPTSAExecutives);

// Get PTSA Candidates (PTSA reps / parents eligible for executive recognition)
// GET /api/principal/governance/ptsa/candidates
router.get('/governance/ptsa/candidates', principalController.getPTSACandidates);

// Recognize PTSA Executive
// POST /api/principal/governance/ptsa/executive
router.post('/governance/ptsa/executive', V.recognizePTSAExecutive, principalController.recognizePTSAExecutive);

// Get PTSA Feedback
// GET /api/principal/governance/ptsa/feedback
router.get('/governance/ptsa/feedback', principalController.getPTSAFeedback);

// Respond to PTSA Feedback
// PUT /api/principal/governance/ptsa/feedback/:id/respond
router.put('/governance/ptsa/feedback/:id/respond', V.respondPTSAFeedback, principalController.respondPTSAFeedback);

// ==================== GRIEVANCES & DISCIPLINE ====================

// Get All Grievances
// GET /api/principal/grievances
router.get('/grievances', principalController.getGrievances);

// Resolve Grievance
// PUT /api/principal/grievances/:id/resolve
router.put('/grievances/:id/resolve', V.resolveGrievance, principalController.resolveGrievance);

// Get Discipline Records
// GET /api/principal/discipline
router.get('/discipline', principalController.getDisciplineRecords);

// Escalate Grievance to Woreda
// PUT /api/principal/grievances/:id/escalate
router.put('/grievances/:id/escalate', validate(intParams('id')), principalController.escalateGrievance);

// Approve Disciplinary Action
// PUT /api/principal/discipline/:id/approve
router.put('/discipline/:id/approve', V.disciplinaryApproval, principalController.approveDisciplinaryAction);

// ==================== STAFF WELFARE ====================

// Get Staff Leave Requests
// GET /api/principal/staff/leave
router.get('/staff/leave', principalController.getStaffLeaveRequests);

// Approve Senior Staff Leave
// PUT /api/principal/staff/leave/:id/approve
router.put('/staff/leave/:id/approve', V.approveStaffLeave, principalController.approveStaffLeave);

// Get Staff Transfers
// GET /api/principal/staff/transfers
router.get('/staff/transfers', principalController.getStaffTransfers);

// Approve Staff Transfer
// PUT /api/principal/staff/transfers/:id/approve
router.put('/staff/transfers/:id/approve', V.approveStaffTransfer, principalController.approveStaffTransfer);

// ==================== COMMUNICATION ====================

// Create School Announcement
// POST /api/principal/communications/announcements
router.post('/communications/announcements', V.createAnnouncement, principalController.createAnnouncement);

// Get School Announcements
// GET /api/principal/communications/announcements
router.get('/communications/announcements', principalController.getAnnouncements);

// Delete Announcement
// DELETE /api/principal/communications/announcements/:id
router.delete('/communications/announcements/:id', validate(intParams('id')), principalController.deleteAnnouncement);

// Send Urgent Alert
// POST /api/principal/communications/alerts
router.post('/communications/alerts', V.sendUrgentAlert, principalController.sendUrgentAlert);

// Get Urgent Alerts
// GET /api/principal/communications/alerts
router.get('/communications/alerts', principalController.getUrgentAlerts);

// Get Communication Log
// GET /api/principal/communications/log
router.get('/communications/log', principalController.getCommunicationLog);

// ==================== REPORTING ====================

// Get Academic Reports
// GET /api/principal/reports/academic
router.get('/reports/academic', principalController.getAcademicReports);

// Get Audit Logs
// GET /api/principal/reports/audit-logs
router.get('/reports/audit-logs', requirePermission('audit.read'), V.auditLogQuery, principalController.getAuditLogs);

// Generate Report
// POST /api/principal/reports/generate
router.post('/reports/generate', V.generateReport, principalController.generateReport);

// Generate Annual School Report
// POST /api/principal/reports/annual
router.post('/reports/annual', V.generateAnnualReport, principalController.generateAnnualReport);

// Get Annual Reports
// GET /api/principal/reports/annual
router.get('/reports/annual', principalController.getAnnualReports);

// Submit Report to Woreda
// PUT /api/principal/reports/annual/:id/submit
router.put('/reports/annual/:id/submit', V.submitReportToWoreda, principalController.submitReportToWoreda);

// Get Compliance Reports
// GET /api/principal/reports/compliance
router.get('/reports/compliance', principalController.getComplianceReports);

// Get National Exam Reports
// GET /api/principal/reports/national-exams
router.get('/reports/national-exams', principalController.getNationalExamReports);

// ==================== AUDIT LOG ====================

// Get Full Audit Log
// GET /api/principal/audit-log
router.get('/audit-log', V.auditLogQuery, principalController.getAuditLog);

// ==================== EXTERNAL RELATIONS ====================

// Create School Event
// POST /api/principal/events
router.post('/events', V.createSchoolEvent, principalController.createSchoolEvent);

// Get School Events
// GET /api/principal/events
router.get('/events', principalController.getSchoolEvents);

// Create School Partnership
// POST /api/principal/partnerships
router.post('/partnerships', V.createPartnership, principalController.createSchoolPartnership);

// Get School Partnerships
// GET /api/principal/partnerships
router.get('/partnerships', principalController.getSchoolPartnerships);

module.exports = router;
