const {
  prisma,
  MONEY,
  parseId,
  recordFinanceAudit,
  resolveRequestDepartment,
  findApprovedDepartmentBudget,
  notifyRoles,
  currentAcademicYear,
} = require('./shared');
const { logError } = require('../../utils/safeLog');

const BUDGET_CATEGORIES = [
  'SALARIES', 'MATERIALS', 'INFRASTRUCTURE', 'MAINTENANCE', 'EXTRACURRICULAR',
  'EQUIPMENT', 'UTILITIES', 'TRANSPORT', 'FOOD', 'OTHER',
];

function serializeBudget(budget) {
  if (!budget) return null;
  return {
    ...budget,
    total_requested: Number(budget.total_requested),
    total_approved: budget.total_approved == null ? null : Number(budget.total_approved),
    items: (budget.items || []).map((item) => ({
      ...item,
      requested_amount: Number(item.requested_amount),
      approved_amount: item.approved_amount == null ? null : Number(item.approved_amount),
    })),
    department_budgets: (budget.department_budgets || []).map((db) => ({
      ...db,
      allocated_amount: Number(db.allocated_amount),
      spent_amount: Number(db.spent_amount),
      remaining_amount: MONEY(Number(db.allocated_amount) - Number(db.spent_amount)),
    })),
  };
}

// ==================== UC-70: PROPOSE ANNUAL BUDGET ====================

/**
 * List budget proposals visible to the caller.
 * DEPARTMENT_HEAD sees own department proposals; others see all.
 * GET /api/.../budget-proposals
 */
async function listBudgetProposals(req, res) {
  try {
    const { status, academic_year } = req.query;
    const where = {};
    if (status) where.status = String(status).toUpperCase();
    if (academic_year) where.academic_year = String(academic_year);

    if (req.user.role === 'DEPARTMENT_HEAD') {
      const { department } = await resolveRequestDepartment(req);
      where.department_id = department ? department.department_id : -1;
      where.proposed_by = req.user.user_id;
    }

    const proposals = await prisma.annualBudget.findMany({
      where,
      include: {
        items: { orderBy: { budget_item_id: 'asc' } },
        proposer: { select: { user_id: true, full_name: true } },
        department: { select: { department_id: true, name: true, code: true } },
        department_budgets: true,
      },
      orderBy: { created_at: 'desc' },
    });

    res.json(proposals.map(serializeBudget));
  } catch (error) {
    logError('List budget proposals error:', error);
    res.status(500).json({ error: 'Failed to fetch budget proposals' });
  }
}

/**
 * Create or update a draft budget proposal with line items.
 * POST /api/.../budget-proposals
 * Body: { title, academic_year, department_id?, items: [{category, description, requested_amount}] }
 */
async function createBudgetProposal(req, res) {
  try {
    const { title, academic_year, items } = req.body || {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanYear = typeof academic_year === 'string' ? academic_year.trim() : currentAcademicYear();

    if (!cleanTitle || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'A budget title (max 200 chars) is required' });
    }
    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'A valid academic year is required' });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({ error: 'At least one budget item is required' });
    }

    const { department } = await resolveRequestDepartment(req, req.body.department_id);
    if (req.user.role === 'DEPARTMENT_HEAD' && !department) {
      return res.status(400).json({ error: 'Your account is not linked to a department' });
    }

    let total = 0;
    const normalizedItems = [];
    for (const item of items) {
      const category = String(item?.category || '').trim().toUpperCase();
      const amount = Number(item?.requested_amount);
      const description = typeof item?.description === 'string' ? item.description.trim() : '';
      if (!BUDGET_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `Invalid budget category "${category}"` });
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'Each budget item must have a positive requested amount' });
      }
      total = MONEY(total + amount);
      normalizedItems.push({
        category,
        description: description || null,
        requested_amount: amount,
        status: 'PENDING',
      });
    }

    const proposal = await prisma.$transaction(async (tx) => {
      const created = await tx.annualBudget.create({
        data: {
          title: cleanTitle,
          academic_year: cleanYear,
          status: 'DRAFT',
          proposed_by: req.user.user_id,
          department_id: department ? department.department_id : null,
          total_requested: total,
          items: { create: normalizedItems },
        },
        include: { items: true, department: true },
      });
      return created;
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'BUDGET_PROPOSAL_DRAFT',
      entityType: 'ANNUAL_BUDGET',
      entityId: proposal.annual_budget_id,
      details: { title: cleanTitle, academic_year: cleanYear, total_requested: total },
      ip: req.ip,
    });

    res.status(201).json(serializeBudget(proposal));
  } catch (error) {
    logError('Create budget proposal error:', error);
    res.status(500).json({ error: 'Failed to create budget proposal' });
  }
}

