const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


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
