const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { notifyAudience } = require('../utils/schoolCommunications');

// Dashboard
exports.getDashboard = async (req, res) => {
  try {
    const [totalAssets, totalFacilities, totalStaff, disciplineCases, inventoryItems, pendingRequests, budgetData, facilityBookings, maintenanceRequests] = await Promise.all([
      prisma.assetInventory.count(),
      prisma.facility.count(),
      prisma.nonAcademicStaff.count(),
      prisma.incident.count({ where: { status: { not: 'CLOSED' } } }),
      prisma.inventory.count(),
      prisma.purchaseRequest.count({ where: { status: 'PENDING' } }),
      prisma.budget.findFirst({ orderBy: { academic_year: 'desc' } }),
      prisma.facilityBooking.count({ 
        where: { 
          booking_date: { gte: new Date(new Date().setDate(new Date().getDate() - 7)) }
        }
      }),
      prisma.facilityMaintenance.count({ where: { status: 'PENDING' } }),
    ]);

    // Calculate budget utilization
    const budgetRemaining = budgetData?.remaining_amount || 0;
    const budgetTotal = budgetData?.total_amount || 1;
    const budgetUtilization = budgetTotal > 0 ? Math.round(((budgetTotal - budgetRemaining) / budgetTotal) * 100) : 0;

    res.json({
      total_assets: totalAssets,
      total_facilities: totalFacilities,
      total_staff: totalStaff,
      discipline_cases: disciplineCases,
      inventory_items: inventoryItems,
      pending_requests: pendingRequests,
      budget_remaining: budgetRemaining,
      budget_utilization: budgetUtilization,
      facility_bookings_this_week: facilityBookings,
      pending_maintenance: maintenanceRequests,
    });
  } catch (error) {
    logError('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
};

// Assets
exports.getAssets = async (req, res) => {
  try {
    const assets = await prisma.assetInventory.findMany({
      orderBy: { created_at: 'desc' },
    });
    res.json(assets);
  } catch (error) {
    logError('Get assets error:', error);
    res.status(500).json({ error: 'Failed to fetch assets' });
  }
};

exports.createAsset = async (req, res) => {
  try {
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.purchase_date && typeof data.purchase_date === 'string') {
      data.purchase_date = new Date(data.purchase_date);
    }
    if (data.warranty_expiry && typeof data.warranty_expiry === 'string') {
      data.warranty_expiry = new Date(data.warranty_expiry);
    }
    
    const asset = await prisma.assetInventory.create({
      data,
    });
    res.status(201).json(asset);
  } catch (error) {
    logError('Create asset error:', error);
    res.status(500).json({ error: 'Failed to create asset', details: error.message });
  }
};

exports.updateAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.purchase_date && typeof data.purchase_date === 'string') {
      data.purchase_date = new Date(data.purchase_date);
    }
    
    // Remove fields that don't exist in the schema
    delete data.description;
    
    const asset = await prisma.assetInventory.update({
      where: { asset_id: parseInt(id) },
      data,
    });
    res.json(asset);
  } catch (error) {
    logError('Update asset error:', error);
    res.status(500).json({ error: 'Failed to update asset', details: error.message });
  }
};

exports.deleteAsset = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.assetInventory.delete({
      where: { asset_id: parseInt(id) },
    });
    res.status(204).send();
  } catch (error) {
    logError('Delete asset error:', error);
    res.status(500).json({ error: 'Failed to delete asset' });
  }
};

// Facilities
exports.getFacilities = async (req, res) => {
  try {
    const facilities = await prisma.facility.findMany({
      orderBy: { facility_name: 'asc' },
    });
    res.json(facilities);
  } catch (error) {
    logError('Get facilities error:', error);
    res.status(500).json({ error: 'Failed to fetch facilities' });
  }
};

exports.createFacility = async (req, res) => {
  try {
    const facility = await prisma.facility.create({
      data: req.body,
    });
    res.status(201).json(facility);
  } catch (error) {
    logError('Create facility error:', error);
    res.status(500).json({ error: 'Failed to create facility' });
  }
};

exports.updateFacility = async (req, res) => {
  try {
    const { id } = req.params;
    const facility = await prisma.facility.update({
      where: { facility_id: parseInt(id) },
      data: req.body,
    });
    res.json(facility);
  } catch (error) {
    logError('Update facility error:', error);
    res.status(500).json({ error: 'Failed to update facility' });
  }
};

exports.deleteFacility = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.facility.delete({
      where: { facility_id: parseInt(id) },
    });
    res.status(204).send();
  } catch (error) {
    logError('Delete facility error:', error);
    res.status(500).json({ error: 'Failed to delete facility' });
  }
};

// Facility Bookings
exports.getFacilityBookings = async (req, res) => {
  try {
    const bookings = await prisma.facilityBooking.findMany({
      include: {
        facility: {
          select: { facility_name: true },
        },
      },
      orderBy: { booking_date: 'desc' },
    });

    const formatted = bookings.map(b => ({
      ...b,
      facility_name: b.facility?.facility_name || 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
};

exports.approveBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await prisma.facilityBooking.update({
      where: { booking_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1 },
    });
    res.json(booking);
  } catch (error) {
    logError('Approve booking error:', error);
    res.status(500).json({ error: 'Failed to approve booking' });
  }
};

exports.rejectBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await prisma.facilityBooking.update({
      where: { booking_id: parseInt(id) },
      data: { status: 'REJECTED' },
    });
    res.json(booking);
  } catch (error) {
    logError('Reject booking error:', error);
    res.status(500).json({ error: 'Failed to reject booking' });
  }
};

