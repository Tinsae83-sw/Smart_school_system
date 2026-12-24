const express = require('express');
const router = express.Router();
const classSubjectController = require('../controllers/classSubjectController');
const { authenticate, authorizeRoles, requirePermission } = require('../middleware/authMiddleware');
const { validate, intParams, paginationQuery } = require('../middleware/apiValidation');

router.use(authenticate);

router.get('/',
  authorizeRoles('VP_ACADEMIC', 'DEPARTMENT_HEAD'),
  requirePermission('academic.structure.read'),
  validate(paginationQuery),
  classSubjectController.getAllClassSubjects);

router.post('/',
  authorizeRoles('VP_ACADEMIC'),
  requirePermission('academic.structure.manage'),
  validate({
    body: {
      fields: {
        class_id: { type: 'integer', required: true, min: 1, label: 'class' },
        subject_id: { type: 'integer', required: true, min: 1, label: 'subject' },
        teacher_id: { type: 'integer', required: true, min: 1, label: 'teacher' },
        credit_hour: { type: 'integer', min: 1, max: 20, label: 'credit hour' }
      }
    }
  }),
  classSubjectController.assignTeacherToClassSubject);

router.delete('/:id',
  authorizeRoles('VP_ACADEMIC', 'DEPARTMENT_HEAD'),
  requirePermission('academic.class_subject.delete'),
  validate(intParams('id')),
  classSubjectController.deleteClassSubject);

module.exports = router;