/**
 * Update a draft proposal (owner only, DRAFT status only).
 * PUT /api/.../budget-proposals/:id
 */
async function updateBudgetProposal(req, res) {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid proposal ID' });

    const existing = await prisma.annualBudget.findUnique({ where: { annual_budget_id: id }, include: { items: true } });
    if (!existing) return res.status(404).json({ error: 'Budget proposal not found' });
    if (existing.status !== 'DRAFT' && existing.status !== 'REVISION_REQUESTED') {
      return res.status(400).json({ error: `Proposal cannot be edited while ${existing.status}` });
    }
    if (req.user.role === 'DEPARTMENT_HEAD' && existing.proposed_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only edit your own proposals' });
    }

    const { title, items } = req.body || {};
    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 200) : existing.title;

    let normalizedItems = null;
    let total = Number(existing.total_requested);
    if (Array.isArray(items) && items.length > 0) {
      if (items.length > 100) return res.status(400).json({ error: 'Too many budget items' });
      total = 0;
      normalizedItems = [];
      for (const item of items) {
        const category = String(item?.category || '').trim().toUpperCase();
        const amount = Number(item?.requested_amount);
        if (!BUDGET_CATEGORIES.includes(category) || !Number.isFinite(amount) || amount <= 0) {
          return res.status(400).json({ error: 'Each budget item needs a valid category and positive amount' });
        }
        total = MONEY(total + amount);
        normalizedItems.push({
          category,
          description: typeof item?.description === 'string' ? item.description.trim() || null : null,
          requested_amount: amount,
          status: 'PENDING',
        });
      }
    }

    const proposal = await prisma.$transaction(async (tx) => {
      if (normalizedItems) {
        await tx.budgetItem.deleteMany({ where: { annual_budget_id: id } });
        await tx.budgetItem.createMany({
          data: normalizedItems.map((i) => ({ ...i, annual_budget_id: id })),
        });
      }
      return tx.annualBudget.update({
        where: { annual_budget_id: id },
        data: { title: cleanTitle, total_requested: total, status: 'DRAFT' },
        include: { items: true, department: true },
      });
    });

    res.json(serializeBudget(proposal));
  } catch (error) {
    logError('Update budget proposal error:', error);
    res.status(500).json({ error: 'Failed to update budget proposal' });
  }
}

/**
 * Submit a draft proposal for approval (UC-70).
 * POST /api/.../budget-proposals/:id/submit
 */
async function submitBudgetProposal(req, res) {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid proposal ID' });

    const existing = await prisma.annualBudget.findUnique({ where: { annual_budget_id: id }, include: { items: true } });
    if (!existing) return res.status(404).json({ error: 'Budget proposal not found' });
    if (existing.proposed_by !== req.user.user_id && req.user.role !== 'PRINCIPAL' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the proposer can submit this proposal' });
    }
    if (!['DRAFT', 'REVISION_REQUESTED'].includes(existing.status)) {
      return res.status(400).json({ error: `Proposal is already ${existing.status}` });
    }
    if (!existing.items || existing.items.length === 0) {
      return res.status(400).json({ error: 'Cannot submit a proposal without budget items' });
    }

    const proposal = await prisma.annualBudget.update({
      where: { annual_budget_id: id },
      data: { status: 'SUBMITTED', submitted_at: new Date() },
      include: { items: true, department: true, proposer: { select: { full_name: true } } },
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'BUDGET_PROPOSAL_SUBMITTED',
      entityType: 'ANNUAL_BUDGET',
      entityId: id,
      details: { title: proposal.title, academic_year: proposal.academic_year, total_requested: Number(proposal.total_requested) },
      ip: req.ip,
    });

    await notifyRoles(prisma, req.app.get('io'), ['PRINCIPAL'], {
      type: 'SYSTEM',
      title: 'Budget proposal submitted',
      content: `${proposal.proposer?.full_name || 'A department'} submitted budget proposal "${proposal.title}" for ${proposal.academic_year}.`,
      metadata: { kind: 'BUDGET_PROPOSAL', annual_budget_id: id },
    });

    res.json(serializeBudget(proposal));
  } catch (error) {
    logError('Submit budget proposal error:', error);
    res.status(500).json({ error: 'Failed to submit budget proposal' });
  }
}

