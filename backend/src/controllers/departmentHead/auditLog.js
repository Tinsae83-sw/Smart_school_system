const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== AUDIT LOG ====================

/**
 * Get Department Activity Log
 * GET /api/department-head/audit-log
 */
async function getAuditLog(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { limit = 50 } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get teachers in department
    const teachers = await prisma.teacher.findMany({
      where: { department: deptHead.department },
      select: { user_id: true }
    });

    const teacherUserIds = teachers.map(t => t.user_id);
    teacherUserIds.push(user_id); // Include department head

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        user_id: { in: teacherUserIds }
      },
      include: {
        user: { select: { full_name: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: parseInt(limit)
    });

    res.json(auditLogs);
  } catch (error) {
    logError('Error getting audit log:', error);
    res.status(500).json({ error: 'Failed to get audit log' });
  }
}

module.exports = {
  getAuditLog,
};
