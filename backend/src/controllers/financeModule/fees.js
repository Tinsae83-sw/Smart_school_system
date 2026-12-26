const crypto = require('crypto');
const {
  prisma,
  MONEY,
  isValidDate,
  parseId,
  recordFinanceAudit,
  currentAcademicYear,
} = require('./shared');
const { logError } = require('../../utils/safeLog');
const { createNotificationsForUsers } = require('../../utils/notificationEvents');

const FEE_TYPES = ['TUITION', 'LAB', 'LIBRARY', 'EXTRACURRICULAR', 'TRANSPORT', 'BOARDING', 'OTHER'];

function serializeInvoice(invoice) {
  if (!invoice) return null;
  return {
    ...invoice,
    total_amount: Number(invoice.total_amount),
    paid_amount: Number(invoice.paid_amount),
    balance: MONEY(Number(invoice.total_amount) - Number(invoice.paid_amount)),
    payments: (invoice.payments || []).map((p) => ({ ...p, amount: Number(p.amount) })),
  };
}

// ==================== FEE STRUCTURES ====================

async function listFeeStructures(req, res) {
  try {
    const { academic_year, grade_level, fee_type } = req.query;
    const where = { is_active: req.query.include_inactive === 'true' ? undefined : true };
    if (academic_year) where.academic_year = String(academic_year);
    if (grade_level !== undefined && grade_level !== '') {
      const g = Number(grade_level);
      if (Number.isInteger(g)) where.grade_level = g;
    }
    if (fee_type) where.fee_type = String(fee_type).toUpperCase();

    const structures = await prisma.feeStructure.findMany({ where, orderBy: [{ academic_year: 'desc' }, { grade_level: 'asc' }] });
    res.json(structures.map((f) => ({ ...f, amount: Number(f.amount) })));
  } catch (error) {
    logError('List fee structures error:', error);
    res.status(500).json({ error: 'Failed to fetch fee structures' });
  }
}

async function createFeeStructure(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can manage fee structures' });
    }
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const feeType = String(body.fee_type || '').toUpperCase();
    const gradeLevel = Number(body.grade_level);
    const academicYear = typeof body.academic_year === 'string' ? body.academic_year.trim() : currentAcademicYear();
    const amount = Number(body.amount);

    if (!name || name.length > 150) return res.status(400).json({ error: 'A fee name is required' });
    if (!FEE_TYPES.includes(feeType)) return res.status(400).json({ error: `Invalid fee type. Allowed: ${FEE_TYPES.join(', ')}` });
    if (!Number.isInteger(gradeLevel) || gradeLevel < 0 || gradeLevel > 12) {
      return res.status(400).json({ error: 'Grade level must be an integer between 0 and 12 (0 = all grades)' });
    }
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });

    const structure = await prisma.feeStructure.create({
      data: {
        name,
        fee_type: feeType,
        grade_level: gradeLevel,
        academic_year: academicYear,
        amount: MONEY(amount),
        currency: typeof body.currency === 'string' ? body.currency.trim().toUpperCase().slice(0, 3) || 'ETB' : 'ETB',
        description: typeof body.description === 'string' ? body.description.trim() || null : null,
        is_active: body.is_active !== false,
      },
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'FEE_STRUCTURE_CREATED',
      entityType: 'FEE_STRUCTURE',
      entityId: structure.fee_structure_id,
      details: { name, fee_type: feeType, grade_level: gradeLevel, academic_year: academicYear, amount: Number(structure.amount) },
      ip: req.ip,
    });

    res.status(201).json({ ...structure, amount: Number(structure.amount) });
  } catch (error) {
    logError('Create fee structure error:', error);
    res.status(500).json({ error: 'Failed to create fee structure' });
  }
}

