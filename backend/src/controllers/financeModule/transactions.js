const {
  prisma,
  MONEY,
  isValidDate,
  parseId,
  recordFinanceAudit,
  findApprovedDepartmentBudget,
  lockDepartmentBudget,
  currentAcademicYear,
} = require('./shared');
const { logError } = require('../../utils/safeLog');

const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CHEQUE', 'CARD', 'OTHER'];

// ==================== FINANCIAL CATEGORIES ====================

async function listCategories(req, res) {
  try {
    const type = req.query.type ? String(req.query.type).toUpperCase() : null;
    const categories = await prisma.financialCategory.findMany({
      where: { ...(type ? { type } : {}), is_active: true },
      orderBy: { name: 'asc' },
    });
    res.json(categories);
  } catch (error) {
    logError('List financial categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
}

async function createCategory(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can manage categories' });
    }
    const { name, type, description } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanType = String(type || '').toUpperCase();
    if (!cleanName || cleanName.length > 100) return res.status(400).json({ error: 'A category name is required' });
    if (!['INCOME', 'EXPENDITURE'].includes(cleanType)) return res.status(400).json({ error: 'Type must be INCOME or EXPENDITURE' });

    const existing = await prisma.financialCategory.findFirst({
      where: { name: { equals: cleanName, mode: 'insensitive' }, type: cleanType },
    });
    if (existing) return res.status(409).json({ error: 'Category already exists' });

    const category = await prisma.financialCategory.create({
      data: { name: cleanName, type: cleanType, description: typeof description === 'string' ? description.trim() || null : null },
    });
    res.status(201).json(category);
  } catch (error) {
    logError('Create financial category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
}

// ==================== UC-47: RECORD INCOME ====================

async function listIncome(req, res) {
  try {
    const { date_from, date_to, category_id, income_source } = req.query;
    const where = {};
    if (date_from && isValidDate(date_from)) where.income_date = { ...(where.income_date || {}), gte: new Date(date_from) };
    if (date_to && isValidDate(date_to)) where.income_date = { ...(where.income_date || {}), lte: new Date(date_to) };
    if (parseId(category_id)) where.category_id = parseId(category_id);
    if (income_source) where.income_source = { equals: String(income_source), mode: 'insensitive' };

    const income = await prisma.incomeTransaction.findMany({
      where,
      include: { category_ref: { select: { category_id: true, name: true, type: true } } },
      orderBy: { income_date: 'desc' },
      take: 500,
    });
    res.json(income.map((i) => ({ ...i, amount: Number(i.amount) })));
  } catch (error) {
    logError('List income error:', error);
    res.status(500).json({ error: 'Failed to fetch income' });
  }
}

async function createIncome(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can record income' });
    }
    const body = req.body || {};
    const amount = Number(body.amount);
    const incomeSource = typeof body.income_source === 'string' ? body.income_source.trim().toUpperCase() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const reference = typeof body.reference === 'string' ? body.reference.trim() : null;
    const paymentMethod = typeof body.payment_method === 'string' ? body.payment_method.trim().toUpperCase() : null;

    if (!incomeSource || incomeSource.length > 50) return res.status(400).json({ error: 'A valid income source is required' });
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
    if (!description) return res.status(400).json({ error: 'A description is required' });
    if (!isValidDate(body.income_date)) return res.status(400).json({ error: 'A valid income date is required' });
    if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ error: `Invalid payment method. Allowed: ${PAYMENT_METHODS.join(', ')}` });
    }

    // Prevent duplicate transaction references.
    if (reference) {
      const dup = await prisma.incomeTransaction.findFirst({ where: { reference } });
      if (dup) return res.status(409).json({ error: 'This transaction reference already exists' });
    }

    const categoryId = parseId(body.category_id);
    if (categoryId) {
      const cat = await prisma.financialCategory.findUnique({ where: { category_id: categoryId } });
      if (!cat || cat.type !== 'INCOME' || !cat.is_active) {
        return res.status(400).json({ error: 'Invalid income category' });
      }
    }

    const income = await prisma.incomeTransaction.create({
      data: {
        income_source: incomeSource,
        amount: MONEY(amount),
        description,
        income_date: new Date(body.income_date),
        received_by: req.user.user_id,
        reference,
        payment_method: paymentMethod,
        payer: typeof body.payer === 'string' ? body.payer.trim().slice(0, 200) || null : null,
        category_id: categoryId,
        budget_id: parseId(body.budget_id),
      },
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'INCOME_RECORDED',
      entityType: 'INCOME_TRANSACTION',
      entityId: income.income_id,
      details: { amount: Number(income.amount), income_source: income.income_source, reference },
      ip: req.ip,
    });

    res.status(201).json({ ...income, amount: Number(income.amount) });
  } catch (error) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ error: 'Duplicate transaction reference' });
    }
    logError('Create income error:', error);
    res.status(500).json({ error: 'Failed to record income' });
  }
}

// ==================== UC-86: RECORD EXPENDITURE ====================

async function listExpenditures(req, res) {
  try {
    const { date_from, date_to, category, department_id, status } = req.query;
    const where = {};
    if (date_from && isValidDate(date_from)) where.expenditure_date = { ...(where.expenditure_date || {}), gte: new Date(date_from) };
    if (date_to && isValidDate(date_to)) where.expenditure_date = { ...(where.expenditure_date || {}), lte: new Date(date_to) };
    if (category) where.category = { equals: String(category), mode: 'insensitive' };
    if (status) where.status = String(status).toUpperCase();
    if (parseId(department_id)) {
      // match expenditures recorded against that department's budgets
      const dbs = await prisma.departmentBudget.findMany({
        where: { department_id: parseId(department_id) },
        select: { department_budget_id: true },
      });
      where.department_budget_id = { in: dbs.map((d) => d.department_budget_id) };
    }

    const expenditures = await prisma.expenditure.findMany({
      where,
      include: {
        category_ref: { select: { category_id: true, name: true, type: true } },
        department_budget: { select: { department_budget_id: true, department_name: true } },
      },
      orderBy: { expenditure_date: 'desc' },
      take: 500,
    });
    res.json(expenditures.map((e) => ({ ...e, amount: Number(e.amount) })));
  } catch (error) {
    logError('List expenditures error:', error);
    res.status(500).json({ error: 'Failed to fetch expenditures' });
  }
}

