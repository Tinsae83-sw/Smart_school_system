const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// FacilityBooking.start_time / end_time are `DateTime @db.Time` columns. We store
// them as a fixed-epoch UTC timestamp so the time-of-day is unambiguous.
const EPOCH_DATE = '1970-01-01';

function toTimeDate(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return new Date(`${EPOCH_DATE}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`);
}

function toHHMM(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function minutesOfDay(hhmmOrDate) {
  if (typeof hhmmOrDate === 'string') {
    const [h, m] = hhmmOrDate.split(':').map(Number);
    return h * 60 + m;
  }
  const d = hhmmOrDate instanceof Date ? hhmmOrDate : new Date(hhmmOrDate);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function toDateOnly(value) {
  if (value instanceof Date) return value;
  return new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
}

// Returns the first booking that overlaps the requested slot, or null.
// `excludeBookingId` lets approve/update ignore the booking being acted on.
async function findBookingConflict({ facility_id, booking_date, start_time, end_time, excludeBookingId = null }) {
  const day = toDateOnly(booking_date);
  const nextDay = new Date(day.getTime() + 24 * 60 * 60 * 1000);
  const reqStart = minutesOfDay(start_time);
  const reqEnd = minutesOfDay(end_time);

  const candidates = await prisma.facilityBooking.findMany({
    where: {
      facility_id,
      booking_date: { gte: day, lt: nextDay },
      status: { in: ['PENDING', 'APPROVED'] },
      ...(excludeBookingId ? { booking_id: { not: excludeBookingId } } : {}),
    },
  });

  return candidates.find(b => {
    const bStart = minutesOfDay(b.start_time);
    const bEnd = minutesOfDay(b.end_time);
    return reqStart < bEnd && bStart < reqEnd;
  }) || null;
}

function formatBooking(b) {
  return {
    ...b,
    booking_date: b.booking_date ? b.booking_date.toISOString().slice(0, 10) : b.booking_date,
    start_time: toHHMM(b.start_time),
    end_time: toHHMM(b.end_time),
  };
}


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
    res.status(500).json({ error: 'Failed to create asset' });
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
    
    const asset = await prisma.assetInventory.update({
      where: { asset_id: parseInt(id) },
      data,
    });
    res.json(asset);
  } catch (error) {
    logError('Update asset error:', error);
    res.status(500).json({ error: 'Failed to update asset' });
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

    const userIds = [...new Set(bookings.flatMap(b => [b.booked_by, b.approved_by]).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } },
      select: { user_id: true, full_name: true },
    });
    const userMap = new Map(users.map(u => [u.user_id, u.full_name]));

    const formatted = bookings.map(b => ({
      ...formatBooking(b),
      facility_name: b.facility?.facility_name || 'Unknown',
      booked_by_name: userMap.get(b.booked_by) || null,
      approved_by_name: b.approved_by ? (userMap.get(b.approved_by) || null) : null,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
};


exports.createFacilityBooking = async (req, res) => {
  try {
    const { facility_id, booking_date, start_time, end_time, purpose } = req.body;

    if (minutesOfDay(end_time) <= minutesOfDay(start_time)) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const facility = await prisma.facility.findUnique({ where: { facility_id } });
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found' });
    }
    if (facility.status !== 'AVAILABLE') {
      return res.status(400).json({ error: `Facility is not available (status: ${facility.status})` });
    }

    const conflict = await findBookingConflict({ facility_id, booking_date, start_time, end_time });
    if (conflict) {
      return res.status(409).json({
        error: 'Facility is already booked for the requested time slot',
        conflicting_booking_id: conflict.booking_id,
      });
    }

    const booking = await prisma.facilityBooking.create({
      data: {
        facility_id,
        booking_date: toDateOnly(booking_date),
        start_time: toTimeDate(start_time),
        end_time: toTimeDate(end_time),
        purpose,
        booked_by: req.user.user_id,
        status: 'PENDING',
      },
    });

    res.status(201).json(formatBooking({ ...booking, facility_name: facility.facility_name }));
  } catch (error) {
    logError('Create facility booking error:', error);
    res.status(500).json({ error: 'Failed to create facility booking' });
  }
};


exports.updateFacilityBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const bookingId = parseInt(id);
    const data = { ...req.body };

    const existing = await prisma.facilityBooking.findUnique({ where: { booking_id: bookingId } });
    if (!existing) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Only pending bookings can be modified (status: ${existing.status})` });
    }

    // Cancellation request
    if (data.status === 'CANCELLED') {
      const cancelled = await prisma.facilityBooking.update({
        where: { booking_id: bookingId },
        data: { status: 'CANCELLED' },
      });
      return res.json(formatBooking(cancelled));
    }

    const facility_id = data.facility_id ?? existing.facility_id;
    const booking_date = data.booking_date ?? existing.booking_date;
    const start_time = data.start_time ?? toHHMM(existing.start_time);
    const end_time = data.end_time ?? toHHMM(existing.end_time);

    if (minutesOfDay(end_time) <= minutesOfDay(start_time)) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const conflict = await findBookingConflict({ facility_id, booking_date, start_time, end_time, excludeBookingId: bookingId });
    if (conflict) {
      return res.status(409).json({
        error: 'Facility is already booked for the requested time slot',
        conflicting_booking_id: conflict.booking_id,
      });
    }

    const booking = await prisma.facilityBooking.update({
      where: { booking_id: bookingId },
      data: {
        facility_id,
        booking_date: toDateOnly(booking_date),
        start_time: toTimeDate(start_time),
        end_time: toTimeDate(end_time),
        ...(data.purpose !== undefined ? { purpose: data.purpose } : {}),
      },
    });
    res.json(formatBooking(booking));
  } catch (error) {
    logError('Update facility booking error:', error);
    res.status(500).json({ error: 'Failed to update facility booking' });
  }
};


exports.approveBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const bookingId = parseInt(id);

    const existing = await prisma.facilityBooking.findUnique({ where: { booking_id: bookingId } });
    if (!existing) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Booking is not pending (status: ${existing.status})` });
    }

    // Re-check conflicts against already-approved bookings at approval time.
    const conflict = await prisma.facilityBooking.findMany({
      where: {
        facility_id: existing.facility_id,
        booking_date: existing.booking_date,
        status: 'APPROVED',
        booking_id: { not: bookingId },
      },
    }).then(rows => rows.find(b => {
      const reqStart = minutesOfDay(existing.start_time);
      const reqEnd = minutesOfDay(existing.end_time);
      return reqStart < minutesOfDay(b.end_time) && minutesOfDay(b.start_time) < reqEnd;
    }));

    if (conflict) {
      return res.status(409).json({
        error: 'Cannot approve: facility is already booked for the requested time slot',
        conflicting_booking_id: conflict.booking_id,
      });
    }

    const booking = await prisma.facilityBooking.update({
      where: { booking_id: bookingId },
      data: { status: 'APPROVED', approved_by: req.user.user_id },
    });
    res.json(formatBooking(booking));
  } catch (error) {
    logError('Approve booking error:', error);
    res.status(500).json({ error: 'Failed to approve booking' });
  }
};


