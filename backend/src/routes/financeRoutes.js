const express = require('express');
const financeController = require('../controllers/financeController');
const financeModule = require('../controllers/financeModule');
const { authenticate, authorizeRoles, rejectIdentityFieldChanges } = require('../middleware/authMiddleware');
const { validate, intParams, requiredShortText, requiredLongText, dateField } = require('../middleware/apiValidation');

const router = express.Router();

router.use(authenticate);

// Role groups
const staffRoles = authorizeRoles('FINANCIAL_OFFICER', 'VP_ADMINISTRATION', 'ADMIN');
const financeOfficer = authorizeRoles('FINANCIAL_OFFICER', 'ADMIN');
const approver = authorizeRoles('PRINCIPAL');

// Shared read endpoints (all finance staff)
router.get('/announcements', staffRoles, financeController.getAnnouncements);
router.get('/profile', staffRoles, financeController.getProfile);
router.put('/profile', staffRoles, rejectIdentityFieldChanges,
  validate({
    body: {
      fields: {
        full_name: requiredShortText(3, 100),
        email: { type: 'email', maxLength: 100 },
        phone_number: { type: 'string', maxLength: 30 }
      }
    }
  }),
  financeController.updateProfile);

// Budgets & expenditures (legacy views + Module J lists)
router.get('/budgets', staffRoles, financeController.getBudgets);
router.get('/budget-overview', staffRoles, financeModule.getBudgetOverview);
router.get('/my-budget', staffRoles, financeModule.getMyDepartmentBudget);
router.get('/expenditures', staffRoles, financeModule.listExpenditures);

router.post('/expenditures', financeOfficer,
  validate({
    body: {
      fields: {
        budget_id: { type: 'integer', min: 1 },
        category: requiredShortText(1, 50),
        category_id: { type: 'integer', min: 1 },
        department: { type: 'string', maxLength: 100 },
        department_id: { type: 'integer', min: 1 },
        description: requiredLongText(2000),
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        expenditure_date: dateField(true),
        transaction_reference: { type: 'string', maxLength: 100 },
        payment_method: { type: 'string', maxLength: 50 },
      }
    }
  }),
  financeModule.createExpenditure);

// Income (UC-47)
router.get('/income', staffRoles, financeModule.listIncome);
router.post('/income', financeOfficer,
  validate({
    body: {
      fields: {
        income_source: requiredShortText(1, 50),
        category_id: { type: 'integer', min: 1 },
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        description: requiredLongText(2000),
        income_date: dateField(true),
        reference: { type: 'string', maxLength: 100 },
        payment_method: { type: 'string', maxLength: 50 },
        payer: { type: 'string', maxLength: 200 },
        budget_id: { type: 'integer', min: 1 },
      }
    }
  }),
  financeModule.createIncome);

// Financial categories
router.get('/categories', staffRoles, financeModule.listCategories);
router.post('/categories', financeOfficer,
  validate({
    body: {
      fields: {
        name: requiredShortText(1, 100),
        type: { type: 'string', required: true, values: ['INCOME', 'EXPENDITURE'], label: 'type' },
        description: { type: 'string', maxLength: 500 },
      }
    }
  }),
  financeModule.createCategory);

// Budget availability check (UC-112)
router.get('/budget-availability', staffRoles, financeModule.checkBudgetAvailability);

// Purchase requests (UC-111 create/list shared; UC-84 review is Principal-only;
// UC-83 processing is Financial Officer only)
router.get('/purchase-requests', staffRoles, financeModule.listPurchaseRequests);

router.post('/purchase-requests', staffRoles,
  validate({
    body: {
      fields: {
        item_name: { type: 'string', maxLength: 200 },
        items: { type: 'array' },
        quantity: { type: 'integer', min: 1, max: 1000000 },
        unit_cost: { type: 'number', min: 0, max: 1000000000 },
        unit_price: { type: 'number', min: 0, max: 1000000000 },
        total_cost: { type: 'number', min: 0, max: 1000000000 },
        category: requiredShortText(1, 50),
        priority: { type: 'string', values: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], label: 'priority' },
        justification: requiredLongText(5000),
        description: { type: 'string', maxLength: 2000 },
        required_date: dateField(false),
        department_id: { type: 'integer', min: 1 },
        department_name: { type: 'string', maxLength: 100 },
      }
    }
  }),
  financeModule.createPurchaseRequest);

