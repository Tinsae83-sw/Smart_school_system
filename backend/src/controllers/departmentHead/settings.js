const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== SETTINGS ====================

/**
 * Get Department Settings
 * GET /api/department-head/settings
 */
async function getDepartmentSettings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    let settings = await prisma.departmentSettings.findUnique({
      where: { department: deptHead.department }
    });

    if (!settings) {
      // Create default settings
      settings = await prisma.departmentSettings.create({
        data: {
          department: deptHead.department,
          goals: [],
          grading_scale: {
            A: { min: 90, max: 100 },
            B: { min: 80, max: 89 },
            C: { min: 70, max: 79 },
            D: { min: 60, max: 69 },
            F: { min: 0, max: 59 }
          }
        }
      });
    }

    res.json(settings);
  } catch (error) {
    logError('Error getting department settings:', error);
    res.status(500).json({ error: 'Failed to get department settings' });
  }
}

/**
 * Update Department Settings
 * PUT /api/department-head/settings
 */
async function updateDepartmentSettings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { goals, grading_scale, academic_calendar, notification_preferences } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const settings = await prisma.departmentSettings.upsert({
      where: { department: deptHead.department },
      update: {
        goals,
        grading_scale,
        academic_calendar,
        notification_preferences
      },
      create: {
        department: deptHead.department,
        goals,
        grading_scale,
        academic_calendar,
        notification_preferences
      }
    });

    res.json({ message: 'Settings updated successfully', settings });
  } catch (error) {
    logError('Error updating department settings:', error);
    res.status(500).json({ error: 'Failed to update department settings' });
  }
}

module.exports = {
  getDepartmentSettings,
  updateDepartmentSettings,
};