exports.rejectBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.facilityBooking.findUnique({
      where: { booking_id: parseInt(id) },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Booking is not pending (status: ${existing.status})` });
    }
    const booking = await prisma.facilityBooking.update({
      where: { booking_id: parseInt(id) },
      data: { status: 'REJECTED' },
    });
    res.json(formatBooking(booking));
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

    const userIds = [...new Set(maintenance.flatMap(m => [m.reported_by, m.assigned_to]).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } },
      select: { user_id: true, full_name: true },
    });
    const userMap = new Map(users.map(u => [u.user_id, u.full_name]));

    const formatted = maintenance.map(m => ({
      ...m,
      facility_name: m.facility?.facility_name || 'Unknown',
      reported_by_name: userMap.get(m.reported_by) || null,
      assigned_to_name: m.assigned_to ? (userMap.get(m.assigned_to) || null) : null,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get maintenance error:', error);
    res.status(500).json({ error: 'Failed to fetch maintenance requests' });
  }
};


exports.createFacilityMaintenance = async (req, res) => {
  try {
    const { facility_id, issue_type, description, priority, scheduled_date, assigned_to, cost, notes } = req.body;

    const facility = await prisma.facility.findUnique({ where: { facility_id } });
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found' });
    }

    const maintenance = await prisma.facilityMaintenance.create({
      data: {
        facility_id,
        issue_type,
        description,
        priority: priority || 'MEDIUM',
        status: 'PENDING',
        reported_by: req.user.user_id,
        scheduled_date: scheduled_date ? toDateOnly(scheduled_date) : null,
        assigned_to: assigned_to ?? null,
        cost: cost ?? null,
        notes: notes ?? null,
      },
      include: { facility: { select: { facility_name: true } } },
    });

    res.status(201).json({ ...maintenance, facility_name: maintenance.facility?.facility_name || 'Unknown' });
  } catch (error) {
    logError('Create facility maintenance error:', error);
    res.status(500).json({ error: 'Failed to create maintenance request' });
  }
};


exports.updateFacilityMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };

    const existing = await prisma.facilityMaintenance.findUnique({
      where: { maintenance_id: parseInt(id) },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Maintenance request not found' });
    }

    const updateData = {};
    for (const key of ['issue_type', 'description', 'priority', 'status', 'assigned_to', 'cost', 'notes']) {
      if (data[key] !== undefined) updateData[key] = data[key];
    }
    if (data.scheduled_date !== undefined) {
      updateData.scheduled_date = data.scheduled_date ? toDateOnly(data.scheduled_date) : null;
    }
    if (data.status === 'COMPLETED' && existing.status !== 'COMPLETED') {
      updateData.completed_date = new Date();
    }
    if (data.status && data.status !== 'COMPLETED' && existing.status === 'COMPLETED') {
      updateData.completed_date = null;
    }

    const maintenance = await prisma.facilityMaintenance.update({
      where: { maintenance_id: parseInt(id) },
      data: updateData,
      include: { facility: { select: { facility_name: true } } },
    });

    res.json({ ...maintenance, facility_name: maintenance.facility?.facility_name || 'Unknown' });
  } catch (error) {
    logError('Update facility maintenance error:', error);
    res.status(500).json({ error: 'Failed to update maintenance request' });
  }
};


// Asset Assignments
exports.getAssetAssignments = async (req, res) => {
  try {
    const { asset_id } = req.query;
    const where = asset_id ? { asset_id: parseInt(asset_id) } : {};

    const assignments = await prisma.assetAssignment.findMany({
      where,
      orderBy: { assigned_date: 'desc' },
    });

    const assetIds = [...new Set(assignments.map(a => a.asset_id))];
    const assets = await prisma.assetInventory.findMany({
      where: { asset_id: { in: assetIds } },
      select: { asset_id: true, asset_name: true, asset_code: true },
    });
    const assetMap = new Map(assets.map(a => [a.asset_id, a]));

    res.json(assignments.map(a => ({
      ...a,
      asset_name: assetMap.get(a.asset_id)?.asset_name || 'Unknown',
      asset_code: assetMap.get(a.asset_id)?.asset_code || null,
    })));
  } catch (error) {
    logError('Get asset assignments error:', error);
    res.status(500).json({ error: 'Failed to fetch asset assignments' });
  }
};


exports.assignAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const assetId = parseInt(id);
    const { assigned_to, condition_on_assign, notes } = req.body;

    const asset = await prisma.assetInventory.findUnique({ where: { asset_id: assetId } });
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    if (asset.status === 'RETIRED') {
      return res.status(400).json({ error: 'Cannot assign a retired asset' });
    }

    const [assignment] = await prisma.$transaction([
      prisma.assetAssignment.create({
        data: {
          asset_id: assetId,
          assigned_to,
          assigned_by: req.user.user_id,
          assigned_date: new Date(),
          status: 'ASSIGNED',
          condition_on_assign: condition_on_assign || asset.condition || 'GOOD',
          notes: notes ?? null,
        },
      }),
      prisma.assetInventory.update({
        where: { asset_id: assetId },
        data: { status: 'IN_USE', assigned_to },
      }),
    ]);

    res.status(201).json({ ...assignment, asset_name: asset.asset_name, asset_code: asset.asset_code });
  } catch (error) {
    logError('Assign asset error:', error);
    res.status(500).json({ error: 'Failed to assign asset' });
  }
};


exports.returnAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const assetId = parseInt(id);
    const { condition_on_return, notes } = req.body || {};

    const asset = await prisma.assetInventory.findUnique({ where: { asset_id: assetId } });
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    const openAssignment = await prisma.assetAssignment.findFirst({
      where: { asset_id: assetId, status: 'ASSIGNED' },
      orderBy: { assigned_date: 'desc' },
    });
    if (!openAssignment) {
      return res.status(400).json({ error: 'Asset has no active assignment to return' });
    }

    const [assignment] = await prisma.$transaction([
      prisma.assetAssignment.update({
        where: { assignment_id: openAssignment.assignment_id },
        data: {
          status: 'RETURNED',
          return_date: new Date(),
          condition_on_return: condition_on_return || null,
          ...(notes !== undefined ? { notes } : {}),
        },
      }),
      prisma.assetInventory.update({
        where: { asset_id: assetId },
        data: {
          status: asset.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE',
          assigned_to: null,
          ...(condition_on_return ? { condition: condition_on_return } : {}),
        },
      }),
    ]);

    res.json({ ...assignment, asset_name: asset.asset_name, asset_code: asset.asset_code });
  } catch (error) {
    logError('Return asset error:', error);
    res.status(500).json({ error: 'Failed to return asset' });
  }
};


// Asset Maintenance
exports.getAssetMaintenance = async (req, res) => {
  try {
    const { asset_id } = req.query;
    const where = asset_id ? { asset_id: parseInt(asset_id) } : {};

    const records = await prisma.assetMaintenance.findMany({
      where,
      orderBy: { scheduled_date: 'desc' },
    });

    const assetIds = [...new Set(records.map(r => r.asset_id))];
    const assets = await prisma.assetInventory.findMany({
      where: { asset_id: { in: assetIds } },
      select: { asset_id: true, asset_name: true, asset_code: true },
    });
    const assetMap = new Map(assets.map(a => [a.asset_id, a]));

    res.json(records.map(r => ({
      ...r,
      asset_name: assetMap.get(r.asset_id)?.asset_name || 'Unknown',
      asset_code: assetMap.get(r.asset_id)?.asset_code || null,
    })));
  } catch (error) {
    logError('Get asset maintenance error:', error);
    res.status(500).json({ error: 'Failed to fetch asset maintenance records' });
  }
};


exports.scheduleAssetMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    const assetId = parseInt(id);
    const { maintenance_type, description, scheduled_date, performed_by, cost, notes } = req.body;

    const asset = await prisma.assetInventory.findUnique({ where: { asset_id: assetId } });
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }

    const record = await prisma.assetMaintenance.create({
      data: {
        asset_id: assetId,
        maintenance_type,
        description,
        scheduled_date: scheduled_date ? toDateOnly(scheduled_date) : new Date(),
        performed_by: performed_by ?? null,
        cost: cost ?? null,
        status: 'SCHEDULED',
        notes: notes ?? null,
      },
    });

    res.status(201).json({ ...record, asset_name: asset.asset_name, asset_code: asset.asset_code });
  } catch (error) {
    logError('Schedule asset maintenance error:', error);
    res.status(500).json({ error: 'Failed to schedule asset maintenance' });
  }
};


exports.updateAssetMaintenance = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };

    const existing = await prisma.assetMaintenance.findUnique({
      where: { maintenance_id: parseInt(id) },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Maintenance record not found' });
    }

    const updateData = {};
    for (const key of ['maintenance_type', 'description', 'performed_by', 'cost', 'status', 'notes']) {
      if (data[key] !== undefined) updateData[key] = data[key];
    }
    if (data.scheduled_date !== undefined) {
      updateData.scheduled_date = data.scheduled_date ? toDateOnly(data.scheduled_date) : null;
    }
    if (data.status === 'COMPLETED' && existing.status !== 'COMPLETED') {
      updateData.completed_date = new Date();
    }
    if (data.status && data.status !== 'COMPLETED') {
      updateData.completed_date = null;
    }

    const record = await prisma.assetMaintenance.update({
      where: { maintenance_id: parseInt(id) },
      data: updateData,
    });

    res.json(record);
  } catch (error) {
    logError('Update asset maintenance error:', error);
    res.status(500).json({ error: 'Failed to update asset maintenance record' });
  }
};
