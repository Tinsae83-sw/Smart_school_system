const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone, validateEmail } = require('../../middleware/validators');
const { isAdminUser } = require('../../utils/roleProtection');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../../utils/accountIdentity');

function generatePassword(length = 12) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}


// Non-Academic Staff
exports.getNonAcademicStaff = async (req, res) => {
  try {
    const staff = await prisma.nonAcademicStaff.findMany({
      include: {
        user: {
          select: { full_name: true, first_name: true, middle_name: true, last_name: true, email: true, phone_number: true, role: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    // Administrator accounts are never manageable outside /api/admin/users.
    const visibleStaff = staff.filter(s => !isAdminUser(s.user));

    // SecurityPersonnel has no Prisma relation to User — fetch separately.
    const securityRows = await prisma.securityPersonnel.findMany({
      where: { user_id: { in: visibleStaff.map(s => s.user_id) } },
    });
    const securityMap = new Map(securityRows.map(sp => [sp.user_id, sp]));

    const formatted = visibleStaff.map(s => ({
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
      security: securityMap.get(s.user_id)
        ? {
            shift: securityMap.get(s.user_id).shift,
            patrol_route: securityMap.get(s.user_id).patrol_route,
            assigned_area: securityMap.get(s.user_id).assigned_area,
            security_active: securityMap.get(s.user_id).is_active,
          }
        : null,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get staff error:', error);
    res.status(500).json({ error: 'Failed to fetch staff' });
  }
};


exports.createNonAcademicStaff = async (req, res) => {
  try {
    const { full_name, first_name, middle_name, last_name, email, phone_number, password, role, hire_date, shift, patrol_route, assigned_area } = req.body;

    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanEmail = normalizeEmail(email);
    if (!validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }
    if (password !== undefined && password !== null && password !== '' && (typeof password !== 'string' || password.length < 8)) {
      return res.status(400).json({ error: 'Password must be at least 8 characters when provided.' });
    }
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (phone_number && (!cleanPhone || !validatePhone(cleanPhone))) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }
    const employeeId = `STAFF-${Date.now()}`;
    const generatedPassword = (!password || password === '') ? generatePassword() : null;
    const { user, staff } = await prisma.$transaction(async (tx) => {
      const identityConflict = await findAccountIdentityConflict(tx, {
        email: cleanEmail,
        phone_number: cleanPhone,
      });
      if (identityConflict) {
        const error = new Error(identityConflict.message);
        error.status = 409;
        error.field = identityConflict.field;
        throw error;
      }
      const createdUser = await tx.user.create({
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash: await bcrypt.hash(generatedPassword || password, 10),
          role: 'NON_ACADEMIC_STAFF',
          is_active: true,
          ...(generatedPassword && {
            must_change_password: true,
            temporary_password_expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000),
          }),
        },
      });
      const createdStaff = await tx.nonAcademicStaff.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: employeeId,
          role,
          hire_date: hire_date ? new Date(hire_date) : new Date(),
        },
      });
      if (role === 'SECURITY') {
        await tx.securityPersonnel.create({
          data: {
            user_id: createdUser.user_id,
            employee_id: employeeId,
            shift: shift || 'MORNING',
            patrol_route: patrol_route || null,
            assigned_area: assigned_area || null,
            is_active: true,
          },
        });
      }
      return { user: createdUser, staff: createdStaff };
    }, { isolationLevel: 'Serializable' });

    res.status(201).json({
      ...staff,
      full_name: user.full_name,
      first_name: user.first_name,
      middle_name: user.middle_name,
      last_name: user.last_name,
      email: user.email,
      phone_number: user.phone_number,
      ...(generatedPassword && { temporary_password: generatedPassword }),
    });
  } catch (error) {
    logError('Create staff error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email, phone number, or employee ID is already registered.' });
    }
    res.status(500).json({ error: 'Failed to create staff' });
  }
};


