const crypto = require('crypto');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { notifyFinanceOfficerOfPurchaseDecision } = require('../utils/notificationEvents');

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

exports.getBudgets = async (req, res) => {
  try {
    const budgets = await prisma.budget.findMany({
      orderBy: { academic_year: 'desc' },
    });
    res.json(budgets);
  } catch (error) {
    logError('Get finance budgets error:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
};

exports.getExpenditures = async (req, res) => {
  try {
    const expenditures = await prisma.expenditure.findMany({
      orderBy: { expenditure_date: 'desc' },
    });
    res.json(expenditures);
  } catch (error) {
    logError('Get finance expenditures error:', error);
    res.status(500).json({ error: 'Failed to fetch expenditures' });
  }
};

exports.createExpenditure = async (req, res) => {
  try {
    const { budget_id, category, description, amount, expenditure_date } = req.body;
    const parsedBudgetId = Number(budget_id);
    const parsedAmount = Number(amount);

    if (!Number.isInteger(parsedBudgetId) || parsedBudgetId <= 0 ||
      typeof category !== 'string' || !category.trim() ||
      typeof description !== 'string' || !description.trim() ||
      !Number.isFinite(parsedAmount) || parsedAmount <= 0 ||
      !isValidDate(expenditure_date)) {
      return res.status(400).json({ error: 'Valid budget, category, description, amount, and date are required' });
    }

    const budget = await prisma.budget.findUnique({
      where: { budget_id: parsedBudgetId },
      select: { budget_id: true, status: true },
    });
    if (!budget || budget.status !== 'ACTIVE') {
      return res.status(400).json({ error: 'An active budget is required for this expenditure' });
    }

    const expenditure = await prisma.expenditure.create({
      data: {
        budget_id: parsedBudgetId,
        category: category.trim(),
        description: description.trim(),
        amount: parsedAmount,
        expenditure_date: new Date(expenditure_date),
      },
    });
    res.status(201).json(expenditure);
  } catch (error) {
    logError('Create finance expenditure error:', error);
    res.status(500).json({ error: 'Failed to create expenditure' });
  }
};

exports.getIncome = async (req, res) => {
  try {
    const income = await prisma.incomeTransaction.findMany({
      orderBy: { income_date: 'desc' },
    });
    res.json(income);
  } catch (error) {
    logError('Get finance income error:', error);
    res.status(500).json({ error: 'Failed to fetch income' });
  }
};

exports.createIncome = async (req, res) => {
  try {
    const { income_source, amount, description, income_date } = req.body;
    const parsedAmount = Number(amount);
    if (typeof income_source !== 'string' || !income_source.trim() ||
      !Number.isFinite(parsedAmount) || parsedAmount <= 0 ||
      typeof description !== 'string' || !description.trim() ||
      !isValidDate(income_date)) {
      return res.status(400).json({ error: 'Valid source, description, amount, and date are required' });
    }

    const income = await prisma.incomeTransaction.create({
      data: {
        income_source: income_source.trim(),
        amount: parsedAmount,
        description: description.trim(),
        income_date: new Date(income_date),
        received_by: req.user.user_id,
      },
    });
    res.status(201).json(income);
  } catch (error) {
    logError('Create finance income error:', error);
    res.status(500).json({ error: 'Failed to create income record' });
  }
};

exports.getPurchaseRequests = async (req, res) => {
  try {
    const requests = await prisma.purchaseRequest.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        supplier: { select: { supplier_name: true } },
        requester: { select: { full_name: true } },
      },
    });
    res.json(requests);
  } catch (error) {
    logError('Get finance purchase requests error:', error);
    res.status(500).json({ error: 'Failed to fetch purchase requests' });
  }
};

exports.createPurchaseRequest = async (req, res) => {
  try {
    const { item_name, quantity, unit_cost, category, priority, justification } = req.body;
    const parsedQuantity = Number(quantity);
    const parsedUnitCost = Number(unit_cost);
    if (typeof item_name !== 'string' || !item_name.trim() ||
      !Number.isInteger(parsedQuantity) || parsedQuantity <= 0 ||
      !Number.isFinite(parsedUnitCost) || parsedUnitCost <= 0 ||
      typeof category !== 'string' || !category.trim() ||
      typeof justification !== 'string' || !justification.trim()) {
      return res.status(400).json({ error: 'Valid item, quantity, unit cost, category, and justification are required' });
    }

    const request = await prisma.purchaseRequest.create({
      data: {
        request_number: `PR-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        item_name: item_name.trim(),
        quantity: parsedQuantity,
        unit_cost: parsedUnitCost,
        total_cost: parsedQuantity * parsedUnitCost,
        category: category.trim(),
        priority: priority || 'MEDIUM',
        requested_by: req.user.user_id,
        justification: justification.trim(),
      },
    });
    res.status(201).json(request);
  } catch (error) {
    logError('Create finance purchase request error:', error);
    res.status(500).json({ error: 'Failed to create purchase request' });
  }
};

async function updatePurchaseRequestStatus(req, res, status) {
  try {
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      return res.status(400).json({ error: 'Invalid purchase request ID' });
    }

    const result = await prisma.purchaseRequest.updateMany({
      where: { request_id: requestId, status: 'PENDING' },
      data: status === 'APPROVED'
        ? { status, approved_by: req.user.user_id, approved_at: new Date() }
        : { status },
    });
    if (result.count === 0) {
      return res.status(404).json({ error: 'Pending purchase request not found' });
    }

    const request = await prisma.purchaseRequest.findUnique({ where: { request_id: requestId } });
    await notifyFinanceOfficerOfPurchaseDecision(prisma, req.app.get('io'), request);
    res.json(request);
  } catch (error) {
    logError(`Update finance purchase request status error:`, error);
    res.status(500).json({ error: 'Failed to update purchase request' });
  }
}

exports.approvePurchaseRequest = (req, res) => updatePurchaseRequestStatus(req, res, 'APPROVED');
exports.rejectPurchaseRequest = (req, res) => updatePurchaseRequestStatus(req, res, 'REJECTED');

/**
 * Get School Announcements & Urgent Alerts targeted at staff
 * GET /api/finance/announcements
 */
exports.getAnnouncements = async (req, res) => {
  try {
    const now = new Date();
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expire_date: null }, { expire_date: { gte: now } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expires_at: null }, { expires_at: { gte: now } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const creatorIds = [...new Set([
      ...announcements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...announcements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        content: a.content,
        kind: 'ANNOUNCEMENT',
        announcement_type: a.announcement_type,
        is_urgent: a.is_urgent,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.publish_date || a.created_at
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        kind: 'URGENT_ALERT',
        alert_type: a.alert_type,
        severity: a.severity,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.sent_at
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Get finance announcements error:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        phone_number: true,
        profile_picture_url: true,
        role: true,
        preferred_language: true,
        created_at: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    logError('Get finance profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { full_name, email, phone_number } = req.body;

    let updated;
    try {
      updated = await prisma.user.update({
        where: { user_id: req.user.user_id },
        data: {
          ...(full_name !== undefined && { full_name: full_name.trim() }),
          ...(email !== undefined && { email: email.trim().toLowerCase() }),
          ...(phone_number !== undefined && { phone_number: phone_number.trim() || null })
        },
        select: {
          user_id: true,
          full_name: true,
          email: true,
          phone_number: true,
          profile_picture_url: true,
          role: true,
          preferred_language: true
        }
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        return res.status(409).json({ error: 'That email or phone number is already in use by another account' });
      }
      throw err;
    }

    res.json(updated);
  } catch (error) {
    logError('Update finance profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};
