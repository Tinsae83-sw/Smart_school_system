const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const notificationController = require('../controllers/notificationController');

const router = express.Router();

router.use(authenticate);
router.get('/', notificationController.getNotifications);
router.patch('/read-all', notificationController.markAllNotificationsRead);
router.patch('/:notificationId/read', notificationController.markNotificationRead);
router.get('/:notificationId', notificationController.getNotificationById);

module.exports = router;
