const express = require('express');
const router = express.Router();
const principalController = require('../controllers/principalController');
const publicController = require('../controllers/publicController');
const { validate } = require('../middleware/schemaValidator');

/**
 * PUBLIC ROUTES
 * Accessible to all users without authentication
 */

// Roles permitted by publicController.registerPublicUser (mirrors its check;
// the controller uppercases `role` before comparing, so match case-insensitively).
const PUBLIC_REGISTRATION_ROLES = [
  'STUDENT', 'PARENT', 'TEACHER', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD'
];
const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
const DEGREE_LEVELS = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];

// Case-insensitive enum check (controllers uppercase before comparing).
const upperIn = (list) => (value) =>
  list.includes(String(value).toUpperCase())
    ? null
    : `must be one of: ${list.join(', ')}`;

const validBirthDate = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'must be a valid date';
  if (d.getTime() > Date.now()) return 'must not be in the future';
  if (d.getFullYear() < 1900) return 'must be after 1900';
  return null;
};

const registerValidation = validate({
  body: {
    fields: {
      // Common fields
      full_name: { type: 'string', required: true, minLength: 3, maxLength: 100, label: 'Full name' },
      email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Email' },
      phone_number: { type: 'phone', maxLength: 30, label: 'Phone number' },
      password: { type: 'password', required: true, maxLength: 128, label: 'Password' },
      role: {
        type: 'string', required: true, normalize: 'upper', maxLength: 30,
        custom: upperIn(PUBLIC_REGISTRATION_ROLES), label: 'Role'
      },
      // Student fields
      student_number: { type: 'string', pattern: /^STU-\d{4}-\d{4}$/, maxLength: 20, label: 'Student number' },
      enrollment_date: { type: 'date', label: 'Enrollment date' },
      current_class_id: { type: 'integer', min: 1, label: 'Class ID' },
      date_of_birth: { type: 'date', custom: validBirthDate, label: 'Date of birth' },
      gender: {
        type: 'string', normalize: 'upper', maxLength: 10,
        custom: upperIn(GENDERS), label: 'Gender'
      },
      // Teacher / senior staff fields
      employee_id: { type: 'string', maxLength: 20, label: 'Employee ID' },
      department: { type: 'string', maxLength: 100, label: 'Department' },
      qualification: {
        type: 'string', normalize: 'upper', maxLength: 20,
        custom: upperIn(DEGREE_LEVELS), label: 'Qualification'
      },
      age: { type: 'integer', min: 1, max: 120, label: 'Age' },
      // Parent fields
      relationship: { type: 'string', maxLength: 40, label: 'Relationship' },
      address: { type: 'string', maxLength: 1000, label: 'Address' },
      preferred_language: { type: 'string', maxLength: 20, label: 'Preferred language' }
    }
    // Not strict: role-conditional optional fields; the controller picks
    // explicit fields per role and ignores the rest.
  }
});

// Get School Policies (public endpoint)
// GET /api/public/policies
router.get('/policies', principalController.getAcademicPolicies);

// Landing Page Data (public endpoints)
// GET /api/public/school-info
router.get('/school-info', publicController.getSchoolInfo);

// GET /api/public/academic-programs
router.get('/academic-programs', publicController.getAcademicPrograms);

// GET /api/public/contact-info
router.get('/contact-info', publicController.getContactInfo);

// Get School Classes (public endpoint for registration form)
// GET /api/public/classes
router.get('/classes', publicController.getPublicClasses);

// Get Department names (public endpoint for teacher registration form)
// GET /api/public/departments
router.get('/departments', publicController.getPublicDepartments);

// Self-service registration for students and parents
// POST /api/public/register
router.post('/register', registerValidation, publicController.registerPublicUser);

module.exports = router;
