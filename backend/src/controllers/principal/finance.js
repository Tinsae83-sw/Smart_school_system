const { prisma, logError, parsePositiveInt, normalizeTrimmedString, getPrincipalId, recordAuditLog, buildNormalizedAllocations } = require('./shared');
const { notifyFinanceOfficerOfPurchaseDecision } = require('../../utils/notificationEvents');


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
    await notifyFinanceOfficerOfPurchaseDecision(prisma, req.app.get('io'), updated);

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

module.exports = {
  getFinancialSummary,
  createOrUpdateBudget,
  getBudgetAllocations,
  approveBudgetAllocation,
  getFinancialPurchaseRequests,
  approveFinancialPurchaseRequest,
  getFinancialReport,
  getExpenses,
  getIncomeTransactions,
  getBudgetSummary,
  approveExpenditure,
  getAssetInventory,
  getFacilityBookings,
  approveFacilityBooking,
};