// Facility Maintenance
exports.getFacilityMaintenance = async (req, res) => {
  try {
    const maintenance = await prisma.facilityMaintenance.findMany({
      include: {
        facility: {
          select: { facility_name: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = maintenance.map(m => ({
      ...m,
      facility_name: m.facility?.facility_name || 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get maintenance error:', error);
    res.status(500).json({ error: 'Failed to fetch maintenance requests' });
  }
};

// Budget
exports.getBudgets = async (req, res) => {
  try {
    const budgets = await prisma.budget.findMany({
      orderBy: { academic_year: 'desc' },
    });
    res.json(budgets);
  } catch (error) {
    logError('Get budgets error:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
};

// Expenditures
exports.getExpenditures = async (req, res) => {
  try {
    const expenditures = await prisma.expenditure.findMany({
      orderBy: { expenditure_date: 'desc' },
    });
    res.json(expenditures);
  } catch (error) {
    logError('Get expenditures error:', error);
    res.status(500).json({ error: 'Failed to fetch expenditures' });
  }
};

exports.createExpenditure = async (req, res) => {
  try {
    const expenditure = await prisma.expenditure.create({
      data: req.body,
    });
    res.status(201).json(expenditure);
  } catch (error) {
    logError('Create expenditure error:', error);
    res.status(500).json({ error: 'Failed to create expenditure' });
  }
};

// Income
exports.getIncome = async (req, res) => {
  try {
    const income = await prisma.incomeTransaction.findMany({
      orderBy: { income_date: 'desc' },
    });
    res.json(income);
  } catch (error) {
    logError('Get income error:', error);
    res.status(500).json({ error: 'Failed to fetch income' });
  }
};

exports.createIncome = async (req, res) => {
  try {
    const income = await prisma.incomeTransaction.create({
      data: req.body,
    });
    res.status(201).json(income);
  } catch (error) {
    logError('Create income error:', error);
    res.status(500).json({ error: 'Failed to create income' });
  }
};

// Purchase Requests
exports.getPurchaseRequests = async (req, res) => {
  try {
    const requests = await prisma.purchaseRequest.findMany({
      include: {
        supplier: {
          select: { supplier_name: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const formatted = requests.map(r => ({
      ...r,
      requested_by: r.requested_by ? `User ${r.requested_by}` : 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get purchase requests error:', error);
    res.status(500).json({ error: 'Failed to fetch purchase requests' });
  }
};

exports.createPurchaseRequest = async (req, res) => {
  try {
    const request = await prisma.purchaseRequest.create({
      data: {
        ...req.body,
        request_number: `PR-${Date.now()}`,
        requested_by: req.user?.id || 1,
      },
    });
    res.status(201).json(request);
  } catch (error) {
    logError('Create purchase request error:', error);
    res.status(500).json({ error: 'Failed to create purchase request' });
  }
};

exports.approvePurchaseRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const request = await prisma.purchaseRequest.update({
      where: { request_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1, approved_at: new Date() },
    });
    res.json(request);
  } catch (error) {
    logError('Approve purchase request error:', error);
    res.status(500).json({ error: 'Failed to approve purchase request' });
  }
};

exports.rejectPurchaseRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const request = await prisma.purchaseRequest.update({
      where: { request_id: parseInt(id) },
      data: { status: 'REJECTED' },
    });
    res.json(request);
  } catch (error) {
    logError('Reject purchase request error:', error);
    res.status(500).json({ error: 'Failed to reject purchase request' });
  }
};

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
    const { full_name, email, password, ...staffData } = req.body;

    // Create user first
    const user = await prisma.user.create({
      data: {
        full_name,
        email,
        password_hash: password, // In production, hash this!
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

// Incidents
exports.getIncidents = async (req, res) => {
  try {
    const incidents = await prisma.incident.findMany({
      orderBy: { created_at: 'desc' },
    });

    const reporterIds = [...new Set(incidents.map(i => i.reported_by).filter(Boolean))];
    const reporters = await prisma.user.findMany({
      where: { user_id: { in: reporterIds } },
      select: { user_id: true, full_name: true },
    });
    const reporterMap = new Map(reporters.map(u => [u.user_id, u.full_name]));

    res.json(incidents.map(i => ({
      ...i,
      reported_by_name: reporterMap.get(i.reported_by) || null,
    })));
  } catch (error) {
    logError('Get incidents error:', error);
    res.status(500).json({ error: 'Failed to fetch incidents' });
  }
};

exports.createIncident = async (req, res) => {
  try {
    const {
      incident_type,
      incident_date,
      incident_time,
      involved_person_name,
      involved_person_type,
      description,
      location,
      witnesses,
      priority,
      severity,
      immediate_action,
      follow_up_required,
      evidence_notes,
      resolution_notes,
      reporter_contact
    } = req.body;

    const incident = await prisma.incident.create({
      data: {
        incident_type,
        incident_date: incident_date ? new Date(incident_date) : new Date(),
        incident_time: incident_time ? new Date(`2000-01-01T${incident_time}`) : null,
        involved_person_name,
        involved_person_type,
        description,
        location,
        witnesses: Array.isArray(witnesses) ? witnesses : witnesses.split(',').map(w => w.trim()),
        priority,
        severity,
        immediate_action,
        follow_up_required,
        evidence_notes,
        resolution_notes,
        reporter_contact,
        reported_by: req.user?.user_id ?? req.user?.id ?? 1,
      },
    });
    res.status(201).json(incident);
  } catch (error) {
    logError('Create incident error:', error);
    res.status(500).json({ error: 'Failed to create incident' });
  }
};

exports.updateIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      incident_type,
      incident_date,
      incident_time,
      involved_person_name,
      involved_person_type,
      description,
      location,
      witnesses,
      priority,
      severity,
      immediate_action,
      follow_up_required,
      evidence_notes,
      resolution_notes,
      reporter_contact
    } = req.body;

    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: {
        incident_type,
        incident_date: incident_date ? new Date(incident_date) : new Date(),
        incident_time: incident_time ? new Date(`2000-01-01T${incident_time}`) : null,
        involved_person_name,
        involved_person_type,
        description,
        location,
        witnesses: Array.isArray(witnesses) ? witnesses : witnesses.split(',').map(w => w.trim()),
        priority,
        severity,
        immediate_action,
        follow_up_required,
        evidence_notes,
        resolution_notes,
        reporter_contact,
      },
    });
    res.json(incident);
  } catch (error) {
    logError('Update incident error:', error);
    res.status(500).json({ error: 'Failed to update incident' });
  }
};

exports.deleteIncident = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.incident.delete({
      where: { incident_id: parseInt(id) },
    });
    res.json({ message: 'Incident deleted successfully' });
  } catch (error) {
    logError('Delete incident error:', error);
    res.status(500).json({ error: 'Failed to delete incident' });
  }
};

exports.resolveIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: { status: 'RESOLVED', resolved_by: req.user?.id || 1, resolved_at: new Date() },
    });
    res.json(incident);
  } catch (error) {
    logError('Resolve incident error:', error);
    res.status(500).json({ error: 'Failed to resolve incident' });
  }
};

exports.closeIncident = async (req, res) => {
  try {
    const { id } = req.params;
    const incident = await prisma.incident.update({
      where: { incident_id: parseInt(id) },
      data: { status: 'CLOSED' },
    });
    res.json(incident);
  } catch (error) {
    logError('Close incident error:', error);
    res.status(500).json({ error: 'Failed to close incident' });
  }
};

// Disciplinary Actions
exports.getDisciplinaryActions = async (req, res) => {
  try {
    const actions = await prisma.disciplinaryAction.findMany({
      orderBy: { created_at: 'desc' },
    });

    // Fetch student names separately since there's no relation defined
    const studentIds = [...new Set(actions.map(a => a.student_id).filter(Boolean))];
    const students = await prisma.student.findMany({
      where: { student_id: { in: studentIds } },
      include: {
        user: {
          select: { full_name: true },
        },
      },
    });

    const studentMap = new Map(students.map(s => [s.student_id, s.user?.full_name || 'Unknown']));

    const formatted = actions.map(a => ({
      action_id: a.action_id,
      student_name: studentMap.get(a.student_id) || 'Unknown',
      action_type: a.action_type,
      reason: a.reason,
      start_date: a.start_date,
      end_date: a.end_date,
      duration_days: a.duration_days,
      status: a.status,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get disciplinary actions error:', error);
    res.status(500).json({ error: 'Failed to fetch disciplinary actions' });
  }
};

exports.createDisciplinaryAction = async (req, res) => {
  try {
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.start_date && typeof data.start_date === 'string') {
      data.start_date = new Date(data.start_date);
    }
    if (data.end_date && typeof data.end_date === 'string') {
      data.end_date = new Date(data.end_date);
    }
    
    const action = await prisma.disciplinaryAction.create({
      data: {
        ...data,
        recommended_by: req.user?.id || 1, // Fallback to user ID 1 for development
      },
    });
    res.status(201).json(action);
  } catch (error) {
    logError('Create disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to create disciplinary action' });
  }
};

exports.updateDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };
    
    // Convert date strings to Date objects
    if (data.start_date && typeof data.start_date === 'string') {
      data.start_date = new Date(data.start_date);
    }
    if (data.end_date && typeof data.end_date === 'string') {
      data.end_date = new Date(data.end_date);
    }
    
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data,
    });
    res.json(action);
  } catch (error) {
    logError('Update disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to update disciplinary action' });
  }
};

exports.deleteDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.disciplinaryAction.delete({
      where: { action_id: parseInt(id) },
    });
    res.json({ message: 'Disciplinary action deleted successfully' });
  } catch (error) {
    logError('Delete disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to delete disciplinary action' });
  }
};

