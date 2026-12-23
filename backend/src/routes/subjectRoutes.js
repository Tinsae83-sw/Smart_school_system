const express = require('express');
const router = express.Router();
const subjectController = require('../controllers/subjectController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { validate, combine, intParams, paginationQuery, requiredShortText, shortText } = require('../middleware/apiValidation');

router.use(authenticate);

const subjectBody = {
  fields: {
    subject_name: requiredShortText(2, 100),
    subject_code: requiredShortText(2, 20),
    credit_hour: { type: 'integer', min: 1, max: 10, label: 'credit hour' },
    department: shortText(100),
    grade_levels: {
      type: 'array',
      maxLength: 20,
      each: { type: 'integer', min: 1, max: 12 }
    }
  }
};

router.get('/',
  authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC', 'DEPARTMENT_HEAD'),
  validate(paginationQuery),
  subjectController.getSubjects);

router.post('/',
  authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'),
  validate({ body: subjectBody }),
  subjectController.createSubject);

router.put('/:id',
  authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'),
  validate(combine(intParams('id'), { body: subjectBody })),
  subjectController.updateSubject);

router.delete('/:id',
  authorizeRoles('ADMIN', 'SUPER_ADMIN', 'VP_ACADEMIC'),
  validate(intParams('id')),
  subjectController.deleteSubject);

module.exports = router;
