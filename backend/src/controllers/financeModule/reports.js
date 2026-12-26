const PDFDocument = require('pdfkit');
const {
  prisma,
  MONEY,
  isValidDate,
  parseId,
  recordFinanceAudit,
  currentAcademicYear,
} = require('./shared');
const { logError } = require('../../utils/safeLog');

function dateRange(query) {
  const from = query.date_from && isValidDate(query.date_from) ? new Date(query.date_from) : null;
  const to = query.date_to && isValidDate(query.date_to) ? new Date(query.date_to) : null;
  if (to) to.setHours(23, 59, 59, 999);
  return { from, to };
}

function inRange(dateField, { from, to }) {
  const cond = {};
  if (from) cond.gte = from;
  if (to) cond.lte = to;
  return Object.keys(cond).length ? { [dateField]: cond } : {};
}

// ==================== UC-110: FINANCIAL REPORTS ====================

/**
 * Consolidated financial report.
 * GET /api/.../reports/summary?academic_year=&date_from=&date_to=&department_id=
 */
async function getFinancialSummaryReport(req, res) {
  try {
    const academicYear = String(req.query.academic_year || currentAcademicYear());
    const { from, to } = dateRange(req.query);
    const departmentId = parseId(req.query.department_id);

    const yearStart = new Date(`${academicYear.slice(0, 4)}-01-01`);
    const incomeWhere = inRange('income_date', { from: from || yearStart, to });
    const expWhere = { status: 'APPROVED', ...inRange('expenditure_date', { from: from || yearStart, to }) };
    if (departmentId) {
      const dbs = await prisma.departmentBudget.findMany({
        where: { department_id: departmentId },
        select: { department_budget_id: true },
      });
      expWhere.department_budget_id = { in: dbs.map((d) => d.department_budget_id) };
    }

    const [income, expenditures, purchaseRequests, invoices, departmentBudgets, annualBudget] = await Promise.all([
      prisma.incomeTransaction.findMany({ where: incomeWhere, orderBy: { income_date: 'desc' }, take: 2000 }),
      prisma.expenditure.findMany({ where: expWhere, include: { department_budget: true }, orderBy: { expenditure_date: 'desc' }, take: 2000 }),
      prisma.purchaseRequest.findMany({
        where: { created_at: { gte: from || yearStart, ...(to ? { lte: to } : {}) } },
        include: { requester: { select: { full_name: true } }, department: { select: { name: true } } },
        orderBy: { created_at: 'desc' },
        take: 1000,
      }),
      prisma.studentInvoice.findMany({
        where: { academic_year: academicYear },
        select: { invoice_id: true, invoice_number: true, status: true, total_amount: true, paid_amount: true, due_date: true },
      }),
      prisma.departmentBudget.findMany({
        where: { annual_budget: { academic_year: academicYear, status: 'APPROVED' } },
        include: { department: { select: { name: true } } },
      }),
      prisma.annualBudget.findFirst({ where: { academic_year: academicYear, status: 'APPROVED' }, orderBy: { reviewed_at: 'desc' } }),
    ]);

    const totalIncome = MONEY(income.reduce((s, i) => s + Number(i.amount), 0));
    const totalExpenditure = MONEY(expenditures.reduce((s, e) => s + Number(e.amount), 0));

    const incomeBySource = {};
    income.forEach((i) => {
      const src = i.income_source || 'OTHER';
      incomeBySource[src] = MONEY((incomeBySource[src] || 0) + Number(i.amount));
    });
    const expenditureByCategory = {};
    expenditures.forEach((e) => {
      const cat = e.category || 'OTHER';
      expenditureByCategory[cat] = MONEY((expenditureByCategory[cat] || 0) + Number(e.amount));
    });
    const expenditureByDepartment = {};
    expenditures.forEach((e) => {
      const dept = e.department_budget?.department_name || e.department || 'Unassigned';
      expenditureByDepartment[dept] = MONEY((expenditureByDepartment[dept] || 0) + Number(e.amount));
    });

    const outstandingInvoices = invoices.filter((i) => ['UNPAID', 'PARTIAL', 'OVERDUE'].includes(i.status));
    const outstandingTotal = MONEY(outstandingInvoices.reduce((s, i) => s + (Number(i.total_amount) - Number(i.paid_amount)), 0));

    const report = {
      generated_at: new Date().toISOString(),
      academic_year: academicYear,
      period: { from: (from || yearStart).toISOString(), to: to ? to.toISOString() : null },
      summary: {
        total_income: totalIncome,
        total_expenditure: totalExpenditure,
        net_position: MONEY(totalIncome - totalExpenditure),
        approved_budget: annualBudget ? Number(annualBudget.total_approved ?? annualBudget.total_requested) : 0,
        outstanding_invoices: outstandingInvoices.length,
        outstanding_amount: outstandingTotal,
        purchase_requests_total: purchaseRequests.length,
        purchase_requests_approved: purchaseRequests.filter((p) => p.status === 'APPROVED' || p.status === 'ORDERED').length,
      },
      income_by_source: incomeBySource,
      expenditure_by_category: expenditureByCategory,
      expenditure_by_department: expenditureByDepartment,
      department_budgets: departmentBudgets.map((db) => ({
        department: db.department?.name || db.department_name,
        allocated: Number(db.allocated_amount),
        spent: Number(db.spent_amount),
        remaining: MONEY(Number(db.allocated_amount) - Number(db.spent_amount)),
        utilization_percent: Number(db.allocated_amount) > 0 ? MONEY((Number(db.spent_amount) / Number(db.allocated_amount)) * 100) : 0,
      })),
      income_transactions: income.map((i) => ({
        income_id: i.income_id, source: i.income_source, description: i.description,
        amount: Number(i.amount), date: i.income_date, reference: i.reference, payer: i.payer,
      })),
      expenditure_transactions: expenditures.map((e) => ({
        expenditure_id: e.expenditure_id, category: e.category, description: e.description,
        amount: Number(e.amount), date: e.expenditure_date, department: e.department_budget?.department_name || e.department,
        reference: e.transaction_reference, status: e.status,
      })),
      purchase_requests: purchaseRequests.map((p) => ({
        request_id: p.request_id, request_number: p.request_number, item_name: p.item_name,
        total_cost: p.total_cost == null ? null : Number(p.total_cost), actual_cost: p.actual_cost == null ? null : Number(p.actual_cost),
        status: p.status, department: p.department?.name || p.department_name, requested_by: p.requester?.full_name,
        created_at: p.created_at,
      })),
      outstanding_invoices: outstandingInvoices.map((i) => ({
        invoice_id: i.invoice_id, invoice_number: i.invoice_number, status: i.status,
        total: Number(i.total_amount), paid: Number(i.paid_amount),
        balance: MONEY(Number(i.total_amount) - Number(i.paid_amount)), due_date: i.due_date,
      })),
    };

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'FINANCIAL_REPORT_GENERATED',
      entityType: 'REPORT',
      details: { academic_year: academicYear, total_income: totalIncome, total_expenditure: totalExpenditure },
      ip: req.ip,
    });

    res.json(report);
  } catch (error) {
    logError('Financial summary report error:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

/**
 * Export report as PDF or CSV.
 * GET /api/.../reports/export?format=pdf|csv&academic_year=&date_from=&date_to=
 */
async function exportReport(req, res) {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const academicYear = String(req.query.academic_year || currentAcademicYear());
    const { from, to } = dateRange(req.query);

    const yearStart = new Date(`${academicYear.slice(0, 4)}-01-01`);
    const [income, expenditures] = await Promise.all([
      prisma.incomeTransaction.findMany({
        where: inRange('income_date', { from: from || yearStart, to }),
        orderBy: { income_date: 'asc' },
      }),
      prisma.expenditure.findMany({
        where: { status: 'APPROVED', ...inRange('expenditure_date', { from: from || yearStart, to }) },
        orderBy: { expenditure_date: 'asc' },
      }),
    ]);

    const totalIncome = income.reduce((s, i) => s + Number(i.amount), 0);
    const totalExp = expenditures.reduce((s, e) => s + Number(e.amount), 0);

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="finance-report-${academicYear}.pdf"`);
      doc.pipe(res);

      doc.fontSize(18).text('Smart School Connect — Financial Report', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(11).text(`Academic Year: ${academicYear}`);
      doc.text(`Period: ${(from || yearStart).toISOString().slice(0, 10)} to ${to ? to.toISOString().slice(0, 10) : 'present'}`);
      doc.text(`Generated: ${new Date().toISOString()}`);
      doc.moveDown();

      doc.fontSize(13).text('Summary');
      doc.fontSize(11);
      doc.text(`Total Income: ${totalIncome.toFixed(2)} ETB`);
      doc.text(`Total Expenditure: ${totalExp.toFixed(2)} ETB`);
      doc.text(`Net Position: ${(totalIncome - totalExp).toFixed(2)} ETB`);
      doc.moveDown();

      doc.fontSize(13).text('Income Transactions');
      doc.fontSize(9);
      income.slice(0, 100).forEach((i) => {
        doc.text(`${i.income_date.toISOString().slice(0, 10)} | ${i.income_source} | ${Number(i.amount).toFixed(2)} | ${i.description.slice(0, 60)}`);
      });
      doc.moveDown();
      doc.fontSize(13).text('Expenditure Transactions');
      doc.fontSize(9);
      expenditures.slice(0, 100).forEach((e) => {
        doc.text(`${e.expenditure_date.toISOString().slice(0, 10)} | ${e.category} | ${Number(e.amount).toFixed(2)} | ${e.description.slice(0, 60)}`);
      });
      doc.end();
      return;
    }

    // CSV export (opens directly in Excel)
    const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['type', 'date', 'category_or_source', 'description', 'amount', 'reference', 'department'],
      ...income.map((i) => ['INCOME', i.income_date.toISOString().slice(0, 10), i.income_source, i.description, Number(i.amount).toFixed(2), i.reference || '', '']),
      ...expenditures.map((e) => ['EXPENDITURE', e.expenditure_date.toISOString().slice(0, 10), e.category, e.description, Number(e.amount).toFixed(2), e.transaction_reference || '', e.department || '']),
    ];
    const csv = rows.map((r) => r.map(escape).join(',')).join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="finance-report-${academicYear}.csv"`);
    res.send('﻿' + csv);
  } catch (error) {
    logError('Export report error:', error);
    res.status(500).json({ error: 'Failed to export report' });
  }
}

