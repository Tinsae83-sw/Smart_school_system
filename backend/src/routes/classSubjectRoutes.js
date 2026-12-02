const express = require('express');
const router = express.Router();
const classSubjectController = require('../controllers/classSubjectController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.use(authenticate);

router.get('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'), classSubjectController.getAllClassSubjects);
router.post('/', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'), classSubjectController.assignTeacherToClassSubject);
router.delete('/:id', authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'), classSubjectController.deleteClassSubject);

module.exports = router;