exports.approveDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data: { status: 'APPROVED', approved_by: req.user?.id || 1 },
    });
    res.json(action);
  } catch (error) {
    logError('Approve disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to approve disciplinary action' });
  }
};

exports.completeDisciplinaryAction = async (req, res) => {
  try {
    const { id } = req.params;
    const action = await prisma.disciplinaryAction.update({
      where: { action_id: parseInt(id) },
      data: { status: 'COMPLETED' },
    });
    res.json(action);
  } catch (error) {
    logError('Complete disciplinary action error:', error);
    res.status(500).json({ error: 'Failed to complete disciplinary action' });
  }
};

// Inventory
exports.getInventory = async (req, res) => {
  try {
    const inventory = await prisma.inventory.findMany({
      orderBy: { item_name: 'asc' },
    });
    res.json(inventory);
  } catch (error) {
    logError('Get inventory error:', error);
    res.status(500).json({ error: 'Failed to fetch inventory' });
  }
};

exports.createInventory = async (req, res) => {
  try {
    const item = await prisma.inventory.create({
      data: {
        ...req.body,
        item_code: `INV-${Date.now()}`,
      },
    });
    res.status(201).json(item);
  } catch (error) {
    logError('Create inventory error:', error);
    res.status(500).json({ error: 'Failed to create inventory item' });
  }
};

