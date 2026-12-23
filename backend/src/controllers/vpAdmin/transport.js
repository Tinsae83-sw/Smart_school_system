const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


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
