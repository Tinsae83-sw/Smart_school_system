const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/schemaValidator');

/**
 * USER MANAGEMENT ROUTES
 * All routes are prefixed with /api/admin/users
 */

// Roles accepted by userController.registerUser (must stay in sync with its
// validRoles list — the DB UserRole enum contains more, but this endpoint
// intentionally restricts which roles an admin may create here).
const REGISTRABLE_ROLES = [
  'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION',
  'DEPARTMENT_HEAD', 'TEACHER', 'STUDENT', 'PARENT',
  'PTSA_REPRESENTATIVE', 'SIC_MEMBER', 'FINANCIAL_OFFICER',
  'REGISTRAR', 'NON_ACADEMIC_STAFF'
];
// Full DB UserRole enum — used for the GET /?role= filter only.
const ALL_USER_ROLES = [
  'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION',
  'DEPARTMENT_HEAD', 'TEACHER', 'STUDENT', 'PARENT', 'PTSA_REPRESENTATIVE',
  'SIC_MEMBER', 'NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER', 'REGISTRAR'
];
const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
const DEGREE_LEVELS = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
const RELATIONSHIPS = ['Father', 'Mother', 'Guardian'];

// Case-insensitive enum check (controllers uppercase before comparing, so the
// schema must accept any casing). Returns an error string or null.
const upperIn = (list) => (value) =>
  list.includes(String(value).toUpperCase())
    ? null
    : `must be one of: ${list.join(', ')}`;

// Reasonable date-of-birth bounds: valid date, not in the future, not before 1900.
const validBirthDate = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'must be a valid date';
  if (d.getTime() > Date.now()) return 'must not be in the future';
  if (d.getFullYear() < 1900) return 'must be after 1900';
  return null;
};

const idParam = {
  params: {
    fields: {
      id: { type: 'integer', required: true, min: 1, label: 'User ID' }
    }
  }
};