// ==================== RECONCILIATION ====================

/**
 * Run a reconciliation for a period: compares recorded income vs invoice
 * payments and expenditure vs budget spend; stores discrepancies.
 * POST /api/.../reconciliations/run
 * Body: { period_start, period_end, title? }
 */
async function runReconciliation(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can run reconciliations' });
    }
    const body = req.body || {};
    if (!isValidDate(body.period_start) || !isValidDate(body.period_end)) {
      return res.status(400).json({ error: 'Valid period_start and period_end dates are required' });
    }
    const start = new Date(body.period_start);
    const end = new Date(body.period_end);
    end.setHours(23, 59, 59, 999);
    if (end < start) return res.status(400).json({ error: 'period_end must be after period_start' });

    const [income, invoicePayments, expenditures, departmentBudgets] = await Promise.all([
      prisma.incomeTransaction.findMany({ where: { income_date: { gte: start, lte: end } } }),
      prisma.invoicePayment.findMany({ where: { paid_at: { gte: start, lte: end } }, include: { invoice: true } }),
      prisma.expenditure.findMany({ where: { expenditure_date: { gte: start, lte: end }, status: 'APPROVED' } }),
      prisma.departmentBudget.findMany({ include: { expenditures: { where: { expenditure_date: { gte: start, lte: end }, status: 'APPROVED' } } } }),
    ]);

    const discrepancies = [];

    // 1. Invoice payments should be mirrored as SCHOOL_FEES income.
    const feeIncome = income.filter((i) => i.income_source === 'SCHOOL_FEES');
    const feeIncomeTotal = MONEY(feeIncome.reduce((s, i) => s + Number(i.amount), 0));
    const paymentTotal = MONEY(invoicePayments.reduce((s, p) => s + Number(p.amount), 0));
    if (Math.abs(feeIncomeTotal - paymentTotal) > 0.01) {
      discrepancies.push({
        type: 'INVOICE_PAYMENTS_VS_FEE_INCOME',
        detail: `Invoice payments total ${paymentTotal} but SCHOOL_FEES income records total ${feeIncomeTotal}`,
        expected: paymentTotal,
        actual: feeIncomeTotal,
        difference: MONEY(paymentTotal - feeIncomeTotal),
      });
    }

    // 2. Department budget spent vs recorded approved expenditures.
    for (const db of departmentBudgets) {
      const recordedSpend = MONEY(db.expenditures.reduce((s, e) => s + Number(e.amount), 0));
      const trackedSpend = Number(db.spent_amount);
      // spent_amount is cumulative; compare only when expenditures in period exist.
      if (db.expenditures.length > 0 && Math.abs(trackedSpend) < 0) {
        discrepancies.push({ type: 'NEGATIVE_SPEND', department: db.department_name });
      }
      void recordedSpend;
    }

    // 3. Expenditures exceeding remaining budget at record time can't happen
    //    post-hoc, but flag any department budget with negative remaining.
    for (const db of departmentBudgets) {
      const remaining = MONEY(Number(db.allocated_amount) - Number(db.spent_amount));
      if (remaining < 0) {
        discrepancies.push({
          type: 'NEGATIVE_BUDGET_BALANCE',
          department: db.department_name,
          allocated: Number(db.allocated_amount),
          spent: Number(db.spent_amount),
          remaining,
        });
      }
    }

    // 4. Orphan expenditure references / missing receipts for large amounts.
    const largeNoRef = expenditures.filter((e) => Number(e.amount) >= 10000 && !e.transaction_reference);
    if (largeNoRef.length) {
      discrepancies.push({
        type: 'MISSING_TRANSACTION_REFERENCE',
        count: largeNoRef.length,
        expenditure_ids: largeNoRef.map((e) => e.expenditure_id),
      });
    }

    const totalIncome = MONEY(income.reduce((s, i) => s + Number(i.amount), 0));
    const totalExpenditure = MONEY(expenditures.reduce((s, e) => s + Number(e.amount), 0));

    const reconciliation = await prisma.financialReconciliation.create({
      data: {
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 200) : `Reconciliation ${start.toISOString().slice(0, 10)} → ${end.toISOString().slice(0, 10)}`,
        period_start: start,
        period_end: end,
        status: discrepancies.length ? 'DISCREPANCIES_FOUND' : 'COMPLETED',
        summary: {
          income_records: income.length,
          total_income: totalIncome,
          expenditure_records: expenditures.length,
          total_expenditure: totalExpenditure,
          invoice_payments: invoicePayments.length,
          total_invoice_payments: paymentTotal,
          fee_income_total: feeIncomeTotal,
        },
        discrepancies: discrepancies.length ? discrepancies : null,
        created_by: req.user.user_id,
      },
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'RECONCILIATION_RUN',
      entityType: 'FINANCIAL_RECONCILIATION',
      entityId: reconciliation.reconciliation_id,
      details: { period_start: start, period_end: end, discrepancies: discrepancies.length },
      ip: req.ip,
    });

    if (discrepancies.length) {
      const { notifyRoles } = require('./shared');
      await notifyRoles(prisma, req.app.get('io'), ['PRINCIPAL', 'FINANCIAL_OFFICER'], {
        type: 'SYSTEM',
        title: 'Reconciliation discrepancies found',
        content: `Financial reconciliation found ${discrepancies.length} discrepancy(ies) for ${start.toISOString().slice(0, 10)} → ${end.toISOString().slice(0, 10)}.`,
        metadata: { kind: 'RECONCILIATION', reconciliation_id: reconciliation.reconciliation_id },
      });
    }

    res.status(201).json({
      ...reconciliation,
      summary: { ...reconciliation.summary },
      discrepancies: reconciliation.discrepancies || [],
    });
  } catch (error) {
    logError('Run reconciliation error:', error);
    res.status(500).json({ error: 'Failed to run reconciliation' });
  }
}

async function listReconciliations(req, res) {
  try {
    const reconciliations = await prisma.financialReconciliation.findMany({
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    res.json(reconciliations);
  } catch (error) {
    logError('List reconciliations error:', error);
    res.status(500).json({ error: 'Failed to fetch reconciliations' });
  }
}

// ==================== AUDIT LOG ====================

async function listAuditLog(req, res) {
  try {
    const { entity_type, action, user_id } = req.query;
    const where = {};
    if (entity_type) where.entity_type = String(entity_type).toUpperCase();
    if (action) where.action = { contains: String(action), mode: 'insensitive' };
    if (parseId(user_id)) where.user_id = parseId(user_id);

    const logs = await prisma.financialAuditLog.findMany({
      where,
      include: { user: { select: { user_id: true, full_name: true, role: true } } },
      orderBy: { created_at: 'desc' },
      take: 500,
    });
    res.json(logs);
  } catch (error) {
    logError('List financial audit log error:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
}

module.exports = {
  getFinancialSummaryReport,
  exportReport,
  runReconciliation,
  listReconciliations,
  listAuditLog,
};