async function updateFeeStructure(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can manage fee structures' });
    }
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid fee structure ID' });

    const existing = await prisma.feeStructure.findUnique({ where: { fee_structure_id: id } });
    if (!existing) return res.status(404).json({ error: 'Fee structure not found' });

    const body = req.body || {};
    const data = {};
    if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim().slice(0, 150);
    if (body.fee_type) {
      const ft = String(body.fee_type).toUpperCase();
      if (!FEE_TYPES.includes(ft)) return res.status(400).json({ error: 'Invalid fee type' });
      data.fee_type = ft;
    }
    if (body.grade_level !== undefined) {
      const g = Number(body.grade_level);
      if (!Number.isInteger(g) || g < 0 || g > 12) return res.status(400).json({ error: 'Invalid grade level' });
      data.grade_level = g;
    }
    if (typeof body.academic_year === 'string' && body.academic_year.trim()) data.academic_year = body.academic_year.trim().slice(0, 20);
    if (body.amount !== undefined) {
      const amt = Number(body.amount);
      if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
      data.amount = MONEY(amt);
    }
    if (body.is_active !== undefined) data.is_active = Boolean(body.is_active);
    if (typeof body.description === 'string') data.description = body.description.trim() || null;

    const updated = await prisma.feeStructure.update({ where: { fee_structure_id: id }, data });
    res.json({ ...updated, amount: Number(updated.amount) });
  } catch (error) {
    logError('Update fee structure error:', error);
    res.status(500).json({ error: 'Failed to update fee structure' });
  }
}

// ==================== STUDENT INVOICES ====================