// ==================== UC-71: APPROVE & SET ANNUAL BUDGET ====================

/**
 * Principal reviews a submitted proposal: approve / reject / request revision.
 * POST /api/.../budget-proposals/:id/review
 * Body: { decision: 'APPROVED'|'REJECTED'|'REVISION_REQUESTED', comments?, approved_items?: [{budget_item_id, approved_amount}] }
 */
async function reviewBudgetProposal(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') {
      return res.status(403).json({ error: 'Only the Principal can approve annual budgets' });
    }
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid proposal ID' });

    const { decision, comments } = req.body || {};
    const cleanDecision = String(decision || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'REVISION_REQUESTED'].includes(cleanDecision)) {
      return res.status(400).json({ error: 'Decision must be APPROVED, REJECTED or REVISION_REQUESTED' });
    }
    const cleanComments = typeof comments === 'string' ? comments.trim() : '';
    if ((cleanDecision === 'REJECTED' || cleanDecision === 'REVISION_REQUESTED') && cleanComments.length < 3) {
      return res.status(400).json({ error: 'A comment is required when rejecting or requesting revisions' });
    }

    const existing = await prisma.annualBudget.findUnique({
      where: { annual_budget_id: id },
      include: { items: true },
    });
    if (!existing) return res.status(404).json({ error: 'Budget proposal not found' });
    if (existing.status !== 'SUBMITTED') {
      return res.status(400).json({ error: `Only SUBMITTED proposals can be reviewed (current: ${existing.status})` });
    }
    if (existing.proposed_by === req.user.user_id) {
      return res.status(403).json({ error: 'The proposer cannot approve their own budget' });
    }

    const result = await prisma.$transaction(async (tx) => {
      let totalApproved = null;

      if (cleanDecision === 'APPROVED') {
        // Determine approved amount per item: explicit map or full requested amount.
        const approvedMap = new Map();
        if (Array.isArray(req.body.approved_items)) {
          for (const ai of req.body.approved_items) {
            const itemId = parseId(ai?.budget_item_id);
            const amt = Number(ai?.approved_amount);
            if (itemId && Number.isFinite(amt) && amt >= 0) approvedMap.set(itemId, MONEY(amt));
          }
        }
        totalApproved = 0;
        for (const item of existing.items) {
          const approvedAmount = approvedMap.has(item.budget_item_id)
            ? approvedMap.get(item.budget_item_id)
            : MONEY(Number(item.requested_amount));
          await tx.budgetItem.update({
            where: { budget_item_id: item.budget_item_id },
            data: { approved_amount: approvedAmount, status: approvedAmount > 0 ? 'APPROVED' : 'REJECTED' },
          });
          totalApproved = MONEY(totalApproved + approvedAmount);
        }

        // Create department budget allocation rows for approved proposals.
        if (existing.department_id) {
          const dept = await tx.department.findUnique({ where: { department_id: existing.department_id } });
          if (dept) {
            await tx.departmentBudget.upsert({
              where: {
                annual_budget_id_department_id: {
                  annual_budget_id: existing.annual_budget_id,
                  department_id: existing.department_id,
                },
              },
              create: {
                annual_budget_id: existing.annual_budget_id,
                department_id: existing.department_id,
                department_name: dept.name,
                allocated_amount: totalApproved,
                spent_amount: 0,
              },
              update: { allocated_amount: totalApproved, department_name: dept.name },
            });
          }
        }

        // Ensure legacy Budget row exists for the school-wide view.
        const yearBudget = await tx.budget.findFirst({ where: { academic_year: existing.academic_year } });
        if (yearBudget) {
          await tx.budget.update({
            where: { budget_id: yearBudget.budget_id },
            data: { total_amount: totalApproved, remaining_amount: totalApproved },
          });
        } else {
          await tx.budget.create({
            data: {
              budget_name: existing.title,
              academic_year: existing.academic_year,
              total_amount: totalApproved,
              allocated_amount: totalApproved,
              spent_amount: 0,
              remaining_amount: totalApproved,
              status: 'ACTIVE',
              breakdown: { source: 'ANNUAL_BUDGET', annual_budget_id: existing.annual_budget_id },
            },
          });
        }
      } else {
        await tx.budgetItem.updateMany({
          where: { annual_budget_id: id },
          data: { status: cleanDecision === 'REJECTED' ? 'REJECTED' : 'PENDING' },
        });
      }

      return tx.annualBudget.update({
        where: { annual_budget_id: id },
        data: {
          status: cleanDecision,
          total_approved: totalApproved,
          reviewed_by: req.user.user_id,
          reviewed_at: new Date(),
          review_comments: cleanComments || null,
        },
        include: { items: true, department: true, proposer: { select: { user_id: true, full_name: true } } },
      });
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: `BUDGET_${cleanDecision}`,
      entityType: 'ANNUAL_BUDGET',
      entityId: id,
      details: { title: result.title, total_approved: result.total_approved == null ? null : Number(result.total_approved), comments: cleanComments || null },
      ip: req.ip,
    });

    const { createNotificationsForUsers } = require('../../utils/notificationEvents');
    const staffUsers = await prisma.user.findMany({
      where: { role: { in: ['FINANCIAL_OFFICER', 'PRINCIPAL'] }, is_active: true },
      select: { user_id: true },
    });
    const recipients = [...staffUsers.map((u) => u.user_id), result.proposed_by];
    await createNotificationsForUsers(prisma, req.app.get('io'), recipients, {
      type: 'SYSTEM',
      title: `Budget proposal ${cleanDecision.toLowerCase().replace(/_/g, ' ')}`,
      content: `Budget proposal "${result.title}" was ${cleanDecision.toLowerCase().replace(/_/g, ' ')}.${cleanComments ? ` Comment: ${cleanComments}` : ''}`,
      metadata: { kind: 'BUDGET_PROPOSAL', annual_budget_id: id, decision: cleanDecision },
    });

    res.json(serializeBudget(result));
  } catch (error) {
    logError('Review budget proposal error:', error);
    res.status(500).json({ error: 'Failed to review budget proposal' });
  }
}

