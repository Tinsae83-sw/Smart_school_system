const express = require('express');
const router = express.Router();
const classController = require('../controllers/classController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.use(authenticate);

router.get('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'), classController.getClasses);
router.post('/auto-generate', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), classController.autoGenerateClasses);
router.get('/:id/roster', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'), classController.getClassRoster);
router.post('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), classController.createClass);
router.put('/:id', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), classController.updateClass);
router.delete('/:id', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), classController.deleteClass);

module.exports = router;
