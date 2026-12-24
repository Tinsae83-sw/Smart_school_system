const express = require('express');
const { authenticate, requirePermission } = require('../middleware/authMiddleware');
const adminController = require('../controllers/adminController');
const sessionController = require('../controllers/sessionController');
const rolePermissionController = require('../controllers/rolePermissionController');
const userController = require('../controllers/userController');
const guardianshipRoutes = require('./guardianshipRoutes');
const systemSettingsController = require('../controllers/systemSettingsController');
const auditViewerController = require('../controllers/auditViewerController');
const adminCommunicationsController = require('../controllers/adminCommunicationsController');
const backupController = require('../controllers/backupController');
const { rateLimit } = require('express-rate-limit');

const router = express.Router();

const revokeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many session revoke attempts. Try again later.' },
});

const adminScope = (req, res, next) => {
  req.permissionScope = 'all';
  next();
};

router.get('/dashboard', authenticate, requirePermission('system.dashboard.read'), adminController.getDashboard);
router.get('/analytics', authenticate, requirePermission('analytics.read'), adminController.getAnalytics);
router.get('/roles/permissions', authenticate, requirePermission('roles.manage'), rolePermissionController.listRolePermissions);
router.put('/roles/:role/permissions', authenticate, requirePermission('roles.manage'), rolePermissionController.updateRolePermissions);
router.get('/settings', authenticate, requirePermission('settings.manage'), systemSettingsController.getPublicStatus);
router.put('/settings/:key', authenticate, requirePermission('settings.manage'), systemSettingsController.updateSetting);
router.get('/audit-logs', authenticate, requirePermission('audit.read'), auditViewerController.listAuditLogs);
router.get('/backups/status', authenticate, requirePermission('backup.restore'), backupController.status);
router.post('/backups', authenticate, requirePermission('backup.restore'), backupController.manual);
router.post('/backups/:id/restore', authenticate, backupController.restoreLimiter, requirePermission('backup.restore'), backupController.restore);
router.get('/communications/history', authenticate, requirePermission('communications.manage'), adminCommunicationsController.history);
router.post('/communications/announcements', authenticate, requirePermission('communications.manage'), adminCommunicationsController.createAnnouncement);
router.patch('/communications/announcements/:id/archive', authenticate, requirePermission('communications.manage'), adminCommunicationsController.archiveAnnouncement);
router.post('/communications/alerts', authenticate, requirePermission('communications.manage'), adminCommunicationsController.createAlert);
router.patch('/communications/alerts/:id/cancel', authenticate, requirePermission('communications.manage'), adminCommunicationsController.cancelAlert);
router.get('/sessions', authenticate, requirePermission('sessions.manage'), adminScope, sessionController.listSessions);
router.delete('/sessions/:id', authenticate, revokeLimiter, requirePermission('sessions.manage'), adminScope, sessionController.revokeOne);
router.delete('/users/:userId/sessions', authenticate, revokeLimiter, requirePermission('sessions.manage'), adminScope, sessionController.revokeUser);
router.get('/users/:id/grades', authenticate, requirePermission('academic.records.read'), userController.getStudentGrades);
router.get('/users/:id/assigned-grades', authenticate, requirePermission('academic.records.read'), userController.getTeacherAssignedGrades);
router.use('/guardianship', authenticate, requirePermission('guardianship.manage'), guardianshipRoutes);

module.exports = router;
