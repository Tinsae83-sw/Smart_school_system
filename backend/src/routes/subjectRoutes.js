const express = require('express');
const router = express.Router();
const subjectController = require('../controllers/subjectController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.use(authenticate);

router.get('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'), subjectController.getSubjects);
router.post('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), subjectController.createSubject);
router.put('/:id', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), subjectController.updateSubject);
router.delete('/:id', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), subjectController.deleteSubject);

module.exports = router;
