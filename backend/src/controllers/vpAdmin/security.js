const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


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
