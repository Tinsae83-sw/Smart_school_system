const { prisma, logError, parsePositiveInt, normalizeTrimmedString, getPrincipalId, recordAuditLog } = require('./shared');
const { notifyDecision } = require('../../utils/communicationNotifications');


// ==================== STAFF WELFARE ====================

/**
 * Get Staff Leave Requests
 * GET /api/principal/staff/leave
 */
async function getStaffLeaveRequests(req, res) {
  try {
    const { status } = req.query;

    const leaveRequests = await prisma.staffLeaveRequest.findMany({
      where: {
        status: status || undefined
      },
      orderBy: { created_at: 'desc' }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(leaveRequests.map(l => l.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = leaveRequests.map(l => ({
      ...l,
      user: userMap.get(l.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff leave requests error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve Senior Staff Leave
 * PUT /api/principal/staff/leave/:id/approve
 */
async function approveStaffLeave(req, res) {
  try {
    const leaveId = parsePositiveInt(req.params.id);
    if (!leaveId) {
      return res.status(400).json({ error: 'Invalid leave request ID' });
    }
    if (typeof req.body?.approval !== 'boolean') {
      return res.status(400).json({ error: 'approval must be a boolean (true to approve, false to reject).' });
    }
    const { approval, rejection_reason } = req.body;
    const cleanReason = normalizeTrimmedString(rejection_reason);
    if (!approval && (!cleanReason || cleanReason.length < 3)) {
      return res.status(400).json({ error: 'Rejection reason (at least 3 characters) is required when rejecting leave.' });
    }

    const existing = await prisma.staffLeaveRequest.findUnique({ where: { leave_id: leaveId } });
    if (!existing) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    if (existing.user_id === req.user?.user_id) {
      return res.status(403).json({ error: 'You cannot approve or reject your own leave request.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Leave request is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const leaveRequest = await prisma.staffLeaveRequest.update({
      where: { leave_id: leaveId },
      data: {
        status: approval ? 'APPROVED' : 'REJECTED',
        approved_by: principalId,
        approved_at: new Date(),
        rejection_reason: approval ? null : cleanReason
      }
    });

    await notifyDecision({
      recipientId: existing.user_id,
      actorId: principalId,
      event: approval ? 'STAFF_LEAVE_APPROVED' : 'STAFF_LEAVE_REJECTED',
      title: approval ? 'Leave request approved' : 'Leave request rejected',
      content: approval
        ? `Your ${existing.leave_type} leave request (${existing.total_days} day(s)) was approved.`
        : `Your ${existing.leave_type} leave request was rejected. Reason: ${cleanReason}`,
      linkPath: '/leave',
      recordId: leaveId,
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_STAFF_LEAVE' : 'REJECT_STAFF_LEAVE', {
      leave_id: leaveId,
      user_id: existing.user_id,
      rejection_reason: approval ? null : cleanReason,
    }, req);

    return res.json({
      message: `Leave request ${approval ? 'approved' : 'rejected'} successfully`,
      leaveRequest
    });
  } catch (error) {
    logError('Approve staff leave error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Staff Transfers
 * GET /api/principal/staff/transfers
 */
async function getStaffTransfers(req, res) {
  try {
    const { status } = req.query;

    const transfers = await prisma.staffTransfer.findMany({
      where: {
        status: status || undefined
      },
      orderBy: { created_at: 'desc' }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(transfers.map(t => t.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = transfers.map(t => ({
      ...t,
      user: userMap.get(t.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff transfers error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve Staff Transfer
 * PUT /api/principal/staff/transfers/:id/approve
 */
async function approveStaffTransfer(req, res) {
  try {
    const transferId = parsePositiveInt(req.params.id);
    if (!transferId) {
      return res.status(400).json({ error: 'Invalid transfer ID' });
    }
    const approval = req.body?.approval !== false;

    const existing = await prisma.staffTransfer.findUnique({ where: { transfer_id: transferId } });
    if (!existing) {
      return res.status(404).json({ error: 'Staff transfer request not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Staff transfer is already ${existing.status}.` });
    }

    const principalId = await getPrincipalId(req);
    const transfer = await prisma.staffTransfer.update({
      where: { transfer_id: transferId },
      data: {
        status: approval ? 'COMPLETED' : 'REJECTED',
        approved_by: principalId,
        approved_at: new Date()
      }
    });

    await recordAuditLog(principalId, approval ? 'APPROVE_STAFF_TRANSFER' : 'REJECT_STAFF_TRANSFER', {
      transfer_id: transferId,
      user_id: existing.user_id,
      destination_school: existing.destination_school || null
    }, req);

    return res.json({
      message: `Staff transfer ${approval ? 'approved' : 'rejected'} successfully`,
      transfer
    });
  } catch (error) {
    logError('Approve staff transfer error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getStaffLeaveRequests,
  approveStaffLeave,
  getStaffTransfers,
  approveStaffTransfer,
};