// ==================== UC-85: VIEW APPROVED BUDGET & BALANCES ====================

/**
 * Budget overview dashboard: totals + department-wise allocations.
 * GET /api/.../budget-overview?academic_year=
 */
async function getBudgetOverview(req, res) {
  try {
    const academicYear = String(req.query.academic_year || currentAcademicYear());

    const [annualBudget, departmentBudgets, totalIncome, totalExpenditure] = await Promise.all([
      prisma.annualBudget.findFirst({
        where: { status: 'APPROVED', academic_year: academicYear },
        orderBy: { reviewed_at: 'desc' },
        include: { items: true },
      }),
      prisma.departmentBudget.findMany({
        where: { annual_budget: { academic_year: academicYear, status: 'APPROVED' } },
        include: { department: { select: { department_id: true, name: true, code: true } } },
        orderBy: { department_name: 'asc' },
      }),
      prisma.incomeTransaction.aggregate({
        _sum: { amount: true },
        where: { income_date: { gte: new Date(`${academicYear.slice(0, 4)}-01-01`) } },
      }),
      prisma.expenditure.aggregate({
        _sum: { amount: true },
        where: { status: 'APPROVED', expenditure_date: { gte: new Date(`${academicYear.slice(0, 4)}-01-01`) } },
      }),
    ]);

    const departments = departmentBudgets.map((db) => ({
      department_budget_id: db.department_budget_id,
      department_id: db.department_id,
      department_name: db.department_name,
      allocated_amount: Number(db.allocated_amount),
      spent_amount: Number(db.spent_amount),
      remaining_amount: MONEY(Number(db.allocated_amount) - Number(db.spent_amount)),
      utilization_percent: Number(db.allocated_amount) > 0
        ? MONEY((Number(db.spent_amount) / Number(db.allocated_amount)) * 100)
        : 0,
    }));

    const totalAllocated = MONEY(departments.reduce((s, d) => s + d.allocated_amount, 0));
    const totalSpent = MONEY(departments.reduce((s, d) => s + d.spent_amount, 0));

    res.json({
      academic_year: academicYear,
      annual_budget: annualBudget ? serializeBudget(annualBudget) : null,
      summary: {
        total_approved_budget: annualBudget ? Number(annualBudget.total_approved ?? annualBudget.total_requested) : 0,
        total_allocated: totalAllocated,
        total_expenditure: totalSpent,
        available_balance: MONEY(totalAllocated - totalSpent),
        total_income: Number(totalIncome._sum.amount || 0),
        total_expenditure_all: Number(totalExpenditure._sum.amount || 0),
        utilization_percent: totalAllocated > 0 ? MONEY((totalSpent / totalAllocated) * 100) : 0,
      },
      departments,
    });
  } catch (error) {
    logError('Get budget overview error:', error);
    res.status(500).json({ error: 'Failed to fetch budget overview' });
  }
}