exports.updateInventory = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await prisma.inventory.update({
      where: { inventory_id: parseInt(id) },
      data: req.body,
    });
    res.json(item);
  } catch (error) {
    logError('Update inventory error:', error);
    res.status(500).json({ error: 'Failed to update inventory' });
  }
};

// Inventory Transactions
exports.getInventoryTransactions = async (req, res) => {
  try {
    const transactions = await prisma.inventoryTransaction.findMany({
      include: {
        inventory: {
          select: { item_name: true },
        },
      },
      orderBy: { transaction_date: 'desc' },
    });

    const formatted = transactions.map(t => ({
      ...t,
      item_name: t.inventory?.item_name || 'Unknown',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get inventory transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch inventory transactions' });
  }
};

exports.createInventoryTransaction = async (req, res) => {
  try {
    const { inventory_id, transaction_type, quantity, unit_cost, total_cost, reference, transaction_date, document_number, notes, performed_by } = req.body;

    // Get current stock
    const inventory = await prisma.inventory.findUnique({
      where: { inventory_id: parseInt(inventory_id) },
    });

    if (!inventory) {
      return res.status(404).json({ error: 'Inventory item not found' });
    }

    const newStock = transaction_type === 'IN' 
      ? inventory.current_stock + quantity
      : inventory.current_stock - quantity;

    if (newStock < 0) {
      return res.status(400).json({ error: 'Insufficient stock' });
    }

    // Handle performed_by - use user ID from request if provided as string, otherwise use authenticated user
    const performerId = performed_by && !isNaN(parseInt(performed_by)) 
      ? parseInt(performed_by) 
      : req.user?.id || 1;

    // Create transaction
    const transaction = await prisma.inventoryTransaction.create({
      data: {
        inventory_id: parseInt(inventory_id),
        transaction_type,
        quantity,
        remaining_stock: newStock,
        unit_cost: unit_cost ? parseFloat(unit_cost) : null,
        total_cost: total_cost ? parseFloat(total_cost) : null,
        reference,
        transaction_date: transaction_date ? new Date(transaction_date) : new Date(),
        document_number,
        notes,
        performed_by: performerId,
      },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: parseInt(inventory_id) },
      data: { current_stock: newStock },
    });

    res.status(201).json(transaction);
  } catch (error) {
    logError('Create inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to create inventory transaction' });
  }
};

// Suppliers
exports.getSuppliers = async (req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { supplier_name: 'asc' },
    });
    res.json(suppliers);
  } catch (error) {
    logError('Get suppliers error:', error);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
};

exports.createSupplier = async (req, res) => {
  try {
    const supplier = await prisma.supplier.create({
      data: req.body,
    });
    res.status(201).json(supplier);
  } catch (error) {
    logError('Create supplier error:', error);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
};

exports.updateSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const supplier = await prisma.supplier.update({
      where: { supplier_id: parseInt(id) },
      data: req.body,
    });
    res.json(supplier);
  } catch (error) {
    logError('Update supplier error:', error);
    res.status(500).json({ error: 'Failed to update supplier' });
  }
};

exports.deleteSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.supplier.delete({
      where: { supplier_id: parseInt(id) },
    });
    res.json({ message: 'Supplier deleted successfully' });
  } catch (error) {
    logError('Delete supplier error:', error);
    res.status(500).json({ error: 'Failed to delete supplier' });
  }
};

exports.updateInventoryTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { inventory_id, transaction_type, quantity, unit_cost, total_cost, reference, transaction_date, document_number, notes, performed_by } = req.body;

    // Get current transaction to calculate stock adjustment
    const currentTransaction = await prisma.inventoryTransaction.findUnique({
      where: { transaction_id: parseInt(id) },
    });

    if (!currentTransaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    // Calculate stock adjustment
    const oldStockChange = currentTransaction.transaction_type === 'IN' 
      ? currentTransaction.quantity 
      : -currentTransaction.quantity;
    const newStockChange = transaction_type === 'IN' 
      ? quantity 
      : -quantity;
    const stockAdjustment = newStockChange - oldStockChange;

    // Update transaction
    const transaction = await prisma.inventoryTransaction.update({
      where: { transaction_id: parseInt(id) },
      data: {
        inventory_id: parseInt(inventory_id),
        transaction_type,
        quantity,
        unit_cost: unit_cost ? parseFloat(unit_cost) : null,
        total_cost: total_cost ? parseFloat(total_cost) : null,
        reference,
        transaction_date: transaction_date ? new Date(transaction_date) : new Date(),
        document_number,
        notes,
        performed_by: performed_by && !isNaN(parseInt(performed_by)) ? parseInt(performed_by) : req.user?.id || 1,
      },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: parseInt(inventory_id) },
      data: { 
        current_stock: { increment: stockAdjustment }
      },
    });

    res.json(transaction);
  } catch (error) {
    logError('Update inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to update inventory transaction' });
  }
};

