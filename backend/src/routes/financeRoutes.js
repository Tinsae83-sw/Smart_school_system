const express = require('express');
const financeController = require('../controllers/financeController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { validate, intParams, requiredShortText, requiredLongText, dateField } = require('../middleware/apiValidation');

const router = express.Router();

router.use(authenticate, authorizeRoles('FINANCIAL_OFFICER', 'VP_ADMINISTRATION', 'ADMIN', 'SUPER_ADMIN'));

router.get('/announcements', financeController.getAnnouncements);

router.get('/profile', financeController.getProfile);
router.put('/profile',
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
router.get('/budgets', financeController.getBudgets);
router.get('/expenditures', financeController.getExpenditures);

router.post('/expenditures',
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

router.get('/income', financeController.getIncome);

router.post('/income',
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

router.get('/purchase-requests', financeController.getPurchaseRequests);

router.post('/purchase-requests',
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
  validate(intParams('id')),
  financeController.approvePurchaseRequest);

router.post('/purchase-requests/:id/reject',
  validate(intParams('id')),
  financeController.rejectPurchaseRequest);

module.exports = router;
