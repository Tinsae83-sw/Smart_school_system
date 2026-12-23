const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Non-Academic Staff
exports.getNonAcademicStaff = async (req, res) => {
  try {
    const staff = await prisma.nonAcademicStaff.findMany({
      include: {
        user: {
          select: { full_name: true, email: true, phone_number: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = staff.map(s => ({
      staff_id: s.staff_id,
      user_id: s.user_id,
      employee_id: s.employee_id,
      full_name: s.user.full_name,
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
    const { full_name, email, phone_number, password, ...staffData } = req.body;

    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'A password of at least 8 characters is required' });
    }

    // Create user first
    const user = await prisma.user.create({
      data: {
        full_name,
        email,
        phone_number: phone_number || null,
        password_hash: await bcrypt.hash(password, 10),
        role: 'NON_ACADEMIC_STAFF',
      },
    });

    // Then create staff record
    const staff = await prisma.nonAcademicStaff.create({
      data: {
        user_id: user.user_id,
        employee_id: `STAFF-${Date.now()}`,
        ...staffData,
      },
    });

    res.status(201).json(staff);
  } catch (error) {
    logError('Create staff error:', error);
    res.status(500).json({ error: 'Failed to create staff' });
  }
};


exports.updateNonAcademicStaff = async (req, res) => {
  try {
    const { id } = req.params;
    const staff = await prisma.nonAcademicStaff.update({
      where: { staff_id: parseInt(id) },
      data: req.body,
    });
    res.json(staff);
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
