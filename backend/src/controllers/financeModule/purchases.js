const crypto = require('crypto');
const {
  prisma,
  MONEY,
  isValidDate,
  parseId,
  recordFinanceAudit,
  resolveRequestDepartment,
  findApprovedDepartmentBudget,
  lockDepartmentBudget,
  notifyRoles,
  currentAcademicYear,
} = require('./shared');
const { logError } = require('../../utils/safeLog');
const { notifyFinanceOfficerOfPurchaseDecision } = require('../../utils/notificationEvents');

function serializePurchaseRequest(pr) {
  if (!pr) return null;
  return {
    ...pr,
    unit_cost: pr.unit_cost == null ? null : Number(pr.unit_cost),
    total_cost: pr.total_cost == null ? null : Number(pr.total_cost),
    actual_cost: pr.actual_cost == null ? null : Number(pr.actual_cost),
    items: (pr.items || []).map((i) => ({
      ...i,
      unit_price: Number(i.unit_price),
      total_price: Number(i.total_price),
    })),
    approvals: pr.approvals || undefined,
  };
}

// ==================== UC-111: RAISE PURCHASE REQUEST ====================

/**
 * Create a purchase request with line items.
 * POST /api/.../purchase-requests
 * Body: { title?, items: [{item_name, quantity, unit_price}], category, priority,
 *         justification, required_date?, department_id? }
 */