// Principal approval endpoints (delegated to Module J review logic)
const approveAsPrincipal = (req, res) => {
  req.body = { ...(req.body || {}), decision: 'APPROVED' };
  return financeModule.reviewPurchaseRequest(req, res);
};
const rejectAsPrincipal = (req, res) => {
  req.body = { ...(req.body || {}), decision: 'REJECTED', comments: req.body?.reason || req.body?.comments };
  return financeModule.reviewPurchaseRequest(req, res);
};

router.post('/purchase-requests/:id/approve', approver, validate(intParams('id')), approveAsPrincipal);
router.post('/purchase-requests/:id/reject', approver, validate(intParams('id')), rejectAsPrincipal);

// Financial Officer purchase processing (UC-83)
router.post('/purchase-requests/:id/process', financeOfficer, validate(intParams('id')),
  validate({
    body: {
      fields: {
        supplier_id: { type: 'integer', min: 1 },
        supplier_name: { type: 'string', maxLength: 200 },
        purchase_reference: requiredShortText(1, 100),
        actual_cost: { type: 'number', required: true, min: 0, max: 1000000000, label: 'actual cost' },
        receipt_url: { type: 'string', maxLength: 500 },
        notes: { type: 'string', maxLength: 2000 },
      }
    }
  }),
  financeModule.processPurchaseRequest);

// Fee structures & invoices (UC-108)
router.get('/fee-structures', staffRoles, financeModule.listFeeStructures);
router.post('/fee-structures', financeOfficer,
  validate({
    body: {
      fields: {
        name: requiredShortText(1, 150),
        fee_type: { type: 'string', required: true, values: ['TUITION', 'LAB', 'LIBRARY', 'EXTRACURRICULAR', 'TRANSPORT', 'BOARDING', 'OTHER'], label: 'fee type' },
        grade_level: { type: 'integer', required: true, min: 0, max: 12, label: 'grade level' },
        academic_year: { type: 'string', maxLength: 20 },
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        currency: { type: 'string', maxLength: 3 },
        description: { type: 'string', maxLength: 2000 },
        is_active: { type: 'boolean' },
      }
    }
  }),
  financeModule.createFeeStructure);
router.put('/fee-structures/:id', financeOfficer, validate(intParams('id')), financeModule.updateFeeStructure);

router.get('/invoices', staffRoles, financeModule.listInvoices);
router.post('/invoices', financeOfficer,
  validate({
    body: {
      fields: {
        student_id: { type: 'integer', required: true, min: 1, label: 'student' },
        academic_year: { type: 'string', maxLength: 20 },
        fee_structure_id: { type: 'integer', min: 1 },
        description: { type: 'string', maxLength: 2000 },
        total_amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'total amount' },
        due_date: dateField(false),
      }
    }
  }),
  financeModule.createInvoice);
router.post('/invoices/generate', financeOfficer,
  validate({
    body: {
      fields: {
        academic_year: { type: 'string', maxLength: 20 },
        grade_level: { type: 'integer', min: 0, max: 12 },
        fee_structure_ids: { type: 'array' },
        due_date: dateField(false),
      }
    }
  }),
  financeModule.generateInvoices);
router.post('/invoices/:id/payments', financeOfficer, validate(intParams('id')),
  validate({
    body: {
      fields: {
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        payment_method: { type: 'string', maxLength: 50 },
        reference: { type: 'string', maxLength: 100 },
        paid_at: dateField(false),
      }
    }
  }),
  financeModule.recordInvoicePayment);

// Reports & reconciliation (UC-110)
router.get('/reports/summary', staffRoles, financeModule.getFinancialSummaryReport);
router.get('/reports/export', staffRoles, financeModule.exportReport);
router.post('/reconciliations/run', financeOfficer,
  validate({
    body: {
      fields: {
        period_start: dateField(true),
        period_end: dateField(true),
        title: { type: 'string', maxLength: 200 },
      }
    }
  }),
  financeModule.runReconciliation);
router.get('/reconciliations', staffRoles, financeModule.listReconciliations);
router.get('/audit-log', staffRoles, financeModule.listAuditLog);

module.exports = router;
