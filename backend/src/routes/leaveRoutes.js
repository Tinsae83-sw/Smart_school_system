const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const {
  ALLOWED_LEAVE_ROLES,
  submitLeaveRequest,
  getMyLeaveRequests,
  cancelMyLeaveRequest,
} = require('../controllers/leaveController');

const router = express.Router();

router.use(authenticate);
router.use(authorizeRoles(...ALLOWED_LEAVE_ROLES));

router.get('/mine', getMyLeaveRequests);
router.post('/', submitLeaveRequest);
router.patch('/mine/:id/cancel', cancelMyLeaveRequest);

module.exports = router;