exports.deleteInventoryTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    // Get current transaction
    const currentTransaction = await prisma.inventoryTransaction.findUnique({
      where: { transaction_id: parseInt(id) },
    });

    if (!currentTransaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    // Calculate stock adjustment
    const stockAdjustment = currentTransaction.transaction_type === 'IN' 
      ? -currentTransaction.quantity 
      : currentTransaction.quantity;

    // Delete transaction
    await prisma.inventoryTransaction.delete({
      where: { transaction_id: parseInt(id) },
    });

    // Update inventory stock
    await prisma.inventory.update({
      where: { inventory_id: currentTransaction.inventory_id },
      data: { 
        current_stock: { increment: stockAdjustment }
      },
    });

    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    logError('Delete inventory transaction error:', error);
    res.status(500).json({ error: 'Failed to delete inventory transaction' });
  }
};

// Announcements
exports.getAnnouncements = async (req, res) => {
  try {
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        orderBy: { created_at: 'desc' },
      }),
      prisma.urgentAlert.findMany({
        orderBy: { sent_at: 'desc' },
      }),
    ]);

    const creatorIds = [...new Set([
      ...announcements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true },
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        content: a.content,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || `User ${a.created_by}`,
        created_at: a.created_at,
        is_active: a.status === 'PUBLISHED',
        kind: 'ANNOUNCEMENT',
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'URGENT',
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'System',
        created_at: a.sent_at,
        is_active: a.status === 'SENT',
        kind: 'URGENT_ALERT',
        severity: a.severity,
      })),
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Get announcements error:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};

exports.createAnnouncement = async (req, res) => {
  try {
    const cleanContent = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!req.body.title || req.body.title.trim().length < 3 || !cleanContent || cleanContent.length < 5) {
      return res.status(400).json({ error: 'Title (>=3 chars) and content (>=5 chars) are required' });
    }

    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: req.body.title.trim(),
        content: cleanContent,
        announcement_type: req.body.announcement_type || 'GENERAL',
        target_audience: req.body.target_audience || 'ALL',
        created_by: req.user_id || req.user?.user_id || 1,
        status: 'PUBLISHED',
        publish_date: new Date(),
      },
    });

    await notifyAudience(announcement.target_audience, {
      kind: 'ANNOUNCEMENT',
      title: announcement.title,
      content: cleanContent,
      refId: announcement.announcement_id,
    });

    res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
};

