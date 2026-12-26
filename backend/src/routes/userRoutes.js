const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const userLifecycleController = require('../controllers/userLifecycleController');
const { authenticate, authorizeRoles, requirePermission } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/schemaValidator');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!/\.csv$/i.test(file.originalname || '')) {
      return callback(new Error('Upload a .csv file.'));
    }
    return callback(null, true);
  },
});
const csvUploadWithErrors = (req, res, next) => csvUpload.single('file')(req, res, async (error) => {
  if (error) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: error.message || 'Invalid CSV upload.' });
  }
  try {
    const { getSetting } = require('../utils/systemSettings');
    const limit = (await getSetting('upload_limit_bytes')).bytes;
    if (req.file && req.file.size > limit) return res.status(413).json({ error: 'CSV upload exceeds the configured limit.' });
    return next();
  } catch {
    return res.status(500).json({ error: 'Unable to verify upload limit.' });
  }
});
const sensitiveActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sensitive account actions. Try again later.' },
});
const accountCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many account creation requests. Try again later.' },
});
const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many import attempts. Try again later.' },
});

/**
 * USER MANAGEMENT ROUTES
 * All routes are prefixed with /api/admin/users
 */

// The DB UserRole enum contains more values, but account creation intentionally
// restricts administrators to this registrable role list.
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
  staff_role: { type: 'string', maxLength: 50, label: 'Staff role' }
};

const registerUserValidation = validate({
  body: {
    fields: {
      ...profileFields,
      first_name: { ...profileFields.first_name, required: true },
      middle_name: { ...profileFields.middle_name, required: true },
      last_name: { ...profileFields.last_name, required: true },
      email: { ...profileFields.email, required: true },
      role: { type: 'string', required: true, values: REGISTRABLE_ROLES, label: 'Role' },
      // Only meaningful for PARENT registrations; the controller enforces
      // presence + exact list there, so only check the enum when it is sent.
      relationship: {
        type: 'string', maxLength: 40, label: 'Relationship',
        custom: (v, req) => (req.body?.role === 'PARENT' && v !== undefined && !RELATIONSHIPS.includes(v))
          ? `must be one of: ${RELATIONSHIPS.join(', ')}`
          : null
      }
    },
    strict: true
  }
});

const registerFinancialOfficerValidation = validate({
  body: {
    fields: {
      first_name: { ...profileFields.first_name, required: true },
      middle_name: { ...profileFields.middle_name, required: true },
      last_name: { ...profileFields.last_name, required: true },
      email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Email' },
      phone_number: { type: 'phone', maxLength: 30, label: 'Phone number' },
      preferred_language: { type: 'string', maxLength: 20, label: 'Preferred language' }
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
      },
      search: { type: 'string', maxLength: 100, normalize: 'trim', label: 'Search' },
      page: { type: 'integer', min: 1, max: 100000, label: 'Page' },
      pageSize: { type: 'integer', min: 1, max: 100, label: 'Page size' },
      locked: {
        type: 'string', normalize: 'lower', label: 'Locked status',
        custom: (v) => ['locked', 'unlocked'].includes(String(v).trim().toLowerCase())
          ? null
          : 'must be one of: locked, unlocked'
      },
    }
  }
});

const updateUserValidation = validate({
  params: idParam.params,
  body: {
    fields: {
      ...profileFields,
      role: { type: 'string', values: ALL_USER_ROLES, label: 'Role' },
      // Extra fields only meaningful on update:
      subjects: { type: 'array', maxLength: 50, each: { type: 'string', maxLength: 100 }, label: 'Subjects' },
      grade_levels: { type: 'array', maxLength: 30, each: { type: 'integer', min: 1, max: 20 }, label: 'Grade levels' }
    },
    strict: true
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
  params: idParam.params,
  body: {
    fields: {
      confirmation_email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Confirmation email' }
    },
    strict: true
  }
});

const unlockUserValidation = validate({ params: idParam.params });

router.use(authenticate, authorizeRoles('ADMIN'), requirePermission('users.manage'));

// Register new user (Teacher, Student, or Parent)
// POST /api/admin/users
router.post('/', accountCreationLimiter, registerUserValidation, userLifecycleController.createUser);

// Register a financial officer (administrator only)
router.post('/financial-officers', accountCreationLimiter, registerFinancialOfficerValidation, userLifecycleController.createFinancialOfficer);

router.get('/import/template', userLifecycleController.getImportTemplate);
router.post('/import/preview', importLimiter, csvUploadWithErrors, userLifecycleController.importPreview);
router.post('/import', importLimiter, csvUploadWithErrors, userLifecycleController.importUsers);

// Link parent to student
// POST /api/admin/users/link-parent
router.post('/link-parent', linkParentValidation, userController.linkParentToStudent);

// Get all users (with optional filters)
// GET /api/admin/users?role=STUDENT&status=active
router.get('/', getUsersValidation, userLifecycleController.getUsers);

// Get user by ID
// GET /api/admin/users/:id
router.get('/:id', validate(idParam), userLifecycleController.getUserById);

// Get audit history for a user (personal-info changes etc.)
// GET /api/admin/users/:id/history
router.get('/:id/history', validate(idParam), userController.getUserAuditHistory);

// Update user
// PUT /api/admin/users/:id
router.put('/:id', sensitiveActionLimiter, ensureJsonBody, updateUserValidation, userLifecycleController.updateUser);

// Toggle user status (enable/disable)
// PATCH /api/admin/users/:id/status
router.patch('/:id/status', sensitiveActionLimiter, toggleStatusValidation, userLifecycleController.toggleUserStatus);

// Reset user password
// POST /api/admin/users/:id/reset-password
router.post('/:id/reset-password', sensitiveActionLimiter, resetPasswordValidation, userLifecycleController.resetPassword);

router.post('/:id/unlock', sensitiveActionLimiter, unlockUserValidation, userLifecycleController.unlockUser);

// Delete user
// DELETE /api/admin/users/:id
router.delete('/:id', sensitiveActionLimiter, deleteUserValidation, userLifecycleController.deleteUser);

module.exports = router;