exports.updateNonAcademicStaff = async (req, res) => {
  try {
    const { id } = req.params;
    const staffId = parseInt(id, 10);
    // Personal identity fields (name, email, phone) are managed exclusively by
    // the System Administrator via /api/admin/users; only role, hire date and
    // password reset are editable here.
    const { password, role, hire_date, shift, patrol_route, assigned_area } = req.body;
    const existing = await prisma.nonAcademicStaff.findUnique({ where: { staff_id: staffId }, include: { user: true } });
    if (!existing) return res.status(404).json({ error: 'Staff member not found.' });
    if (isAdminUser(existing.user)) {
      return res.status(403).json({ error: 'Administrator accounts cannot be modified here.' });
    }
    if (password && (typeof password !== 'string' || password.length < 8)) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (password) {
        await tx.user.update({
          where: { user_id: existing.user_id },
          data: { password_hash: await bcrypt.hash(password, 10) },
        });
      }
      const staffRow = await tx.nonAcademicStaff.update({
        where: { staff_id: staffId },
        data: {
          ...(role !== undefined && { role }),
          ...(hire_date !== undefined && { hire_date: hire_date ? new Date(hire_date) : null }),
        },
      });

      // Keep the SecurityPersonnel profile in sync with the staff role.
      const finalRole = staffRow.role;
      const existingSecurity = await tx.securityPersonnel.findUnique({
        where: { user_id: existing.user_id },
      });
      if (finalRole === 'SECURITY') {
        const securityData = {
          ...(shift !== undefined && { shift }),
          ...(patrol_route !== undefined && { patrol_route }),
          ...(assigned_area !== undefined && { assigned_area }),
        };
        if (existingSecurity) {
          await tx.securityPersonnel.update({
            where: { security_id: existingSecurity.security_id },
            data: { ...securityData, is_active: staffRow.is_active },
          });
        } else {
          await tx.securityPersonnel.create({
            data: {
              user_id: existing.user_id,
              employee_id: existing.employee_id,
              shift: shift || 'MORNING',
              patrol_route: patrol_route || null,
              assigned_area: assigned_area || null,
              is_active: staffRow.is_active,
            },
          });
        }
      } else if (existingSecurity && existingSecurity.is_active) {
        await tx.securityPersonnel.update({
          where: { security_id: existingSecurity.security_id },
          data: { is_active: false },
        });
      }
      return staffRow;
    });
    res.json(updated);
  } catch (error) {
    logError('Update staff error:', error);
    res.status(500).json({ error: 'Failed to update staff' });
  }
};


exports.deleteNonAcademicStaff = async (req, res) => {
  try {
    const staffId = parseInt(req.params.id, 10);
    const existing = await prisma.nonAcademicStaff.findUnique({
      where: { staff_id: staffId },
      include: { user: { select: { user_id: true, role: true, full_name: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Staff member not found.' });
    if (isAdminUser(existing.user)) {
      return res.status(403).json({ error: 'Administrator accounts cannot be deleted here.' });
    }
    if (existing.user_id === req.user.user_id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    await prisma.$transaction(async (tx) => {
      // SecurityPersonnel has no FK relation — remove it explicitly to avoid orphans.
      await tx.securityPersonnel.deleteMany({ where: { user_id: existing.user_id } });
      await tx.nonAcademicStaff.delete({ where: { staff_id: staffId } });
      await tx.user.delete({ where: { user_id: existing.user_id } });
    });

    res.status(204).send();
  } catch (error) {
    logError('Delete staff error:', error);
    if (error?.code === 'P2003' || error?.code === 'P2014') {
      return res.status(409).json({ error: 'This staff member has related records and cannot be deleted. Deactivate the account instead.' });
    }
    res.status(500).json({ error: 'Failed to delete staff member' });
  }
};


exports.toggleStaffStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const existing = await prisma.nonAcademicStaff.findUnique({
      where: { staff_id: parseInt(id) },
      include: { user: { select: { role: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Staff member not found.' });
    if (isAdminUser(existing.user)) {
      return res.status(403).json({ error: 'Administrator accounts cannot be modified here.' });
    }
    const staff = await prisma.$transaction(async (tx) => {
      const updated = await tx.nonAcademicStaff.update({
        where: { staff_id: parseInt(id) },
        data: { is_active },
      });
      await tx.securityPersonnel.updateMany({
        where: { user_id: existing.user_id },
        data: { is_active },
      });
      return updated;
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