exports.toggleAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const announcementId = parseInt(id);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }
    const existing = await prisma.schoolAnnouncement.findUnique({
      where: { announcement_id: announcementId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    const nextStatus = existing.status === 'PUBLISHED' ? 'ARCHIVED' : 'PUBLISHED';
    const announcement = await prisma.schoolAnnouncement.update({
      where: { announcement_id: announcementId },
      data: {
        status: nextStatus,
        ...(nextStatus === 'PUBLISHED' ? { publish_date: new Date() } : {}),
      },
    });
    res.json(announcement);
  } catch (error) {
    logError('Toggle announcement error:', error);
    res.status(500).json({ error: 'Failed to toggle announcement' });
  }
};

exports.deleteAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const announcementId = parseInt(id);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }
    await prisma.schoolAnnouncement.delete({
      where: { announcement_id: announcementId },
    });
    res.status(204).send();
  } catch (error) {
    logError('Delete announcement error:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
};

// Messages
exports.getMessages = async (req, res) => {
  try {
    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { sender_id: req.user?.id || 1 },
          { receiver_id: req.user?.id || 1 },
        ],
      },
      include: {
        sender: {
          select: { full_name: true },
        },
        receiver: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const formatted = messages.map(m => ({
      message_id: m.message_id,
      sender_name: m.sender?.full_name || 'Unknown',
      receiver_name: m.receiver?.full_name || 'Unknown',
      content: m.content,
      timestamp: m.timestamp,
      is_read: m.is_read,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

// Audit Logs
exports.getAuditLogs = async (req, res) => {
  try {
    const { user, action, date_from, date_to } = req.query;

    const where = {};
    if (user) where.user_id = parseInt(user);
    if (action) where.action = { contains: action };
    if (date_from || date_to) {
      where.timestamp = {};
      if (date_from) where.timestamp.gte = new Date(date_from);
      if (date_to) where.timestamp.lte = new Date(date_to);
    }

    const logs = await prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    const formatted = logs.map(log => ({
      log_id: log.log_id,
      user_name: log.user?.full_name || 'System',
      action: log.action,
      timestamp: log.timestamp,
      ip_address: log.ip_address,
      details: log.details,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get audit logs error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

// Settings - Categories
exports.getCategories = async (req, res) => {
  try {
    // Mock categories for now
    const categories = [
      { category_id: 1, name: 'LAB_EQUIPMENT', type: 'ASSET', is_active: true },
      { category_id: 2, name: 'FURNITURE', type: 'ASSET', is_active: true },
      { category_id: 3, name: 'COMPUTERS', type: 'ASSET', is_active: true },
      { category_id: 4, name: 'CLASSROOM', type: 'FACILITY', is_active: true },
      { category_id: 5, name: 'SALARIES', type: 'EXPENDITURE', is_active: true },
      { category_id: 6, name: 'OFFICE_SUPPLIES', type: 'INVENTORY', is_active: true },
    ];
    res.json(categories);
  } catch (error) {
    logError('Get categories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
};

exports.createCategory = async (req, res) => {
  try {
    // Mock implementation
    const category = {
      category_id: Date.now(),
      ...req.body,
      is_active: true,
    };
    res.status(201).json(category);
  } catch (error) {
    logError('Create category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
};

exports.toggleCategory = async (req, res) => {
  try {
    // Mock implementation
    res.json({ success: true });
  } catch (error) {
    logError('Toggle category error:', error);
    res.status(500).json({ error: 'Failed to toggle category' });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    // Mock implementation
    res.status(204).send();
  } catch (error) {
    logError('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
};

// Settings - Suppliers
exports.getSettingsSuppliers = async (req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { supplier_name: 'asc' },
    });
    res.json(suppliers);
  } catch (error) {
    logError('Get settings suppliers error:', error);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
};

exports.createSettingsSupplier = async (req, res) => {
  try {
    const supplier = await prisma.supplier.create({
      data: req.body,
    });
    res.status(201).json(supplier);
  } catch (error) {
    logError('Create settings supplier error:', error);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
};

exports.toggleSupplier = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_approved } = req.body;
    const supplier = await prisma.supplier.update({
      where: { supplier_id: parseInt(id) },
      data: { is_approved },
    });
    res.json(supplier);
  } catch (error) {
    logError('Toggle supplier error:', error);
    res.status(500).json({ error: 'Failed to toggle supplier' });
  }
};

// Settings - Preferences
exports.getPreferences = async (req, res) => {
  try {
    // Mock preferences
    const preferences = [
      { preference_key: 'email_notifications', preference_value: 'true', description: 'Receive email notifications for administrative updates' },
      { preference_key: 'push_notifications', preference_value: 'true', description: 'Receive push notifications for urgent matters' },
      { preference_key: 'low_stock_threshold', preference_value: '10', description: 'Minimum stock level before alert' },
      { preference_key: 'currency', preference_value: 'ETB', description: 'Default currency for financial reports' },
    ];
    res.json(preferences);
  } catch (error) {
    logError('Get preferences error:', error);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
};

exports.updatePreference = async (req, res) => {
  try {
    // Mock implementation
    res.json({ success: true });
  } catch (error) {
    logError('Update preference error:', error);
    res.status(500).json({ error: 'Failed to update preference' });
  }
};

// Security Personnel
exports.getSecurityPersonnel = async (req, res) => {
  try {
    const personnel = await prisma.securityPersonnel.findMany({
      orderBy: { created_at: 'desc' },
    });
    const users = await prisma.user.findMany({
      where: { user_id: { in: personnel.map(p => p.user_id) } },
      select: { user_id: true, full_name: true },
    });
    const usersById = new Map(users.map(user => [user.user_id, user]));

    const formatted = personnel.map(p => {
      const user = usersById.get(p.user_id);
      if (!user) {
        throw new Error(`Security personnel record ${p.security_id} has no matching user`);
      }

      return {
        security_id: p.security_id,
        user_id: p.user_id,
        employee_id: p.employee_id,
        full_name: user.full_name,
        shift: p.shift,
        patrol_route: p.patrol_route,
        assigned_area: p.assigned_area,
        is_active: p.is_active,
      };
    });

    res.json(formatted);
  } catch (error) {
    logError('Get security personnel error:', error);
    res.status(500).json({ error: 'Failed to fetch security personnel' });
  }
};

// Visitor Logs
exports.getVisitorLogs = async (req, res) => {
  try {
    const visitors = await prisma.visitorLog.findMany({
      orderBy: { check_in_time: 'desc' },
    });
    res.json(visitors);
  } catch (error) {
    logError('Get visitor logs error:', error);
    res.status(500).json({ error: 'Failed to fetch visitor logs' });
  }
};

exports.createVisitorLog = async (req, res) => {
  try {
    const visitor = await prisma.visitorLog.create({
      data: {
        ...req.body,
        check_in_time: new Date(),
      },
    });
    res.status(201).json(visitor);
  } catch (error) {
    logError('Create visitor log error:', error);
    res.status(500).json({ error: 'Failed to create visitor log' });
  }
};

exports.checkoutVisitor = async (req, res) => {
  try {
    const { id } = req.params;
    const visitor = await prisma.visitorLog.update({
      where: { visitor_id: parseInt(id) },
      data: { check_out_time: new Date() },
    });
    res.json(visitor);
  } catch (error) {
    logError('Checkout visitor error:', error);
    res.status(500).json({ error: 'Failed to checkout visitor' });
  }
};

// Safety Equipment
exports.getSafetyEquipment = async (req, res) => {
  try {
    const equipment = await prisma.safetyEquipment.findMany({
      orderBy: { equipment_name: 'asc' },
    });
    res.json(equipment);
  } catch (error) {
    logError('Get safety equipment error:', error);
    res.status(500).json({ error: 'Failed to fetch safety equipment' });
  }
};

exports.createSafetyEquipment = async (req, res) => {
  try {
    const equipment = await prisma.safetyEquipment.create({
      data: req.body,
    });
    res.status(201).json(equipment);
  } catch (error) {
    logError('Create safety equipment error:', error);
    res.status(500).json({ error: 'Failed to create safety equipment' });
  }
};

// CCTV Cameras
exports.getCCTVCameras = async (req, res) => {
  try {
    const cameras = await prisma.cCTVCamera.findMany({
      orderBy: { camera_name: 'asc' },
    });
    res.json(cameras);
  } catch (error) {
    logError('Get CCTV cameras error:', error);
    res.status(500).json({ error: 'Failed to fetch CCTV cameras' });
  }
};

exports.createCCTVCamera = async (req, res) => {
  try {
    const camera = await prisma.cCTVCamera.create({
      data: req.body,
    });
    res.status(201).json(camera);
  } catch (error) {
    logError('Create CCTV camera error:', error);
    res.status(500).json({ error: 'Failed to create CCTV camera' });
  }
};

// Vehicles
exports.getVehicles = async (req, res) => {
  try {
    const vehicles = await prisma.vehicle.findMany({
      orderBy: { vehicle_number: 'asc' },
    });
    res.json(vehicles.map(vehicle => ({
      ...vehicle,
      vehicle_name: [vehicle.make, vehicle.model].filter(Boolean).join(' ') || vehicle.vehicle_number,
      license_plate: vehicle.vehicle_number,
      current_location: null,
    })));
  } catch (error) {
    logError('Get vehicles error:', error);
    res.status(500).json({ error: 'Failed to fetch vehicles' });
  }
};

exports.createVehicle = async (req, res) => {
  try {
    const vehicle = await prisma.vehicle.create({
      data: req.body,
    });
    res.status(201).json(vehicle);
  } catch (error) {
    logError('Create vehicle error:', error);
    res.status(500).json({ error: 'Failed to create vehicle' });
  }
};

// Vehicle Maintenance
exports.getVehicleMaintenance = async (req, res) => {
  try {
    const maintenance = await prisma.vehicleMaintenance.findMany({
      include: {
        vehicle: {
          select: { vehicle_number: true, make: true, model: true },
        },
      },
      orderBy: { service_date: 'desc' },
    });

    const formatted = maintenance.map(m => ({
      ...m,
      vehicle_name: m.vehicle
        ? [m.vehicle.make, m.vehicle.model].filter(Boolean).join(' ') || m.vehicle.vehicle_number
        : 'Unknown',
      scheduled_date: m.service_date,
      status: m.service_date > new Date() ? 'SCHEDULED' : 'COMPLETED',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get vehicle maintenance error:', error);
    res.status(500).json({ error: 'Failed to fetch vehicle maintenance' });
  }
};

exports.createVehicleMaintenance = async (req, res) => {
  try {
    const maintenance = await prisma.vehicleMaintenance.create({
      data: req.body,
    });
    res.status(201).json(maintenance);
  } catch (error) {
    logError('Create vehicle maintenance error:', error);
    res.status(500).json({ error: 'Failed to create vehicle maintenance' });
  }
};

// Driver Assignments
exports.getDriverAssignments = async (req, res) => {
  try {
    const assignments = await prisma.driverAssignment.findMany({
      include: {
        vehicle: {
          select: { vehicle_number: true, make: true, model: true },
        },
      },
      orderBy: { assigned_date: 'desc' },
    });
    const drivers = await prisma.user.findMany({
      where: { user_id: { in: assignments.map(assignment => assignment.driver_id) } },
      select: { user_id: true, full_name: true },
    });
    const driverNames = new Map(drivers.map(driver => [driver.user_id, driver.full_name]));

    const formatted = assignments.map(a => ({
      ...a,
      vehicle_name: a.vehicle
        ? [a.vehicle.make, a.vehicle.model].filter(Boolean).join(' ') || a.vehicle.vehicle_number
        : 'Unknown',
      driver_name: driverNames.get(a.driver_id) || 'Unknown',
      status: 'ACTIVE',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get driver assignments error:', error);
    res.status(500).json({ error: 'Failed to fetch driver assignments' });
  }
};

exports.createDriverAssignment = async (req, res) => {
  try {
    const assignment = await prisma.driverAssignment.create({
      data: {
        ...req.body,
        assigned_date: new Date(),
      },
    });
    res.status(201).json(assignment);
  } catch (error) {
    logError('Create driver assignment error:', error);
    res.status(500).json({ error: 'Failed to create driver assignment' });
  }
};

// Transport Schedules
exports.getTransportSchedules = async (req, res) => {
  try {
    const schedules = await prisma.transportSchedule.findMany({
      include: {
        vehicle: {
          select: { vehicle_number: true, make: true, model: true },
        },
      },
      orderBy: { start_time: 'asc' },
    });

    const formatted = schedules.map(s => ({
      ...s,
      vehicle_name: s.vehicle
        ? [s.vehicle.make, s.vehicle.model].filter(Boolean).join(' ') || s.vehicle.vehicle_number
        : 'Unknown',
      route: s.route_name,
      departure_time: s.start_time,
      arrival_time: s.end_time,
      purpose: s.route_description || '',
      status: s.is_active ? 'ACTIVE' : 'SUSPENDED',
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get transport schedules error:', error);
    res.status(500).json({ error: 'Failed to fetch transport schedules' });
  }
};

exports.createTransportSchedule = async (req, res) => {
  try {
    const schedule = await prisma.transportSchedule.create({
      data: req.body,
    });
    res.status(201).json(schedule);
  } catch (error) {
    logError('Create transport schedule error:', error);
    res.status(500).json({ error: 'Failed to create transport schedule' });
  }
};

// Meal Plans
exports.getMealPlans = async (req, res) => {
  try {
    const plans = await prisma.mealPlan.findMany({
      orderBy: { created_at: 'desc' },
    });
    res.json(plans);
  } catch (error) {
    logError('Get meal plans error:', error);
    res.status(500).json({ error: 'Failed to fetch meal plans' });
  }
};

exports.createMealPlan = async (req, res) => {
  try {
    const plan = await prisma.mealPlan.create({
      data: req.body,
    });
    res.status(201).json(plan);
  } catch (error) {
    logError('Create meal plan error:', error);
    res.status(500).json({ error: 'Failed to create meal plan' });
  }
};

// Food Inventory
exports.getFoodInventory = async (req, res) => {
  try {
    const inventory = await prisma.foodInventory.findMany({
      orderBy: { item_name: 'asc' },
    });
    res.json(inventory);
  } catch (error) {
    logError('Get food inventory error:', error);
    res.status(500).json({ error: 'Failed to fetch food inventory' });
  }
};

exports.createFoodInventory = async (req, res) => {
  try {
    const item = await prisma.foodInventory.create({
      data: req.body,
    });
    res.status(201).json(item);
  } catch (error) {
    logError('Create food inventory error:', error);
    res.status(500).json({ error: 'Failed to create food inventory item' });
  }
};

// Food Transactions
exports.getFoodTransactions = async (req, res) => {
  try {
    const transactions = await prisma.foodTransaction.findMany({
      orderBy: { transaction_date: 'desc' },
    });
    res.json(transactions);
  } catch (error) {
    logError('Get food transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch food transactions' });
  }
};

exports.createFoodTransaction = async (req, res) => {
  try {
    const { item_name, transaction_type, quantity, unit_cost } = req.body;

    const transaction = await prisma.foodTransaction.create({
      data: {
        item_name,
        transaction_type,
        quantity: parseFloat(quantity),
        unit_cost: parseFloat(unit_cost),
        total_cost: parseFloat(quantity) * parseFloat(unit_cost),
        transaction_date: new Date(),
        reference: req.body.reference || null,
        notes: req.body.notes || null,
      },
    });

    // Update inventory stock if applicable
    const inventory = await prisma.foodInventory.findFirst({
      where: { item_name },
    });

    if (inventory) {
      const newQuantity = transaction_type === 'RESTOCK'
        ? inventory.quantity + parseFloat(quantity)
        : inventory.quantity - parseFloat(quantity);

      await prisma.foodInventory.update({
        where: { inventory_id: inventory.inventory_id },
        data: { quantity: newQuantity },
      });
    }

    res.status(201).json(transaction);
  } catch (error) {
    logError('Create food transaction error:', error);
    res.status(500).json({ error: 'Failed to create food transaction' });
  }
};

// Activities (Recent Activity)
exports.getActivities = async (req, res) => {
  try {
    // Get recent audit logs as activities
    const auditLogs = await prisma.auditLog.findMany({
      include: {
        user: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 20,
    });

    const activities = auditLogs.map(log => ({
      id: log.log_id,
      type: log.action,
      description: `${log.user?.full_name || 'Unknown'} ${log.action.toLowerCase()}`,
      timestamp: log.timestamp,
    }));

    res.json(activities);
  } catch (error) {
    logError('Get activities error:', error);
    res.status(500).json({ error: 'Failed to fetch activities' });
  }
};

// Notifications
exports.getNotifications = async (req, res) => {
  try {
    const notifications = [];

    // Real user notifications (e.g. school announcements & urgent alerts fanned out to this user)
    const userId = req.user_id || req.user?.user_id;
    if (userId) {
      const realNotifications = await prisma.notification.findMany({
        where: { user_id: userId },
        orderBy: { sent_at: 'desc' },
        take: 20,
      });
      realNotifications.forEach((n) => {
        notifications.push({
          id: `notif-${n.notification_id}`,
          type: n.type || 'SYSTEM',
          message: n.title ? `${n.title}: ${n.content}` : n.content,
          title: n.title,
          priority: 'MEDIUM',
          timestamp: n.sent_at,
          read: Boolean(n.is_read),
        });
      });
    }

    // Check for pending requests
    const pendingPurchaseRequests = await prisma.purchaseRequest.count({ where: { status: 'PENDING' } });
    if (pendingPurchaseRequests > 0) {
      notifications.push({
        id: Date.now(),
        type: 'PURCHASE_REQUEST',
        message: `${pendingPurchaseRequests} pending purchase request(s)`,
        priority: 'MEDIUM',
        timestamp: new Date(),
      });
    }

    // Check for pending maintenance
    const pendingMaintenance = await prisma.facilityMaintenance.count({ where: { status: 'PENDING' } });
    if (pendingMaintenance > 0) {
      notifications.push({
        id: Date.now() + 1,
        type: 'MAINTENANCE',
        message: `${pendingMaintenance} pending maintenance request(s)`,
        priority: 'HIGH',
        timestamp: new Date(),
      });
    }

    // Check for open incidents
    const openIncidents = await prisma.incident.count({ where: { status: { not: 'CLOSED' } } });
    if (openIncidents > 0) {
      notifications.push({
        id: Date.now() + 2,
        type: 'INCIDENT',
        message: `${openIncidents} open incident(s)`,
        priority: 'HIGH',
        timestamp: new Date(),
      });
    }

    res.json(notifications);
  } catch (error) {
    logError('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};
