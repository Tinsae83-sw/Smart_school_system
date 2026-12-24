const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { notifyFinanceOfficerOfPurchaseDecision } = require('../../utils/notificationEvents');


// Budget
exports.getBudgets = async (req, res) => {
  try {
    const budgets = await prisma.budget.findMany({
      orderBy: { academic_year: 'desc' },
    });
    res.json(budgets);
  } catch (error) {
    logError('Get budgets error:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
};


// Expenditures
exports.getExpenditures = async (req, res) => {
  try {
    const expenditures = await prisma.expenditure.findMany({
      orderBy: { expenditure_date: 'desc' },
    });
    res.json(expenditures);
  } catch (error) {
    logError('Get expenditures error:', error);
    res.status(500).json({ error: 'Failed to fetch expenditures' });
  }
};


exports.createExpenditure = async (req, res) => {
  try {
    const expenditure = await prisma.expenditure.create({
      data: req.body,
    });
    res.status(201).json(expenditure);
  } catch (error) {
    logError('Create expenditure error:', error);
    res.status(500).json({ error: 'Failed to create expenditure' });
  }
};


// Income
exports.getIncome = async (req, res) => {
  try {
    const income = await prisma.incomeTransaction.findMany({
      orderBy: { income_date: 'desc' },
    });
    res.json(income);
  } catch (error) {
    logError('Get income error:', error);
    res.status(500).json({ error: 'Failed to fetch income' });
  }
};


exports.createIncome = async (req, res) => {
  try {
    const income = await prisma.incomeTransaction.create({
      data: req.body,
    });
    res.status(201).json(income);
  } catch (error) {
    logError('Create income error:', error);
    res.status(500).json({ error: 'Failed to create income' });
  }
};


// Purchase Requests
exports.getPurchaseRequests = async (req, res) => {
  try {
    const requests = await prisma.purchaseRequest.findMany({
      include: {
        supplier: {
          select: { supplier_name: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = requests.map(r => ({
      ...r,
      requested_by: r.requested_by ? `User ${r.requested_by}` : 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get purchase requests error:', error);
    res.status(500).json({ error: 'Failed to fetch purchase requests' });
  }
};


exports.createPurchaseRequest = async (req, res) => {
  try {
    const request = await prisma.purchaseRequest.create({
      data: {
        ...req.body,
        request_number: `PR-${Date.now()}`,
        requested_by: req.user?.id || 1,
      },
    });
    res.status(201).json(request);
  } catch (error) {
    logError('Create purchase request error:', error);
    res.status(500).json({ error: 'Failed to create purchase request' });
  }
};


exports.approvePurchaseRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const request = await prisma.purchaseRequest.update({
      where: { request_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1, approved_at: new Date() },
    });
    await notifyFinanceOfficerOfPurchaseDecision(prisma, req.app.get('io'), request);
    res.json(request);
  } catch (error) {
    logError('Approve purchase request error:', error);
    res.status(500).json({ error: 'Failed to approve purchase request' });
  }
};


exports.rejectPurchaseRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const request = await prisma.purchaseRequest.update({
      where: { request_id: parseInt(id) },
      data: { status: 'REJECTED' },
    });
    await notifyFinanceOfficerOfPurchaseDecision(prisma, req.app.get('io'), request);
    res.json(request);
  } catch (error) {
    logError('Reject purchase request error:', error);
    res.status(500).json({ error: 'Failed to reject purchase request' });
  }
};