function generateInvoiceNumber() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${ts}-${rand}`;
}

async function listInvoices(req, res) {
  try {
    const { status, academic_year, student_id, overdue } = req.query;
    const where = {};
    if (status) where.status = String(status).toUpperCase();
    if (academic_year) where.academic_year = String(academic_year);
    if (parseId(student_id)) where.student_id = parseId(student_id);
    if (overdue === 'true') {
      where.status = { in: ['UNPAID', 'PARTIAL'] };
      where.due_date = { lt: new Date() };
    }

    const invoices = await prisma.studentInvoice.findMany({
      where,
      include: {
        student: { select: { student_id: true, student_number: true, first_name: true, middle_name: true, last_name: true, grade_level: true } },
        payments: { orderBy: { paid_at: 'desc' } },
        fee_structure: { select: { fee_structure_id: true, name: true, fee_type: true } },
      },
      orderBy: { issued_at: 'desc' },
      take: 500,
    });
    res.json(invoices.map(serializeInvoice));
  } catch (error) {
    logError('List invoices error:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
}

/**
 * Create a single invoice manually.
 * POST /api/.../invoices
 */
async function createInvoice(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can issue invoices' });
    }
    const body = req.body || {};
    const studentId = parseId(body.student_id);
    const totalAmount = Number(body.total_amount);
    const academicYear = typeof body.academic_year === 'string' ? body.academic_year.trim() : currentAcademicYear();

    if (!studentId) return res.status(400).json({ error: 'student_id is required' });
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) return res.status(400).json({ error: 'A positive total_amount is required' });
    if (body.due_date && !isValidDate(body.due_date)) return res.status(400).json({ error: 'Invalid due date' });

    const student = await prisma.student.findUnique({ where: { student_id: studentId } });
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const feeStructureId = parseId(body.fee_structure_id);
    if (feeStructureId) {
      const fs = await prisma.feeStructure.findUnique({ where: { fee_structure_id: feeStructureId } });
      if (!fs || !fs.is_active) return res.status(400).json({ error: 'Invalid fee structure' });
    }

    const invoice = await prisma.studentInvoice.create({
      data: {
        invoice_number: generateInvoiceNumber(),
        student_id: studentId,
        academic_year: academicYear,
        fee_structure_id: feeStructureId,
        description: typeof body.description === 'string' ? body.description.trim() || null : null,
        total_amount: MONEY(totalAmount),
        paid_amount: 0,
        status: 'UNPAID',
        due_date: body.due_date ? new Date(body.due_date) : null,
      },
      include: { payments: true },
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'INVOICE_ISSUED',
      entityType: 'STUDENT_INVOICE',
      entityId: invoice.invoice_id,
      details: { invoice_number: invoice.invoice_number, student_id: studentId, total_amount: Number(invoice.total_amount) },
      ip: req.ip,
    });

    // Notify the student's parents.
    try {
      const links = await prisma.studentParent.findMany({ where: { student_id: studentId }, include: { parent: { select: { user_id: true } } } });
      const parentUserIds = links.map((l) => l.parent?.user_id).filter(Boolean);
      const studentUser = await prisma.user.findUnique({ where: { user_id: student.user_id }, select: { user_id: true } });
      const recipients = [...parentUserIds, studentUser?.user_id].filter(Boolean);
      if (recipients.length) {
        await createNotificationsForUsers(prisma, req.app.get('io'), recipients, {
          type: 'PAYMENT',
          title: 'New school invoice',
          content: `Invoice ${invoice.invoice_number} for ${Number(invoice.total_amount)} ETB has been issued.`,
          metadata: { kind: 'INVOICE', invoice_id: invoice.invoice_id },
        });
      }
    } catch (err) {
      logError('Invoice parent notification failed:', err);
    }

    res.status(201).json(serializeInvoice(invoice));
  } catch (error) {
    logError('Create invoice error:', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
}

/**
 * Generate invoices for all active students matching fee structures.
 * POST /api/.../invoices/generate
 * Body: { academic_year?, grade_level?, fee_structure_ids?: [] }
 */
async function generateInvoices(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can generate invoices' });
    }
    const body = req.body || {};
    const academicYear = typeof body.academic_year === 'string' && body.academic_year.trim()
      ? body.academic_year.trim()
      : currentAcademicYear();

    const feeWhere = { is_active: true, academic_year: academicYear };
    if (Array.isArray(body.fee_structure_ids) && body.fee_structure_ids.length) {
      feeWhere.fee_structure_id = { in: body.fee_structure_ids.map(parseId).filter(Boolean) };
    } else if (body.grade_level !== undefined && body.grade_level !== '') {
      const g = Number(body.grade_level);
      if (Number.isInteger(g)) feeWhere.grade_level = { in: [g, 0] };
    }

    const feeStructures = await prisma.feeStructure.findMany({ where: feeWhere });
    if (feeStructures.length === 0) {
      return res.status(400).json({ error: 'No active fee structures found for the given criteria' });
    }

    const studentWhere = {};
    if (body.grade_level !== undefined && body.grade_level !== '' && Number.isInteger(Number(body.grade_level))) {
      studentWhere.grade_level = Number(body.grade_level);
    }
    const students = await prisma.student.findMany({
      where: studentWhere,
      select: { student_id: true, grade_level: true },
      take: 5000,
    });

    let created = 0;
    let skipped = 0;
    const errors = [];

    for (const student of students) {
      const applicable = feeStructures.filter((f) => f.grade_level === 0 || f.grade_level === student.grade_level);
      if (applicable.length === 0) { skipped++; continue; }

      for (const fee of applicable) {
        // Skip if an open invoice already exists for this student+fee+year.
        const existing = await prisma.studentInvoice.findFirst({
          where: {
            student_id: student.student_id,
            academic_year: academicYear,
            fee_structure_id: fee.fee_structure_id,
            status: { in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
          },
        });
        if (existing) { skipped++; continue; }

        try {
          await prisma.studentInvoice.create({
            data: {
              invoice_number: generateInvoiceNumber(),
              student_id: student.student_id,
              academic_year: academicYear,
              fee_structure_id: fee.fee_structure_id,
              description: fee.name,
              total_amount: fee.amount,
              paid_amount: 0,
              status: 'UNPAID',
              due_date: body.due_date && isValidDate(body.due_date) ? new Date(body.due_date) : null,
            },
          });
          created++;
        } catch (err) {
          errors.push({ student_id: student.student_id, fee_structure_id: fee.fee_structure_id, error: err.message });
        }
      }
    }

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'INVOICES_GENERATED',
      entityType: 'STUDENT_INVOICE',
      details: { academic_year: academicYear, created, skipped, fee_structures: feeStructures.length },
      ip: req.ip,
    });

    res.status(201).json({ created, skipped, errors: errors.slice(0, 20), academic_year: academicYear });
  } catch (error) {
    logError('Generate invoices error:', error);
    res.status(500).json({ error: 'Failed to generate invoices' });
  }
}

/**
 * Record a (partial) payment against an invoice.
 * POST /api/.../invoices/:id/payments
 * Body: { amount, payment_method?, reference?, paid_at? }
 */
async function recordInvoicePayment(req, res) {
  try {
    if (req.user.role !== 'FINANCIAL_OFFICER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the Financial Officer can record payments' });
    }
    const invoiceId = parseId(req.params.id);
    if (!invoiceId) return res.status(400).json({ error: 'Invalid invoice ID' });

    const body = req.body || {};
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'A positive payment amount is required' });
    const reference = typeof body.reference === 'string' ? body.reference.trim() : null;
    const paymentMethod = typeof body.payment_method === 'string' ? body.payment_method.trim().toUpperCase() : null;

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.studentInvoice.findUnique({ where: { invoice_id: invoiceId } });
      if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404 });
      if (['PAID', 'CANCELLED'].includes(invoice.status)) {
        throw Object.assign(new Error(`Invoice is already ${invoice.status}`), { statusCode: 400 });
      }

      const balance = MONEY(Number(invoice.total_amount) - Number(invoice.paid_amount));
      if (amount > balance) {
        throw Object.assign(new Error(`Payment exceeds outstanding balance (${balance})`), { statusCode: 400 });
      }
      if (reference) {
        const dup = await tx.invoicePayment.findFirst({ where: { invoice_id: invoiceId, reference } });
        if (dup) throw Object.assign(new Error('This payment reference already exists for this invoice'), { statusCode: 409 });
      }

      const payment = await tx.invoicePayment.create({
        data: {
          invoice_id: invoiceId,
          amount: MONEY(amount),
          payment_method: paymentMethod,
          reference,
          received_by: req.user.user_id,
          paid_at: body.paid_at && isValidDate(body.paid_at) ? new Date(body.paid_at) : new Date(),
        },
      });

      const newPaid = MONEY(Number(invoice.paid_amount) + amount);
      const newTotal = Number(invoice.total_amount);
      const newStatus = newPaid >= newTotal ? 'PAID' : 'PARTIAL';
      const updated = await tx.studentInvoice.update({
        where: { invoice_id: invoiceId },
        data: { paid_amount: newPaid, status: newStatus },
        include: { payments: true, student: { select: { student_id: true } } },
      });

      // Record the receipt as income for reconciliation.
      await tx.incomeTransaction.create({
        data: {
          income_source: 'SCHOOL_FEES',
          amount: MONEY(amount),
          description: `Invoice payment ${invoice.invoice_number}`,
          income_date: payment.paid_at,
          received_by: req.user.user_id,
          reference: reference || `INV-PAY-${invoiceId}-${Date.now()}`,
          payment_method: paymentMethod,
        },
      });

      return { payment, invoice: updated };
    });

    await recordFinanceAudit({
      userId: req.user.user_id,
      action: 'INVOICE_PAYMENT_RECORDED',
      entityType: 'STUDENT_INVOICE',
      entityId: invoiceId,
      details: { amount, reference, payment_method: paymentMethod },
      ip: req.ip,
    });

    // Notify parents/student about payment status.
    try {
      const student = await prisma.student.findUnique({ where: { student_id: result.invoice.student_id }, select: { user_id: true } });
      const links = await prisma.studentParent.findMany({ where: { student_id: result.invoice.student_id }, include: { parent: { select: { user_id: true } } } });
      const recipients = [...links.map((l) => l.parent?.user_id), student?.user_id].filter(Boolean);
      if (recipients.length) {
        await createNotificationsForUsers(prisma, req.app.get('io'), recipients, {
          type: 'PAYMENT',
          title: result.invoice.status === 'PAID' ? 'Invoice paid in full' : 'Payment received',
          content: `Payment of ${amount} ETB recorded for invoice ${result.invoice.invoice_number}. Status: ${result.invoice.status}.`,
          metadata: { kind: 'INVOICE_PAYMENT', invoice_id: invoiceId },
        });
      }
    } catch (err) {
      logError('Invoice payment notification failed:', err);
    }

    res.status(201).json({
      payment: { ...result.payment, amount: Number(result.payment.amount) },
      invoice: serializeInvoice(result.invoice),
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Duplicate payment reference' });
    logError('Record invoice payment error:', error);
    res.status(500).json({ error: 'Failed to record payment' });
  }
}

module.exports = {
  listFeeStructures,
  createFeeStructure,
  updateFeeStructure,
  listInvoices,
  createInvoice,
  generateInvoices,
  recordInvoicePayment,
};
