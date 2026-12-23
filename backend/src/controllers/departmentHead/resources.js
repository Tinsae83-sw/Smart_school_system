const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== RESOURCE MANAGEMENT ====================

/**
 * Get Department Resources
 * GET /api/department-head/resources
 */
async function getResources(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const resources = await prisma.resource.findMany({
      where: { department: deptHead.department },
      include: {
        resource_allocations: {
          include: { teacher: { include: { user: true } } }
        }
      }
    });

    res.json(resources.map(r => ({
      resource_id: r.resource_id,
      name: r.name,
      type: r.type,
      description: r.description,
      quantity: r.quantity,
      status: r.status,
      file_url: r.file_url,
      file_name: r.file_name,
      allocated: r.resource_allocations.filter(a => !a.returned_at).length,
      allocations: r.resource_allocations.map(a => ({
        teacher: a.teacher.user.full_name,
        quantity: a.quantity,
        allocated_at: a.allocated_at,
        returned_at: a.returned_at
      }))
    })));
  } catch (error) {
    logError('Error getting resources:', error);
    res.status(500).json({ error: 'Failed to get resources' });
  }
}

/**
 * Add Resource
 * POST /api/department-head/resources
 */
async function addResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { name, type, description, quantity } = req.body;

    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const resource = await prisma.resource.create({
      data: {
        name,
        type,
        description,
        quantity: parseInt(quantity) || 1,
        department: deptHead.department,
        file_url: req.file ? `/uploads/materials/${req.file.filename}` : null,
        file_name: req.file ? req.file.originalname : null
      }
    });

    res.status(201).json({ message: 'Resource added successfully', resource });
  } catch (error) {
    logError('Error adding resource:', error);
    res.status(500).json({ error: 'Failed to add resource' });
  }
}

/**
 * Delete Resource
 * DELETE /api/department-head/resources/:id
 */
async function deleteResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const resource_id = parseInt(req.params.id);

    if (!resource_id || isNaN(resource_id)) {
      return res.status(400).json({ error: 'Invalid resource ID' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if resource exists and belongs to department
    const resource = await prisma.resource.findUnique({
      where: { resource_id }
    });

    if (!resource) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    if (resource.department !== deptHead.department) {
      return res.status(403).json({ error: 'You can only delete resources from your department' });
    }

    // Delete resource allocations first
    await prisma.resourceAllocation.deleteMany({
      where: { resource_id }
    });

    // Delete the resource
    await prisma.resource.delete({
      where: { resource_id }
    });

    res.json({ message: 'Resource deleted successfully' });
  } catch (error) {
    logError('Error deleting resource:', error);
    res.status(500).json({ error: 'Failed to delete resource' });
  }
}

/**
 * Allocate Resource to Teacher
 * POST /api/department-head/resources/allocate
 */
async function allocateResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { resource_id, teacher_id, quantity, notes } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check resource belongs to department
    const resource = await prisma.resource.findUnique({
      where: { resource_id: parseInt(resource_id) }
    });

    if (!resource || resource.department !== deptHead.department) {
      return res.status(404).json({ error: 'Resource not found in your department' });
    }

    // Check teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(teacher_id) }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const allocation = await prisma.resourceAllocation.create({
      data: {
        resource_id: parseInt(resource_id),
        teacher_id: parseInt(teacher_id),
        quantity: quantity || 1,
        notes
      },
      include: {
        resource: true,
        teacher: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Resource allocated successfully', allocation });
  } catch (error) {
    logError('Error allocating resource:', error);
    res.status(500).json({ error: 'Failed to allocate resource' });
  }
}

/**
 * Request New Resource
 * POST /api/department-head/resources/request
 */
async function requestResource(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { name, type, quantity, reason } = req.body;

    const request = await prisma.resourceRequest.create({
      data: {
        requested_by: user_id,
        name,
        type,
        quantity,
        reason,
        status: 'PENDING'
      }
    });

    res.status(201).json({ message: 'Resource request submitted', request });
  } catch (error) {
    logError('Error requesting resource:', error);
    res.status(500).json({ error: 'Failed to request resource' });
  }
}

module.exports = {
  getResources,
  addResource,
  deleteResource,
  allocateResource,
  requestResource,
};
