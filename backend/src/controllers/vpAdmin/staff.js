const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone, validateEmail } = require('../../middleware/validators');


// Non-Academic Staff
exports.getNonAcademicStaff = async (req, res) => {
  try {
    const staff = await prisma.nonAcademicStaff.findMany({
      include: {
        user: {
          select: { full_name: true, first_name: true, middle_name: true, last_name: true, email: true, phone_number: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = staff.map(s => ({
      staff_id: s.staff_id,
      user_id: s.user_id,
      employee_id: s.employee_id,
      full_name: s.user.full_name,
      first_name: s.user.first_name,
      middle_name: s.user.middle_name,
      last_name: s.user.last_name,
      email: s.user.email,
      phone_number: s.user.phone_number,
      role: s.role,
      department: s.department,
      hire_date: s.hire_date,
      salary: s.salary,
      is_active: s.is_active,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get staff error:', error);
    res.status(500).json({ error: 'Failed to fetch staff' });
  }
};


exports.createNonAcademicStaff = async (req, res) => {
  try {
    const { full_name, first_name, middle_name, last_name, email, phone_number, password, role, hire_date } = req.body;

    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    if (!validateEmail(email) || !password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'A valid email and password of at least 8 characters are required.' });
    }
    if (phone_number && !validatePhone(phone_number)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }
    const existingUser = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (existingUser) return res.status(409).json({ error: 'Email is already registered.' });
    const { user, staff } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: email.trim().toLowerCase(),
          phone_number: phone_number || null,
          password_hash: await bcrypt.hash(password, 10),
          role: 'NON_ACADEMIC_STAFF',
          is_active: true,
        },
      });
      const createdStaff = await tx.nonAcademicStaff.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: `STAFF-${Date.now()}`,
          role,
          hire_date: hire_date ? new Date(hire_date) : new Date(),
        },
      });
      return { user: createdUser, staff: createdStaff };
    });

    res.status(201).json({ ...staff, full_name: user.full_name, first_name: user.first_name, middle_name: user.middle_name, last_name: user.last_name, email: user.email, phone_number: user.phone_number });
  } catch (error) {
    logError('Create staff error:', error);
    res.status(500).json({ error: 'Failed to create staff' });
  }
};


exports.updateNonAcademicStaff = async (req, res) => {
  try {
    const { id } = req.params;
    const staffId = parseInt(id, 10);
    const { full_name, first_name, middle_name, last_name, email, phone_number, password, role, hire_date } = req.body;
    const existing = await prisma.nonAcademicStaff.findUnique({ where: { staff_id: staffId }, include: { user: true } });
    if (!existing) return res.status(404).json({ error: 'Staff member not found.' });
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    if (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') {
      return res.status(400).json({ error: 'Phone number must be a string.' });
    }
    if (password && (typeof password !== 'string' || password.length < 8)) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const cleanEmail = email?.trim().toLowerCase() || existing.user.email;
    if (!validateEmail(cleanEmail)) return res.status(400).json({ error: 'A valid email address is required.' });
    if (cleanEmail !== existing.user.email && await prisma.user.findUnique({ where: { email: cleanEmail } })) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : existing.user.phone_number;
    if (phone_number !== undefined && cleanPhone !== existing.user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { user_id: existing.user_id },
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          ...(password ? { password_hash: await bcrypt.hash(password, 10) } : {}),
        },
      });
      return tx.nonAcademicStaff.update({
        where: { staff_id: staffId },
        data: {
          ...(role !== undefined && { role }),
          ...(hire_date !== undefined && { hire_date: hire_date ? new Date(hire_date) : null }),
        },
      });
    });
    res.json(updated);
  } catch (error) {
    logError('Update staff error:', error);
    res.status(500).json({ error: 'Failed to update staff' });
  }
};


exports.toggleStaffStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const staff = await prisma.nonAcademicStaff.update({
      where: { staff_id: parseInt(id) },
      data: { is_active },
    });
    res.json(staff);
  } catch (error) {
    logError('Toggle staff status error:', error);
    res.status(500).json({ error: 'Failed to toggle staff status' });
  }
};


// Staff Attendance
exports.getStaffAttendance = async (req, res) => {
  try {
    const attendance = await prisma.staffAttendance.findMany({
      include: {
        staff: {
          include: {
            user: {
              select: { full_name: true },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
    });

    const formatted = attendance.map(a => ({
      attendance_id: a.attendance_id,
      staff_id: a.staff_id,
      full_name: a.staff?.user?.full_name || 'Unknown',
      date: a.date,
      status: a.status,
      check_in_time: a.check_in_time,
      check_out_time: a.check_out_time,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get attendance error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
};


// Staff Leave Requests
exports.getStaffLeaveRequests = async (req, res) => {
  try {
    const leaveRequests = await prisma.staffLeaveRequest.findMany({
      include: {
        staff: {
          include: {
            user: {
              select: { full_name: true },
            },
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = leaveRequests.map(l => ({
      leave_id: l.leave_id,
      staff_id: l.staff_id,
      full_name: l.staff?.user?.full_name || 'Unknown',
      leave_type: l.leave_type,
      start_date: l.start_date,
      end_date: l.end_date,
      total_days: l.total_days,
      reason: l.reason,
      status: l.status,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get leave requests error:', error);
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
};


exports.approveLeaveRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const leave = await prisma.staffLeaveRequest.update({
      where: { leave_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1, approved_at: new Date() },
    });
    res.json(leave);
  } catch (error) {
    logError('Approve leave request error:', error);
    res.status(500).json({ error: 'Failed to approve leave request' });
  }
};


exports.rejectLeaveRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const leave = await prisma.staffLeaveRequest.update({
      where: { leave_id: parseInt(id) },
      data: { status: 'REJECTED' },
    });
    res.json(leave);
  } catch (error) {
    logError('Reject leave request error:', error);
    res.status(500).json({ error: 'Failed to reject leave request' });
  }
};
