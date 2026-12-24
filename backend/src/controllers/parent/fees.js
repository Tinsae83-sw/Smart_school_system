const { prisma, logError, getParentId } = require('./shared');
const { createNotificationsForUsers } = require('../../utils/notificationEvents');

// ============================================
// 12. SCHOOL FEE & PAYMENT MANAGEMENT (MOCK / READ-ONLY)
// ============================================

exports.getFeeStructure = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: parseInt(childId) },
      select: { grade_level: true }
    });
    const gradeLevels = student?.grade_level ? [0, student.grade_level] : undefined;

    const feeStructure = await prisma.schoolFee.findMany({
      where: {
        is_active: true,
        ...(gradeLevels && { grade_level: { in: gradeLevels } })
      },
      orderBy: { fee_id: 'asc' }
    });

    // Get payments to calculate paid amount
    const payments = await prisma.payment.findMany({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId),
        status: 'COMPLETED'
      }
    });

    const totalPaid = payments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const totalFees = feeStructure.reduce((sum, f) => sum + parseFloat(f.amount), 0);
    const balance = totalFees - totalPaid;

    // Format for frontend
    res.json({
      fees: feeStructure.map(f => ({
        fee_id: f.fee_id,
        name: f.fee_name,
        amount: parseFloat(f.amount),
        currency: f.currency,
        term: f.academic_year,
        description: f.description
      })),
      totalFees,
      totalPaid,
      balance,
      currency: 'ETB'
    });
  } catch (error) {
    logError('Error in getFeeStructure:', error);
    res.status(500).json({ error: 'Failed to fetch fee structure' });
  }
};

exports.getPaymentHistory = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const payments = await prisma.payment.findMany({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      orderBy: { created_at: 'desc' }
    });

    // Return array format for frontend
    res.json(payments.map(p => ({
      payment_id: p.payment_id,
      amount: parseFloat(p.amount),
      currency: p.currency,
      status: p.status,
      payment_method: p.payment_method,
      transaction_id: p.transaction_id,
      receipt_url: p.receipt_url,
      created_at: p.created_at
    })));
  } catch (error) {
    logError('Error in getPaymentHistory:', error);
    res.status(500).json({ error: 'Failed to fetch payment history' });
  }
};

exports.getOutstandingBalance = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock balance calculation
    const balance = {
      total_fees: 17000,
      total_paid: 13000,
      outstanding_balance: 4000,
      currency: 'ETB',
      overdue_amount: 0,
      next_due_date: '2025-11-01'
    };

    res.json({ balance });
  } catch (error) {
    logError('Error in getOutstandingBalance:', error);
    res.status(500).json({ error: 'Failed to fetch outstanding balance' });
  }
};

exports.processPayment = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);
    const { amount, payment_method } = req.body;

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' });
    }

    // Generate transaction ID
    const transactionId = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Create payment record
    const payment = await prisma.payment.create({
      data: {
        parent_id: parentId,
        student_id: parseInt(childId),
        amount: amount,
        currency: 'ETB',
        payment_method: payment_method,
        transaction_id: transactionId,
        status: 'COMPLETED',
        receipt_url: `/api/parent/children/${childId}/payments/${transactionId}/receipt`
      }
    });

    try {
      const financeUsers = await prisma.user.findMany({
        where: { role: 'FINANCIAL_OFFICER', is_active: true },
        select: { user_id: true },
      });
      await createNotificationsForUsers(
        prisma,
        req.app.get('io'),
        financeUsers.map((user) => user.user_id),
        {
          type: 'PAYMENT',
          title: 'Payment received',
          content: `A payment of ${amount} ETB was received for student #${childId}.`,
          metadata: { payment_id: payment.payment_id, student_id: Number(childId) },
        }
      );
    } catch (notificationError) {
      logError('Payment notification delivery failed:', notificationError);
    }

    res.json({
      success: true,
      payment: {
        payment_id: payment.payment_id,
        amount: parseFloat(payment.amount),
        currency: payment.currency,
        status: payment.status,
        payment_method: payment.payment_method,
        transaction_id: payment.transaction_id,
        receipt_url: payment.receipt_url,
        created_at: payment.created_at
      }
    });
  } catch (error) {
    logError('Error processing payment:', error);
    res.status(500).json({ error: 'Failed to process payment' });
  }
};

exports.generateFeeReceipt = async (req, res) => {
  try {
    const { childId, paymentId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-payment${paymentId}.pdf`);
    res.send('Mock fee receipt PDF');
  } catch (error) {
    logError('Error in generateFeeReceipt:', error);
    res.status(500).json({ error: 'Failed to generate fee receipt' });
  }
};

exports.requestFeeClarification = async (req, res) => {
  try {
    const { subject, content, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const sender_id = parent.user_id;

    // Find VP Admin
    const vpAdmin = await prisma.vPAdministration.findFirst();
    if (!vpAdmin) {
      return res.status(404).json({ error: 'VP Administration not found' });
    }

    const message = await prisma.message.create({
      data: {
        sender_id,
        receiver_id: vpAdmin.user_id,
        content: `[FEE INQUIRY] ${subject}: ${content}`
      }
    });

    res.json({
      message_id: message.message_id,
      status: 'SENT',
      timestamp: message.timestamp
    });
  } catch (error) {
    logError('Error in requestFeeClarification:', error);
    res.status(500).json({ error: 'Failed to request fee clarification' });
  }
};