async function createPurchaseRequest(req, res) {
  try {
    const body = req.body || {};
    const { category, priority, justification, required_date } = body;
    const items = Array.isArray(body.items) ? body.items : null;

    if (typeof justification !== 'string' || !justification.trim() || justification.trim().length > 5000) {
      return res.status(400).json({ error: 'A justification (max 5000 chars) is required' });
    }
    if (typeof category !== 'string' || !category.trim() || category.trim().length > 50) {
      return res.status(400).json({ error: 'A valid category is required' });
    }
    if (required_date && !isValidDate(required_date)) {
      return res.status(400).json({ error: 'Invalid required date' });
    }
    if (!['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(priority || 'MEDIUM').toUpperCase())) {
      return res.status(400).json({ error: 'Invalid priority' });
    }

    // Support both multi-item payloads and the legacy single-item shape.
    let normalizedItems;
    if (items && items.length > 0) {
      if (items.length > 50) return res.status(400).json({ error: 'Too many line items (max 50)' });
      normalizedItems = items.map((i) => {
        const name = String(i?.item_name || '').trim();
        const qty = Number(i?.quantity);
        const price = Number(i?.unit_price ?? i?.unit_cost);
        return { item_name: name, quantity: qty, unit_price: price };
      });
    } else if (body.item_name) {
      normalizedItems = [{
        item_name: String(body.item_name).trim(),
        quantity: Number(body.quantity),
        unit_price: Number(body.unit_cost),
      }];
    } else {
      return res.status(400).json({ error: 'At least one item is required' });
    }

    for (const item of normalizedItems) {
      if (!item.item_name || item.item_name.length > 200) {
        return res.status(400).json({ error: 'Each item needs a name (max 200 chars)' });
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 1000000) {
        return res.status(400).json({ error: `Invalid quantity for "${item.item_name}"` });
      }
      if (!Number.isFinite(item.unit_price) || item.unit_price < 0 || item.unit_price > 1000000000) {
        return res.status(400).json({ error: `Invalid unit price for "${item.item_name}"` });
      }
    }

    const totalCost = MONEY(normalizedItems.reduce((s, i) => s + i.quantity * i.unit_price, 0));
    const firstItem = normalizedItems[0];

    const { department } = await resolveRequestDepartment(req, body.department_id);
    if (req.user.role === 'DEPARTMENT_HEAD' && !department) {
      return res.status(400).json({ error: 'Your account is not linked to a department' });
    }

    // UC-112: advisory budget availability check at submission time.
    let budgetWarning = null;
    if (department) {
      const year = currentAcademicYear();
      const { departmentBudget } = await findApprovedDepartmentBudget(department.department_id, year);
      if (departmentBudget) {
        const remaining = MONEY(Number(departmentBudget.allocated_amount) - Number(departmentBudget.spent_amount));
        if (totalCost > remaining) {
          budgetWarning = {
            available: remaining,
            requested: totalCost,
            message: 'Requested amount exceeds the currently available departmental budget.',
          };
        }
      }
    }

    const request = await prisma.$transaction(async (tx) => {
      return tx.purchaseRequest.create({
        data: {
          request_number: `PR-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
          item_name: firstItem.item_name,
          item_description: typeof body.description === 'string' ? body.description.trim() || null : null,
          quantity: normalizedItems.reduce((s, i) => s + i.quantity, 0),
          unit_cost: normalizedItems.length === 1 ? firstItem.unit_price : null,
          total_cost: totalCost,
          category: category.trim().toUpperCase(),
          priority: String(priority || 'MEDIUM').toUpperCase(),
          requested_by: req.user.user_id,
          justification: justification.trim(),
          department_id: department ? department.department_id : null,
          department_name: department ? department.name : (typeof body.department_name === 'string' ? body.department_name.trim() : null),
          required_date: required_date ? new Date(required_date) : null,
          status: 'PENDING',
          items: {
            create: normalizedItems.map((i) => ({
              item_name: i.item_name,
              quantity: i.quantity,
              unit_price: MONEY(i.unit_price),
              total_price: MONEY(i.quantity * i.unit_price),
            })),
          },
        },
        include: { items: true },
      });
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'PURCHASE_REQUEST_CREATED',
      entityType: 'PURCHASE_REQUEST',
      entityId: request.request_id,
      details: { request_number: request.request_number, total_cost: totalCost, department_id: request.department_id },
      ip: req.ip,
    });

    await notifyRoles(prisma, req.app.get('io'), ['PRINCIPAL'], {
      type: 'SYSTEM',
      title: 'New purchase request',
      content: `Purchase request ${request.request_number} for ${totalCost} ETB is awaiting approval.`,
      metadata: { kind: 'PURCHASE_REQUEST', request_id: request.request_id },
    });

    res.status(201).json({ ...serializePurchaseRequest(request), budget_warning: budgetWarning });
  } catch (error) {
    logError('Create purchase request error:', error);
    res.status(500).json({ error: 'Failed to create purchase request' });
  }
}

/**
 * List purchase requests. DEPARTMENT_HEAD sees own department's requests.
 * GET /api/.../purchase-requests?status=
 */
async function listPurchaseRequests(req, res) {
  try {
    const where = {};
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    if (status) where.status = status;

    if (req.user.role === 'DEPARTMENT_HEAD') {
      const { department } = await resolveRequestDepartment(req);
      where.OR = [
        { requested_by: req.user.user_id },
        ...(department ? [{ department_id: department.department_id }] : []),
      ];
    } else if (req.user.role === 'VP_ADMINISTRATION' && req.query.department_id) {
      const deptId = parseId(req.query.department_id);
      if (deptId) where.department_id = deptId;
    }

    const requests = await prisma.purchaseRequest.findMany({
      where,
      include: {
        items: true,
        approvals: { orderBy: { created_at: 'desc' } },
        requester: { select: { user_id: true, full_name: true, role: true } },
        supplier: { select: { supplier_id: true, supplier_name: true } },
        department: { select: { department_id: true, name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });

    res.json(requests.map(serializePurchaseRequest));
  } catch (error) {
    logError('List purchase requests error:', error);
    res.status(500).json({ error: 'Failed to fetch purchase requests' });
  }
}

// ==================== UC-84: APPROVE / REJECT PURCHASE REQUEST ====================

/**
 * Principal approves/rejects/requests revision on a purchase request.
 * POST /api/.../purchase-requests/:id/review
 * Body: { decision: 'APPROVED'|'REJECTED'|'REVISION_REQUESTED', comments? }
 */
async function reviewPurchaseRequest(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') {
      return res.status(403).json({ error: 'Only the Principal can approve purchase requests' });
    }
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid purchase request ID' });

    const { decision, comments } = req.body || {};
    const cleanDecision = String(decision || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'REVISION_REQUESTED'].includes(cleanDecision)) {
      return res.status(400).json({ error: 'Decision must be APPROVED, REJECTED or REVISION_REQUESTED' });
    }
    const cleanComments = typeof comments === 'string' ? comments.trim() : '';
    if (cleanDecision === 'REJECTED' && cleanComments.length < 3) {
      return res.status(400).json({ error: 'A reason is required when rejecting a purchase request' });
    }

    const existing = await prisma.purchaseRequest.findUnique({ where: { request_id: id } });
    if (!existing) return res.status(404).json({ error: 'Purchase request not found' });
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Purchase request is already ${existing.status}` });
    }
    if (existing.requested_by === req.user.user_id) {
      return res.status(403).json({ error: 'You cannot approve your own purchase request' });
    }

    // UC-112 hard check: approving must not exceed available departmental budget.
    if (cleanDecision === 'APPROVED' && existing.department_id) {
      const year = currentAcademicYear();
      const { departmentBudget } = await findApprovedDepartmentBudget(existing.department_id, year);
      if (departmentBudget) {
        const remaining = MONEY(Number(departmentBudget.allocated_amount) - Number(departmentBudget.spent_amount));
        const cost = Number(existing.total_cost || 0);
        if (cost > remaining) {
          return res.status(400).json({
            error: 'Insufficient budget',
            available: remaining,
            requested: cost,
            message: 'Approving this request would exceed the available departmental budget.',
          });
        }
      }
    }

    const statusMap = { APPROVED: 'APPROVED', REJECTED: 'REJECTED', REVISION_REQUESTED: 'PENDING' };
    const updated = await prisma.$transaction(async (tx) => {
      await tx.purchaseRequest.update({
        where: { request_id: id },
        data: {
          status: statusMap[cleanDecision],
          approved_by: cleanDecision === 'APPROVED' ? req.user.user_id : existing.approved_by,
          approved_at: cleanDecision === 'APPROVED' ? new Date() : existing.approved_at,
          rejection_reason: cleanDecision === 'REJECTED' ? cleanComments || null : null,
        },
        include: { items: true, approvals: true },
      });
      await tx.purchaseApproval.create({
        data: {
          purchase_request_id: id,
          approver_id: req.user.user_id,
          action: cleanDecision,
          comments: cleanComments || null,
        },
      });
      return tx.purchaseRequest.findUnique({
        where: { request_id: id },
        include: { items: true, approvals: { orderBy: { created_at: 'desc' } } },
      });
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: `PURCHASE_${cleanDecision}`,
      entityType: 'PURCHASE_REQUEST',
      entityId: id,
      details: { request_number: existing.request_number, total_cost: Number(existing.total_cost), comments: cleanComments || null },
      ip: req.ip,
    });

    const { createNotificationsForUsers } = require('../../utils/notificationEvents');
    const foUsers = await prisma.user.findMany({
      where: { role: 'FINANCIAL_OFFICER', is_active: true },
      select: { user_id: true },
    });
    const recipients = [...foUsers.map((u) => u.user_id), existing.requested_by];
    await createNotificationsForUsers(prisma, req.app.get('io'), recipients, {
      type: 'SYSTEM',
      title: `Purchase request ${cleanDecision.toLowerCase().replace(/_/g, ' ')}`,
      content: `Purchase request ${existing.request_number} was ${cleanDecision.toLowerCase().replace(/_/g, ' ')}.${cleanComments ? ` Comment: ${cleanComments}` : ''}`,
      metadata: { kind: 'PURCHASE_REQUEST', request_id: id, decision: cleanDecision },
    });
    await notifyFinanceOfficerOfPurchaseDecision(prisma, req.app.get('io'), updated);

    res.json(serializePurchaseRequest(updated));
  } catch (error) {
    logError('Review purchase request error:', error);
    res.status(500).json({ error: 'Failed to review purchase request' });
  }
}

// ==================== UC-112: CHECK BUDGET AVAILABILITY ====================

/**
 * Check budget availability for a department + amount.
 * GET /api/.../budget-availability?department_id=&amount=&academic_year=
 */
async function checkBudgetAvailability(req, res) {
  try {
    const amount = Number(req.query.amount);
    const year = String(req.query.academic_year || currentAcademicYear());

    const { department } = await resolveRequestDepartment(req, req.query.department_id);
    const departmentId = department ? department.department_id : null;
    if (!departmentId) return res.status(400).json({ error: 'department_id is required' });
    if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'A valid amount is required' });

    const { annualBudget, departmentBudget } = await findApprovedDepartmentBudget(departmentId, year);
    if (!annualBudget) {
      return res.json({ available: false, reason: 'NO_APPROVED_BUDGET', academic_year: year });
    }
    if (!departmentBudget) {
      return res.json({ available: false, reason: 'NO_DEPARTMENT_ALLOCATION', academic_year: year });
    }

    const allocated = Number(departmentBudget.allocated_amount);
    const spent = Number(departmentBudget.spent_amount);
    const remaining = MONEY(allocated - spent);
    const sufficient = amount <= remaining;

    res.json({
      available: sufficient,
      reason: sufficient ? null : 'INSUFFICIENT_FUNDS',
      academic_year: year,
      allocated_amount: allocated,
      spent_amount: spent,
      remaining_amount: remaining,
      requested_amount: amount,
    });
  } catch (error) {
    logError('Check budget availability error:', error);
    res.status(500).json({ error: 'Failed to check budget availability' });
  }
}

// ==================== UC-83: PROCESS PURCHASE REQUESTS ====================

/**
 * Financial Officer processes an APPROVED purchase request.
 * POST /api/.../purchase-requests/:id/process
 * Body: { supplier_id?, supplier_name?, purchase_reference, actual_cost, receipt_url?, notes? }
 */
async function processPurchaseRequest(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can process purchase requests' });
    }
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid purchase request ID' });

    const body = req.body || {};
    const purchaseReference = typeof body.purchase_reference === 'string' ? body.purchase_reference.trim() : '';
    const actualCost = Number(body.actual_cost);
    if (!purchaseReference || purchaseReference.length > 100) {
      return res.status(400).json({ error: 'A purchase reference is required' });
    }
    if (!Number.isFinite(actualCost) || actualCost < 0) {
      return res.status(400).json({ error: 'A valid actual cost is required' });
    }

    const existing = await prisma.purchaseRequest.findUnique({ where: { request_id: id } });
    if (!existing) return res.status(404).json({ error: 'Purchase request not found' });
    if (existing.status !== 'APPROVED') {
      return res.status(400).json({ error: `Only APPROVED requests can be processed (current: ${existing.status})` });
    }

    const duplicate = await prisma.purchaseRequest.findFirst({
      where: { purchase_reference: purchaseReference, request_id: { not: id } },
    });
    if (duplicate) {
      return res.status(409).json({ error: 'This purchase reference has already been used' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Link supplier if provided.
      let supplierId = parseId(body.supplier_id) || existing.supplier_id || null;
      if (!supplierId && typeof body.supplier_name === 'string' && body.supplier_name.trim()) {
        const supplier = await tx.supplier.create({
          data: {
            supplier_name: body.supplier_name.trim().slice(0, 200),
            contact_person: 'Procurement',
            phone_number: 'N/A',
            is_approved: true,
          },
        });
        supplierId = supplier.supplier_id;
      }

      const pr = await tx.purchaseRequest.update({
        where: { request_id: id },
        data: {
          status: 'ORDERED',
          supplier_id: supplierId,
          processed_by: req.user.user_id,
          processed_at: new Date(),
          actual_cost: MONEY(actualCost),
          purchase_reference: purchaseReference,
          order_date: new Date(),
          receipt_url: typeof body.receipt_url === 'string' ? body.receipt_url.trim() || null : existing.receipt_url,
          notes: typeof body.notes === 'string' ? body.notes.trim() || existing.notes : existing.notes,
        },
        include: { items: true },
      });

      // Record the spend against the departmental budget transactionally (UC-112).
      if (existing.department_id) {
        const year = currentAcademicYear();
        const { departmentBudget } = await findApprovedDepartmentBudget(existing.department_id, year);
        if (departmentBudget) {
          const locked = await lockDepartmentBudget(tx, departmentBudget.department_budget_id);
          if (!locked) throw Object.assign(new Error('Department budget not found'), { statusCode: 400 });
          const spend = MONEY(actualCost);
          if (spend > locked.remaining) {
            throw Object.assign(new Error(`Insufficient budget: available ${locked.remaining}, required ${spend}`), { statusCode: 400 });
          }
          await tx.departmentBudget.update({
            where: { department_budget_id: departmentBudget.department_budget_id },
            data: { spent_amount: MONEY(locked.spent + spend) },
          });

          // Mirror into the legacy Budget + Expenditure tables so existing
          // dashboards stay consistent.
          const legacyBudget = await tx.budget.findFirst({ where: { academic_year: year, status: 'ACTIVE' } });
          if (legacyBudget) {
            await tx.expenditure.create({
              data: {
                budget_id: legacyBudget.budget_id,
                category: existing.category || 'EQUIPMENT',
                description: `Purchase ${existing.request_number}: ${existing.item_name}`,
                amount: spend,
                expenditure_date: new Date(),
                status: 'APPROVED',
                approved_by: req.user.user_id,
                department: existing.department_name || null,
                department_budget_id: departmentBudget.department_budget_id,
                transaction_reference: purchaseReference,
                recorded_by: req.user.user_id,
              },
            });
            const newSpent = MONEY(Number(legacyBudget.spent_amount) + spend);
            await tx.budget.update({
              where: { budget_id: legacyBudget.budget_id },
              data: { spent_amount: newSpent, remaining_amount: MONEY(Number(legacyBudget.total_amount) - newSpent) },
            });
          }
        }
      }

      return pr;
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'PURCHASE_PROCESSED',
      entityType: 'PURCHASE_REQUEST',
      entityId: id,
      details: { request_number: existing.request_number, purchase_reference: purchaseReference, actual_cost: actualCost },
      ip: req.ip,
    });

    await notifyRoles(prisma, req.app.get('io'), ['PRINCIPAL', 'DEPARTMENT_HEAD', 'VP_ADMINISTRATION'], {
      type: 'SYSTEM',
      title: 'Purchase processed',
      content: `Purchase request ${existing.request_number} was processed (ref: ${purchaseReference}).`,
      metadata: { kind: 'PURCHASE_REQUEST', request_id: id },
    });

    res.json(serializePurchaseRequest(updated));
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    logError('Process purchase request error:', error);
    res.status(500).json({ error: 'Failed to process purchase request' });
  }
}

module.exports = {
  createPurchaseRequest,
  listPurchaseRequests,
  reviewPurchaseRequest,
  checkBudgetAvailability,
  processPurchaseRequest,
};
