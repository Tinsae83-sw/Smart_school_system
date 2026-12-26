const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { notifySubmission } = require('../utils/communicationNotifications');

const ALLOWED_LEAVE_ROLES = ['VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD', 'TEACHER'];
const ALLOWED_LEAVE_TYPES = new Set(['ANNUAL', 'SICK', 'EMERGENCY', 'MATERNITY', 'PATERNITY']);
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseDateOnlyUtc(value) {
  if (typeof value !== 'string' || !DATE_ONLY_REGEX.test(value.trim())) return null;
  const trimmed = value.trim();
  const [year, month, day] = trimmed.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function getTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function submitLeaveRequest(req, res) {
  try {
    const userId = req.user?.user_id;
    const role = req.user?.role;
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!ALLOWED_LEAVE_ROLES.includes(role)) {
      return res.status(403).json({ error: 'Your role cannot submit staff leave requests.' });
    }

    const leaveType = String(req.body?.leave_type || '').trim().toUpperCase();
    if (!ALLOWED_LEAVE_TYPES.has(leaveType)) {
      return res.status(400).json({
        error: 'leave_type must be one of ANNUAL, SICK, EMERGENCY, MATERNITY, PATERNITY.',
      });
    }

    const startDate = parseDateOnlyUtc(req.body?.start_date);
    const endDate = parseDateOnlyUtc(req.body?.end_date);
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'start_date and end_date must be valid YYYY-MM-DD dates.' });
    }

    const today = getTodayUtc();
    if (startDate.getTime() < today.getTime()) {
      return res.status(400).json({ error: 'Start date cannot be in the past.' });
    }
    if (endDate.getTime() < startDate.getTime()) {
      return res.status(400).json({ error: 'End date cannot be before start date.' });
    }

    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Reason must be at least 3 characters.' });
    }

    const overlapping = await prisma.staffLeaveRequest.findFirst({
      where: {
        user_id: userId,
        status: { in: ['PENDING', 'APPROVED'] },
        start_date: { lte: endDate },
        end_date: { gte: startDate },
      },
      select: { leave_id: true, start_date: true, end_date: true, status: true },
    });
    if (overlapping) {
      return res.status(409).json({
        error: 'Leave request overlaps with an existing pending or approved leave request.',
      });
    }

    const totalDays = Math.round((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1;
    const leaveRequest = await prisma.staffLeaveRequest.create({
      data: {
        user_id: userId,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        total_days: totalDays,
        reason,
        status: 'PENDING',
      },
    });

    const principals = await prisma.user.findMany({
      where: { role: 'PRINCIPAL', is_active: true },
      select: { user_id: true },
    });
    await Promise.all(
      principals.map((principal) =>
        notifySubmission({
          recipientId: principal.user_id,
          actorId: userId,
          event: 'STAFF_LEAVE_SUBMITTED',
          title: 'New staff leave request',
          content: `${req.user?.full_name || 'A staff member'} requested ${totalDays} day(s) of ${leaveType} leave.`,
          linkPath: '/principal/grievances',
          recordId: leaveRequest.leave_id,
        })
      )
    );

    return res.status(201).json(leaveRequest);
  } catch (error) {
    logError('Submit leave request error:', error);
    return res.status(500).json({ error: 'Failed to submit leave request.' });
  }
}

async function getMyLeaveRequests(req, res) {
  try {
    const userId = req.user?.user_id;
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const requests = await prisma.staffLeaveRequest.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
    });
    res.set('Cache-Control', 'no-store');
    return res.json(requests);
  } catch (error) {
    logError('Get own leave requests error:', error);
    return res.status(500).json({ error: 'Failed to load leave requests.' });
  }
}

async function cancelMyLeaveRequest(req, res) {
  try {
    const userId = req.user?.user_id;
    const leaveId = Number(req.params.id);
    if (!Number.isInteger(userId)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!Number.isSafeInteger(leaveId) || leaveId <= 0) {
      return res.status(400).json({ error: 'Invalid leave request ID.' });
    }

    const existing = await prisma.staffLeaveRequest.findUnique({
      where: { leave_id: leaveId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }
    if (existing.user_id !== userId) {
      return res.status(403).json({ error: 'You can only cancel your own leave requests.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Cannot cancel a leave request that is ${existing.status}.` });
    }

    const updated = await prisma.staffLeaveRequest.update({
      where: { leave_id: leaveId },
      data: { status: 'CANCELLED' },
    });
    return res.json(updated);
  } catch (error) {
    logError('Cancel leave request error:', error);
    return res.status(500).json({ error: 'Failed to cancel leave request.' });
  }
}

module.exports = {
  ALLOWED_LEAVE_ROLES,
  ALLOWED_LEAVE_TYPES,
  submitLeaveRequest,
  getMyLeaveRequests,
  cancelMyLeaveRequest,
};
