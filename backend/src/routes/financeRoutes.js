const express = require('express');
const financeController = require('../controllers/financeController');
const { authenticate, authorizeRoles, requirePermission } = require('../middleware/authMiddleware');
const { validate, intParams, requiredShortText, requiredLongText, dateField } = require('../middleware/apiValidation');

const router = express.Router();

router.use(authenticate, authorizeRoles('FINANCIAL_OFFICER', 'VP_ADMINISTRATION'));

router.get('/announcements', requirePermission('financial.manage'), financeController.getAnnouncements);
router.get('/budgets', requirePermission('financial.manage'), financeController.getBudgets);
router.get('/expenditures', requirePermission('financial.manage'), financeController.getExpenditures);

router.post('/expenditures',
  requirePermission('financial.manage'),
  validate({
    body: {
      fields: {
        budget_id: { type: 'integer', required: true, min: 1, label: 'budget' },
        category: requiredShortText(1, 50),
        description: requiredLongText(2000),
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        expenditure_date: dateField(true)
      }
    }
  }),
  financeController.createExpenditure);

router.get('/income', requirePermission('financial.manage'), financeController.getIncome);

router.post('/income',
  requirePermission('financial.manage'),
  validate({
    body: {
      fields: {
        income_source: requiredShortText(1, 50),
        amount: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'amount' },
        description: requiredLongText(2000),
        income_date: dateField(true)
      }
    }
  }),
  financeController.createIncome);

router.get('/purchase-requests', requirePermission('financial.manage'), financeController.getPurchaseRequests);

router.post('/purchase-requests',
  requirePermission('financial.manage'),
  validate({
    body: {
      fields: {
        item_name: requiredShortText(1, 200),
        quantity: { type: 'integer', required: true, min: 1, max: 1000000, label: 'quantity' },
        unit_cost: { type: 'number', required: true, min: 0.01, max: 1000000000, label: 'unit cost' },
        total_cost: { type: 'number', min: 0, max: 1000000000 },
        category: requiredShortText(1, 50),
        priority: { type: 'string', values: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], label: 'priority' },
        justification: requiredLongText(5000)
      }
    }
  }),
  financeController.createPurchaseRequest);

router.post('/purchase-requests/:id/approve',
  requirePermission('financial.approve'),
  validate(intParams('id')),
  financeController.approvePurchaseRequest);

router.post('/purchase-requests/:id/reject',
  requirePermission('financial.approve'),
  validate(intParams('id')),
  financeController.rejectPurchaseRequest);

module.exports = router;