/**
 * Department-scoped budget view for Department Heads / VP Admin.
 * GET /api/.../my-budget?academic_year=
 */
async function getMyDepartmentBudget(req, res) {
  try {
    const academicYear = String(req.query.academic_year || currentAcademicYear());
    const { department } = await resolveRequestDepartment(req, req.query.department_id);
    if (!department) {
      return res.status(404).json({ error: 'No department found for your account' });
    }

    const { annualBudget, departmentBudget } = await findApprovedDepartmentBudget(department.department_id, academicYear);

    const [expenditures, purchaseRequests] = await Promise.all([
      departmentBudget
        ? prisma.expenditure.findMany({
            where: { department_budget_id: departmentBudget.department_budget_id, status: 'APPROVED' },
            orderBy: { expenditure_date: 'desc' },
            take: 50,
          })
        : [],
      prisma.purchaseRequest.findMany({
        where: { department_id: department.department_id },
        orderBy: { created_at: 'desc' },
        take: 50,
        include: { items: true, approvals: { orderBy: { created_at: 'desc' }, take: 5 } },
      }),
    ]);

    const allocated = departmentBudget ? Number(departmentBudget.allocated_amount) : 0;
    const spent = departmentBudget ? Number(departmentBudget.spent_amount) : 0;

    res.json({
      academic_year: academicYear,
      department: { department_id: department.department_id, name: department.name, code: department.code },
      annual_budget_status: annualBudget ? annualBudget.status : 'NONE',
      allocated_amount: allocated,
      spent_amount: spent,
      remaining_amount: MONEY(allocated - spent),
      utilization_percent: allocated > 0 ? MONEY((spent / allocated) * 100) : 0,
      recent_expenditures: expenditures.map((e) => ({
        ...e,
        amount: Number(e.amount),
        expenditure_date: e.expenditure_date,
      })),
      purchase_requests: purchaseRequests.map((p) => ({
        ...p,
        total_cost: p.total_cost == null ? null : Number(p.total_cost),
        unit_cost: p.unit_cost == null ? null : Number(p.unit_cost),
        items: (p.items || []).map((i) => ({ ...i, unit_price: Number(i.unit_price), total_price: Number(i.total_price) })),
      })),
    });
  } catch (error) {
    logError('Get my department budget error:', error);
    res.status(500).json({ error: 'Failed to fetch department budget' });
  }
}

module.exports = {
  listBudgetProposals,
  createBudgetProposal,
  updateBudgetProposal,
  submitBudgetProposal,
  reviewBudgetProposal,
  getBudgetOverview,
  getMyDepartmentBudget,
};
