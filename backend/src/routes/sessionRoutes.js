const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { authenticate, requirePermission } = require('../middleware/authMiddleware');
const sessionController = require('../controllers/sessionController');

const router = express.Router();
const revokeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many session revoke attempts. Try again later.' },
});

router.use(authenticate);
router.get('/mine', requirePermission('sessions.self.manage'), sessionController.listOwnSessions);
router.delete('/mine/:id', revokeLimiter, requirePermission('sessions.self.manage'), sessionController.revokeOwn);
router.delete('/mine', revokeLimiter, requirePermission('sessions.self.manage'), sessionController.revokeOwn);

module.exports = router;
