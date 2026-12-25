const express = require('express');
const router = express.Router();
const classController = require('../controllers/classController');
const { authenticate, authorizeRoles, requirePermission } = require('../middleware/authMiddleware');
const { validate, combine, intParams, paginationQuery, shortText, requiredShortText } = require('../middleware/apiValidation');

router.use(authenticate);

const classBody = {
  fields: {
    class_name: shortText(50),
    // grade_level/section intentionally not typed: clients may send numbers
    // (e.g. grade_level: 9) and the controller stringifies them.
    academic_year: requiredShortText(4, 20),
    homeroom_teacher_id: { type: 'integer', required: true, min: 1, label: 'homeroom teacher' },
    capacity: { type: 'integer', min: 1, max: 500, label: 'capacity' },
    is_active: { type: 'boolean', label: 'active flag' },
    stream: shortText(30),
    grade_level: { type: 'any', label: 'grade level' }
  }
};

const autoGenerateBody = {
  fields: {
    grade: { type: 'number', required: true, min: 1, max: 12, label: 'grade' },
    academic_year: requiredShortText(4, 20),
    max_per_class: { type: 'integer', min: 1, max: 500 },
    student_numbers: {
      type: 'array',
      maxLength: 500,
      each: { type: 'string', maxLength: 20 }
    }
  }
};

router.get('/',
  authorizeRoles('VP_ACADEMIC', 'DEPARTMENT_HEAD'),
  requirePermission('academic.structure.read'),
  validate(combine(paginationQuery, {
    query: {
      fields: {
        academic_year: shortText(20),
        search: shortText(100)
      }
    }
  })),
  classController.getClasses);

router.post('/auto-generate',
  authorizeRoles('VP_ACADEMIC'),
  requirePermission('academic.structure.manage'),
  validate({ body: autoGenerateBody }),
  classController.autoGenerateClasses);

router.get('/:id/roster',
  authorizeRoles('VP_ACADEMIC', 'DEPARTMENT_HEAD'),
  requirePermission('academic.structure.read'),
  validate(intParams('id')),
  classController.getClassRoster);

router.post('/',
  authorizeRoles('VP_ACADEMIC'),
  requirePermission('academic.structure.manage'),
  validate({ body: classBody }),
  classController.createClass);

router.put('/:id',
  authorizeRoles('VP_ACADEMIC'),
  requirePermission('academic.structure.manage'),
  validate(combine(intParams('id'), { body: classBody })),
  classController.updateClass);

router.delete('/:id',
  authorizeRoles('VP_ACADEMIC'),
  requirePermission('academic.structure.manage'),
  validate(intParams('id')),
  classController.deleteClass);

module.exports = router;