/**
 * Record an expenditure. Budget-controlled: validates and decrements the
 * departmental budget inside a transaction with a row lock (UC-112).
 * POST /api/.../expenditures
 */
async function createExpenditure(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can record expenditures' });
    }
    const body = req.body || {};
    const amount = Number(body.amount);
    const category = typeof body.category === 'string' ? body.category.trim().toUpperCase() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const reference = typeof body.transaction_reference === 'string' ? body.transaction_reference.trim() : null;
    const paymentMethod = typeof body.payment_method === 'string' ? body.payment_method.trim().toUpperCase() : null;
    const departmentId = parseId(body.department_id);
    const budgetId = parseId(body.budget_id);

    if (!category || category.length > 50) return res.status(400).json({ error: 'A valid category is required' });
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
    if (!description) return res.status(400).json({ error: 'A description is required' });
    if (!isValidDate(body.expenditure_date)) return res.status(400).json({ error: 'A valid expenditure date is required' });
    if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ error: `Invalid payment method. Allowed: ${PAYMENT_METHODS.join(', ')}` });
    }

    if (reference) {
      const dup = await prisma.expenditure.findFirst({ where: { transaction_reference: reference } });
      if (dup) return res.status(409).json({ error: 'This transaction reference already exists' });
    }

    const categoryId = parseId(body.category_id);
    if (categoryId) {
      const cat = await prisma.financialCategory.findUnique({ where: { category_id: categoryId } });
      if (!cat || cat.type !== 'EXPENDITURE' || !cat.is_active) {
        return res.status(400).json({ error: 'Invalid expenditure category' });
      }
    }

    const spend = MONEY(amount);
    const year = currentAcademicYear();

    // Resolve the departmental budget row when a department is specified.
    let departmentBudget = null;
    if (departmentId) {
      const found = await findApprovedDepartmentBudget(departmentId, year);
      departmentBudget = found.departmentBudget;
      if (!departmentBudget) {
        return res.status(400).json({
          error: 'No approved departmental budget found for this academic year',
          academic_year: year,
        });
      }
    }

    // Legacy Budget row must exist for expenditures linked to it.
    let legacyBudgetId = budgetId;
    if (!legacyBudgetId) {
      const legacy = await prisma.budget.findFirst({ where: { academic_year: year, status: 'ACTIVE' } });
      legacyBudgetId = legacy ? legacy.budget_id : null;
    }
    if (!legacyBudgetId) {
      const anyBudget = await prisma.budget.findFirst({ orderBy: { created_at: 'desc' } });
      if (!anyBudget) return res.status(400).json({ error: 'No budget exists to record this expenditure against' });
      legacyBudgetId = anyBudget.budget_id;
    }

    const expenditure = await prisma.$transaction(async (tx) => {
      if (departmentBudget) {
        const locked = await lockDepartmentBudget(tx, departmentBudget.department_budget_id);
        if (!locked) throw Object.assign(new Error('Department budget not found'), { statusCode: 400 });
        if (spend > locked.remaining) {
          throw Object.assign(
            new Error(`Insufficient budget: available ${locked.remaining}, required ${spend}`),
            { statusCode: 400 }
          );
        }
        await tx.departmentBudget.update({
          where: { department_budget_id: departmentBudget.department_budget_id },
          data: { spent_amount: MONEY(locked.spent + spend) },
        });
      }

      const exp = await tx.expenditure.create({
        data: {
          budget_id: legacyBudgetId,
          category,
          description,
          amount: spend,
          expenditure_date: new Date(body.expenditure_date),
          status: 'APPROVED',
          approved_by: req.user.user_id,
          department: departmentBudget ? departmentBudget.department_name : (typeof body.department === 'string' ? body.department.trim().slice(0, 100) : null),
          department_budget_id: departmentBudget ? departmentBudget.department_budget_id : null,
          category_id: categoryId,
          transaction_reference: reference,
          payment_method: paymentMethod,
          recorded_by: req.user.user_id,
        },
      });

      // Keep legacy Budget totals in sync.
      const legacyBudget = await tx.budget.findUnique({ where: { budget_id: legacyBudgetId } });
      if (legacyBudget && departmentBudget) {
        const newSpent = MONEY(Number(legacyBudget.spent_amount) + spend);
        await tx.budget.update({
          where: { budget_id: legacyBudgetId },
          data: { spent_amount: newSpent, remaining_amount: MONEY(Number(legacyBudget.total_amount) - newSpent) },
        });
      }

      return exp;
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'EXPENDITURE_RECORDED',
      entityType: 'EXPENDITURE',
      entityId: expenditure.expenditure_id,
      details: { amount: spend, category, department_id: departmentId, reference },
      ip: req.ip,
    });

    res.status(201).json({ ...expenditure, amount: Number(expenditure.amount) });
  } catch (error) {
    if (error.statusCode === 400) return res.status(400).json({ error: error.message });
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Duplicate transaction reference' });
    logError('Create expenditure error:', error);
    res.status(500).json({ error: 'Failed to record expenditure' });
  }
}

module.exports = {
  listCategories,
  createCategory,
  listIncome,
  createIncome,
  listExpenditures,
  createExpenditure,
};