// Shared optional field specs reused by registerUser and updateUser.
const profileFields = {
  first_name: { type: 'string', required: false, pattern: /^[\p{L}\p{M}][\p{L}\p{M}\s'\u2010-\u2015-]*$/u, maxLength: 50, normalize: 'trim', label: 'First name' },
  middle_name: { type: 'string', required: false, pattern: /^[\p{L}\p{M}][\p{L}\p{M}\s'\u2010-\u2015-]*$/u, maxLength: 50, normalize: 'trim', label: 'Middle name' },
  last_name: { type: 'string', required: false, pattern: /^[\p{L}\p{M}][\p{L}\p{M}\s'\u2010-\u2015-]*$/u, maxLength: 50, normalize: 'trim', label: 'Last name' },
  email: { type: 'email', normalize: 'lower', maxLength: 100, label: 'Email' },
  phone_number: { type: 'phone', maxLength: 30, label: 'Phone number' },
  // Teacher fields
  employee_id: { type: 'string', maxLength: 20, label: 'Employee ID' },
  department: { type: 'string', maxLength: 100, label: 'Department' },
  degree_level: { type: 'string', normalize: 'upper', maxLength: 20, custom: upperIn(DEGREE_LEVELS), label: 'Degree level' },
  grade_levels: { type: 'array', maxLength: 30, each: { type: 'integer', min: 1, max: 20 }, label: 'Grade levels' },
  age: { type: 'integer', min: 1, max: 120, label: 'Age' },
  experience_years: { type: 'integer', min: 0, max: 60, label: 'Experience (years)' },
  hire_date: { type: 'date', label: 'Hire date' },
  gender: { type: 'string', normalize: 'upper', maxLength: 10, custom: upperIn(GENDERS), label: 'Gender' },
  // Student fields
  student_number: { type: 'string', pattern: /^STU-\d{4}-\d{4}$/, maxLength: 20, label: 'Student number' },
  enrollment_date: { type: 'date', label: 'Enrollment date' },
  current_class_name: { type: 'string', maxLength: 50, label: 'Current class' },
  current_class_id: { type: 'integer', min: 1, label: 'Class ID' },
  date_of_birth: { type: 'date', custom: validBirthDate, label: 'Date of birth' },
  // Parent fields
  relationship: { type: 'string', maxLength: 40, label: 'Relationship' },
  preferred_language: { type: 'string', maxLength: 20, label: 'Preferred language' },
  address: { type: 'string', maxLength: 1000, label: 'Address' },
  appointment_date: { type: 'date', label: 'Appointment date' },
  access_level: { type: 'string', maxLength: 20, label: 'Access level' },
  position: { type: 'string', maxLength: 50, label: 'Position' },
  sic_role: { type: 'string', maxLength: 100, label: 'SIC role' },
  term_start: { type: 'date', label: 'Term start' },
  term_end: { type: 'date', label: 'Term end' },
  staff_role: { type: 'string', maxLength: 50, label: 'Staff role' },
  hire_date: { type: 'date', label: 'Hire date' }
};

const registerUserValidation = validate({
  body: {
    fields: {
      ...profileFields,
      first_name: { ...profileFields.first_name, required: true },
      middle_name: { ...profileFields.middle_name, required: true },
      last_name: { ...profileFields.last_name, required: true },
      email: { ...profileFields.email, required: true },
      password: { type: 'password', required: true, maxLength: 128, label: 'Password' },
      role: { type: 'string', required: true, values: REGISTRABLE_ROLES, label: 'Role' },
      // Only meaningful for PARENT registrations; the controller enforces
      // presence + exact list there, so only check the enum when it is sent.
      relationship: {
        type: 'string', maxLength: 40, label: 'Relationship',
        custom: (v, req) => (req.body?.role === 'PARENT' && v !== undefined && !RELATIONSHIPS.includes(v))
          ? `must be one of: ${RELATIONSHIPS.join(', ')}`
          : null
      }
    }
    // Not strict: many optional role-specific fields; the controller picks
    // explicit fields, but extra keys are ignored rather than rejected.
  }
});

const registerFinancialOfficerValidation = validate({
  body: {
    fields: {
      full_name: { type: 'string', required: true, minLength: 3, maxLength: 100, label: 'Full name' },
      email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Email' },
      phone_number: { type: 'phone', maxLength: 30, label: 'Phone number' },
      password: { type: 'password', required: true, maxLength: 128, label: 'Password' }
    },
    strict: true
  }
});

const linkParentValidation = validate({
  body: {
    fields: {
      student_user_id: { type: 'integer', required: true, min: 1, label: 'Student user ID' },
      parent_user_id: { type: 'integer', required: true, min: 1, label: 'Parent user ID' },
      relationship: {
        type: 'string', maxLength: 40, label: 'Relationship',
        custom: (v) => RELATIONSHIPS.includes(String(v).trim())
          ? null
          : `must be one of: ${RELATIONSHIPS.join(', ')}`
      }
    },
    strict: true
  }
});

const getUsersValidation = validate({
  query: {
    fields: {
      role: {
        type: 'string', normalize: 'upper', label: 'Role',
        custom: upperIn(ALL_USER_ROLES)
      },
      status: {
        type: 'string', normalize: 'lower', label: 'Status',
        custom: (v) => ['active', 'inactive'].includes(String(v).trim().toLowerCase())
          ? null
          : 'must be one of: active, inactive'
      }
    }
  }
});

const updateUserValidation = validate({
  params: idParam.params,
  body: {
    fields: {
      ...profileFields,
      // Extra fields only meaningful on update:
      subjects: { type: 'array', maxLength: 50, each: { type: 'string', maxLength: 100 }, label: 'Subjects' },
      grade_levels: { type: 'array', maxLength: 30, each: { type: 'integer', min: 1, max: 20 }, label: 'Grade levels' }
    }
  }
});

const toggleStatusValidation = validate({
  params: idParam.params,
  body: {
    fields: {
      is_active: { type: 'boolean', required: true, label: 'Active status' }
    },
    strict: true
  }
});

const ensureJsonBody = (req, res, next) => {
  if (req.body == null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    req.body = {};
  }
  next();
};

const resetPasswordValidation = validate({
  params: idParam.params
});

const deleteUserValidation = validate({
  params: idParam.params
});

router.use(authenticate, authorizeRoles('ADMIN'));

// Register new user (Teacher, Student, or Parent)
// POST /api/admin/users
router.post('/', registerUserValidation, userController.registerUser);

// Register a financial officer (administrator only)
router.post('/financial-officers', registerFinancialOfficerValidation, userController.registerFinancialOfficer);

// Link parent to student
// POST /api/admin/users/link-parent
router.post('/link-parent', linkParentValidation, userController.linkParentToStudent);

// Get all users (with optional filters)
// GET /api/admin/users?role=STUDENT&status=active
router.get('/', getUsersValidation, userController.getUsers);

// Get user by ID
// GET /api/admin/users/:id
router.get('/:id', validate(idParam), userController.getUserById);

// Update user
// PUT /api/admin/users/:id
router.put('/:id', ensureJsonBody, updateUserValidation, userController.updateUser);

// Toggle user status (enable/disable)
// PATCH /api/admin/users/:id/status
router.patch('/:id/status', toggleStatusValidation, userController.toggleUserStatus);

// Reset user password
// POST /api/admin/users/:id/reset-password
router.post('/:id/reset-password', resetPasswordValidation, userController.resetPassword);

// Get grades for a student by user id
// GET /api/admin/users/:id/grades
router.get('/:id/grades', validate(idParam), userController.getStudentGrades);

// Get grades assigned by a teacher (by user id)
// GET /api/admin/users/:id/assigned-grades
router.get('/:id/assigned-grades', validate(idParam), userController.getTeacherAssignedGrades);

// Delete user
// DELETE /api/admin/users/:id
router.delete('/:id', deleteUserValidation, userController.deleteUser);

module.exports = router;
