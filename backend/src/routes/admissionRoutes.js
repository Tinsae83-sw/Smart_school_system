const express = require('express');
const router = express.Router();
const admissionController = require('../controllers/admissionController');
const userLifecycleController = require('../controllers/userLifecycleController');
const { authenticate, authorizeRoles, requirePermission, rejectIdentityFieldChanges } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/schemaValidator');
const { isValidEmergencyContactNamePart, isAtLeastAgeOnDate } = require('../utils/registrationRules');
const rateLimit = require('express-rate-limit');

const missingCredentialsReportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reports. Please try again later.' },
});

const missingCredentialsReportValidation = validate({
  body: {
    fields: {
      reference: { type: 'string', required: true, minLength: 1, maxLength: 30, normalize: 'trim', label: 'Application ID or student number' },
      email: { type: 'email', required: true, maxLength: 150, normalize: 'lower', label: 'Expected email' },
    },
    strict: true,
  },
});

// Enum values mirrored from admissionController.js (kept in sync manually —
// the controller remains the authority and re-checks them).
const ADMISSION_TYPE_VALUES = ['NEW_ADMISSION', 'TRANSFER'];
const STORED_ADMISSION_TYPE_VALUES = ['NEW_ADMISSION', 'TRANSFER', 'RETURNING'];
const STREAM_VALUES = ['NATURAL_SCIENCE', 'SOCIAL_SCIENCE'];
const APPLICATION_STATUS_VALUES = [
  'INCOMPLETE', 'PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'SUSPENDED'
];
const DOCUMENT_TYPE_VALUES = [
  'BIRTH_CERTIFICATE', 'PREVIOUS_CERTIFICATE', 'TRANSCRIPT',
  'TRANSFER_CERTIFICATE', 'OTHER'
];
const GENDERS = ['MALE', 'FEMALE'];

// Case-insensitive enum check (the controller uppercases gender before
// comparing). Returns an error string or null.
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
  if (!isAtLeastAgeOnDate(d, new Date(), 14)) return 'student must be at least 14 years old on the registration date';
  return null;
};

// Ensure req.body is at least an object so optional-body PATCH/PUT requests
// (e.g. a bare PATCH with no JSON content-type) don't fail validation with
// "body is required" when every field is optional.
const ensureJsonBody = (req, res, next) => {
  if (req.body == null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    req.body = {};
  }
  next();
};

const intParam = (name, label) => ({
  params: {
    fields: {
      [name]: { type: 'integer', required: true, min: 1, label }
    }
  }
});

const createApplicationValidation = validate({
  body: {
    fields: {
      student: {
        type: 'object',
        fields: {
          first_name: { type: 'string', required: true, minLength: 1, maxLength: 100, label: 'First name' },
          middle_name: { type: 'string', required: true, minLength: 1, maxLength: 50, label: 'Middle name' },
          last_name: { type: 'string', required: true, minLength: 1, maxLength: 100, label: 'Last name' },
          gender: {
            type: 'string', required: true, normalize: 'upper', maxLength: 10,
            custom: upperIn(GENDERS), label: 'Gender'
          },
          date_of_birth: { type: 'date', required: true, custom: validBirthDate, label: 'Date of birth' },
          student_phone: { type: 'phone', maxLength: 30, label: 'Student phone' },
          emergency_contact_phone: { type: 'phone', maxLength: 30, label: 'Emergency contact phone' },
          student_email: { type: 'email', required: true, normalize: 'lower', maxLength: 150, label: 'Student email' },
          religion: { type: 'string', maxLength: 50, label: 'Religion' },
          home_address: { type: 'string', maxLength: 2000, label: 'Home address' },
          emergency_contact_first_name: {
            type: 'string', required: true, minLength: 2, maxLength: 50,
            custom: (value) => isValidEmergencyContactNamePart(value)
              ? null
              : 'must be 2 to 50 Latin or Ethiopic letters, spaces, apostrophes, or hyphens',
            label: 'Emergency contact first name'
          },
          emergency_contact_middle_name: {
            type: 'string', required: true, minLength: 2, maxLength: 50,
            custom: (value) => isValidEmergencyContactNamePart(value)
              ? null
              : 'must be 2 to 50 Latin or Ethiopic letters, spaces, apostrophes, or hyphens',
            label: 'Emergency contact middle name'
          },
          emergency_contact_last_name: {
            type: 'string', required: true, minLength: 2, maxLength: 50,
            custom: (value) => isValidEmergencyContactNamePart(value)
              ? null
              : 'must be 2 to 50 Latin or Ethiopic letters, spaces, apostrophes, or hyphens',
            label: 'Emergency contact last name'
          },
          place_of_birth: { type: 'string', maxLength: 100, label: 'Place of birth' },
          photo_url: { type: 'string', maxLength: 500, label: 'Photo URL' }
        }
      },
      academic: {
        type: 'object',
        fields: {
          admission_type: { type: 'string', required: true, values: ADMISSION_TYPE_VALUES, label: 'Admission type' },
          current_class_id: { type: 'integer', min: 1, label: 'Class ID' },
          grade_level: { type: 'integer', min: 9, max: 12, label: 'Grade level' },
          stream: { type: 'string', values: STREAM_VALUES, maxLength: 30, label: 'Stream' },
          previous_school_name: { type: 'string', maxLength: 200, label: 'Previous school name' },
          previous_grade: { type: 'string', maxLength: 50, label: 'Previous grade' },
          previous_academic_year: { type: 'string', maxLength: 20, label: 'Previous academic year' },
          transfer_date: { type: 'date', label: 'Transfer date' },
          records: {
            type: 'array', maxLength: 50,
            each: {
              type: 'object',
              fields: {
                school_name: { type: 'string', maxLength: 200, label: 'School name' },
                grade: { type: 'string', maxLength: 50, label: 'Grade' },
                academic_year: { type: 'string', maxLength: 20, label: 'Academic year' }
              }
            },
            label: 'Academic records'
          }
        }
      },
      guardians: {
        type: 'array', required: false, minLength: 0, maxLength: 10,
        each: {
          type: 'object',
          fields: {
            first_name: { type: 'string', required: true, minLength: 1, maxLength: 50, label: 'Guardian first name' },
            middle_name: { type: 'string', required: true, minLength: 1, maxLength: 50, label: 'Guardian middle name' },
            last_name: { type: 'string', required: true, minLength: 1, maxLength: 50, label: 'Guardian last name' },
            relationship: { type: 'string', required: true, values: ['Father', 'Mother', 'Guardian'], label: 'Relationship' },
            email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Guardian email' },
            phone_number: { type: 'phone', maxLength: 30, label: 'Guardian phone' },
            preferred_language: { type: 'string', maxLength: 20, label: 'Preferred language' }
          }
        },
        label: 'Guardians'
      },
      no_guardian_available: { type: 'boolean', label: 'No guardian available' },
      guardian_exception_reason: { type: 'string', maxLength: 40, label: 'Guardian exception reason' },
      guardian_exception_note: { type: 'string', maxLength: 1000, label: 'Guardian exception note' },
      declaration_accepted: { type: 'boolean', required: true, label: 'Declaration accepted' }
    }
    // Not strict: the controller reads explicit nested fields only, but extra
    // keys are ignored rather than rejected to preserve the API contract.
  }
});

const listApplicationsValidation = validate({
  query: {
    fields: {
      status: {
        type: 'string', normalize: 'upper', label: 'Status',
        custom: upperIn(APPLICATION_STATUS_VALUES)
      },
      admission_type: {
        type: 'string', normalize: 'upper', label: 'Admission type',
        custom: upperIn(STORED_ADMISSION_TYPE_VALUES)
      },
      search: { type: 'string', maxLength: 100, label: 'Search' },
      page: { type: 'integer', min: 1, max: 100000, label: 'Page' },
      limit: { type: 'integer', min: 1, max: 100, label: 'Limit' }
    }
  }
});

const searchParentsValidation = validate({
  query: {
    fields: {
      q: { type: 'string', required: true, minLength: 2, maxLength: 100, label: 'Search query' }
    }
  }
});

const transitionBodyValidation = (requiredReason) => validate({
  params: intParam('id', 'Application ID').params,
  body: {
    fields: {
      reason: {
        type: 'string',
        required: requiredReason,
        minLength: requiredReason ? 1 : undefined,
        maxLength: 1000,
        label: 'Reason'
      }
    }
  }
});

const documentVerificationValidation = validate({
  params: intParam('documentId', 'Document ID').params,
  body: {
    fields: {
      comment: { type: 'string', maxLength: 1000, label: 'Comment' }
    }
  }
});

const uploadDocumentValidation = validate({
  params: intParam('id', 'Application ID').params,
  body: {
    fields: {
      document_type: {
        type: 'string', required: true, maxLength: 50,
        custom: (v) => DOCUMENT_TYPE_VALUES.includes(String(v).toUpperCase())
          ? null
          : `must be one of: ${DOCUMENT_TYPE_VALUES.join(', ')}`,
        label: 'Document type'
      },
      academic_year: { type: 'string', maxLength: 20, label: 'Academic year' },
      previous_school_name: { type: 'string', maxLength: 200, label: 'Previous school name' }
    }
  }
});

const updateStudentValidation = validate({
  params: intParam('studentId', 'Student ID').params,
  body: {
    fields: {
      gender: {
        type: 'string', normalize: 'upper', maxLength: 10,
        custom: upperIn(['MALE', 'FEMALE', 'OTHER']), label: 'Gender'
      },
      grade_level: { type: 'integer', min: 1, max: 20, label: 'Grade level' },
      student_number: { type: 'string', maxLength: 20, label: 'Student number' },
      current_class_id: { type: 'integer', min: 1, label: 'Current class' }
    },
    strict: true
  }
});

const unenrollStudentValidation = validate({
  params: intParam('studentId', 'Student ID').params,
  body: {
    fields: {
      reason: { type: 'string', required: true, minLength: 3, maxLength: 1000, label: 'Reason' },
      confirmation: { type: 'string', required: true, maxLength: 20, label: 'Confirmation' }
    },
    strict: true
  }
});

const transferStudentValidation = validate({
  params: intParam('studentId', 'Student ID').params,
  body: {
    fields: {
      to_school: { type: 'string', required: true, minLength: 2, maxLength: 200, label: 'Destination school' },
      reason: { type: 'string', required: true, minLength: 3, maxLength: 2000, label: 'Transfer reason' },
      transfer_date: { type: 'date', required: true, label: 'Transfer date' },
      override_requested: { type: 'boolean', label: 'Clearance override' },
      override_reason: { type: 'string', maxLength: 2000, label: 'Override reason' }
    },
    strict: true
  }
});

const assignStudentValidation = validate({
  params: intParam('studentId', 'Student ID').params,
  body: {
    fields: {
      current_class_id: { type: 'integer', required: true, min: 1, label: 'Current class' },
      reason: { type: 'string', maxLength: 1000, label: 'Reason' }
    },
    strict: true
  }
});

const returningStudentLookupValidation = validate({
  query: {
    fields: {
      student_number: { type: 'string', required: true, minLength: 2, maxLength: 20, label: 'Student ID' },
    },
  },
});

const createReturningRequestValidation = validate({
  body: {
    fields: {
      student_id: { type: 'integer', required: true, min: 1, label: 'Student ID' },
      request_type: { type: 'string', required: true, values: ['PROMOTION', 'REPEAT'], label: 'Request type' },
      target_stream: { type: 'string', values: STREAM_VALUES, label: 'Target stream' },
    },
    strict: true,
  },
});

const returningRequestsValidation = validate({
  query: {
    fields: {
      status: { type: 'string', normalize: 'upper', values: ['ALL', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'], label: 'Status' },
      request_type: { type: 'string', normalize: 'upper', values: ['PROMOTION', 'REPEAT'], label: 'Request type' },
      search: { type: 'string', maxLength: 100, label: 'Search' },
    },
  },
});

const returningDecisionValidation = (required) => validate({
  params: intParam('id', 'Request ID').params,
  body: {
    fields: {
      reason: { type: 'string', required, minLength: required ? 3 : undefined, maxLength: 1000, label: 'Reason' },
    },
    strict: true,
  },
});

const activeStudentCredentialRecoveryValidation = validate({
  params: {
    fields: {
      id: { type: 'integer', required: true, min: 1, label: 'Application ID' },
      userId: { type: 'integer', required: true, min: 1, label: 'User ID' },
    },
  },
  body: {
    fields: {
      confirmed_no_other_delivery: { type: 'boolean', label: 'No other credential delivery method' },
      reason: { type: 'string', maxLength: 1000, label: 'Recovery reason' },
    },
    strict: true,
  },
});

router.post(
  '/credential-delivery-reports',
  missingCredentialsReportLimiter,
  missingCredentialsReportValidation,
  admissionController.reportMissingCredentials
);

router.use(authenticate);

// Applications
router.get('/registration-status', admissionController.getRegistrationStatus);
router.get('/applications/pending-count', admissionController.getPendingAdmissionCount);
router.get('/students/lookup', authorizeRoles('REGISTRAR'), returningStudentLookupValidation, admissionController.lookupReturningStudent);
router.post('/returning-requests', authorizeRoles('REGISTRAR'), createReturningRequestValidation, admissionController.createReturningRequest);
router.get('/returning-requests', returningRequestsValidation, admissionController.listReturningRequests);
router.patch('/returning-requests/:id/approve', authorizeRoles('PRINCIPAL'), returningDecisionValidation(false), admissionController.reviewReturningRequest);
router.patch('/returning-requests/:id/reject', authorizeRoles('PRINCIPAL'), returningDecisionValidation(true), admissionController.reviewReturningRequest);
router.post('/applications', createApplicationValidation, admissionController.createApplication);
router.get('/applications', listApplicationsValidation, admissionController.listApplications);
router.get('/applications/:id', validate(intParam('id', 'Application ID')), admissionController.getApplication);
router.get('/by-student/:studentId', validate(intParam('studentId', 'Student ID')), admissionController.getApplicationByStudent);
router.patch('/applications/:id/submit', validate(intParam('id', 'Application ID')), admissionController.submitApplication);
router.post('/applications/:id/resend-credentials', ensureJsonBody, validate(intParam('id', 'Application ID')), admissionController.resendApplicationCredentials);
router.get('/applications/:id/credential-deliveries', validate(intParam('id', 'Application ID')), admissionController.getApplicationCredentialDeliveries);
router.post(
  '/applications/:id/users/:userId/resend-credentials',
  ensureJsonBody,
  authorizeRoles('ADMIN', 'REGISTRAR'),
  activeStudentCredentialRecoveryValidation,
  userLifecycleController.resendActiveStudentCredentials
);
router.post('/applications/:id/users/:userId/resend-approval-email', validate({
  params: {
    fields: {
      id: { type: 'integer', required: true, min: 1, label: 'Application ID' },
      userId: { type: 'integer', required: true, min: 1, label: 'User ID' },
    },
  },
}), admissionController.resendAdmissionApprovalEmail);
router.post('/applications/:id/users/:userId/view-temporary-password', ensureJsonBody, validate(intParam('id', 'Application ID')), admissionController.viewAdmissionTemporaryPassword);
router.patch('/applications/:id/approve', authorizeRoles('PRINCIPAL'), validate(intParam('id', 'Application ID')), admissionController.approveApplication);
router.patch('/applications/:id/reject', authorizeRoles('PRINCIPAL'), ensureJsonBody, transitionBodyValidation(true), admissionController.rejectApplication);
router.patch('/applications/:id/request-information', authorizeRoles('PRINCIPAL'), ensureJsonBody, transitionBodyValidation(true), admissionController.requestApplicationInformation);

// Documents (upload uses the global multer instance from server.js)
router.post('/applications/:id/photo', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
}, validate(intParam('id', 'Application ID')), admissionController.uploadStudentPhoto);
router.post('/applications/:id/documents', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
}, uploadDocumentValidation, admissionController.uploadDocument);
router.get('/applications/:id/documents', validate(intParam('id', 'Application ID')), admissionController.listApplicationDocuments);
router.get('/documents/:documentId/download', validate(intParam('documentId', 'Document ID')), admissionController.downloadDocument);
router.patch('/documents/:documentId/verify', ensureJsonBody, documentVerificationValidation, admissionController.verifyDocument);
router.patch('/documents/:documentId/reject', ensureJsonBody, documentVerificationValidation, admissionController.rejectDocument);
router.patch('/documents/:documentId/request-correction', ensureJsonBody, documentVerificationValidation, admissionController.requestDocumentCorrection);

// Students grouped by class (sidebar listing)
router.get('/students-by-class', requirePermission('students.directory.manage'), admissionController.getStudentsByClass);
router.get('/classes/:classId/students', requirePermission('students.directory.manage'), validate(intParam('classId', 'Class ID')), admissionController.getClassStudents);
router.put('/students/:studentId', requirePermission('students.enrollment.manage'), ensureJsonBody, rejectIdentityFieldChanges, updateStudentValidation, admissionController.updateStudent);
router.post('/students/:studentId/enroll', requirePermission('students.enrollment.manage'), ensureJsonBody, assignStudentValidation, admissionController.assignStudentEnrollment);
router.delete('/students/:studentId', requirePermission('students.enrollment.manage'), ensureJsonBody, unenrollStudentValidation, admissionController.deleteStudent);
router.get('/students/:studentId/transfer-clearance', requirePermission('students.enrollment.manage'), validate(intParam('studentId', 'Student ID')), admissionController.getStudentTransferClearance);
router.post('/students/:studentId/transfers', requirePermission('students.enrollment.manage'), ensureJsonBody, transferStudentValidation, admissionController.transferStudentOutOfSchool);
router.get('/transfers', requirePermission('students.enrollment.manage'), admissionController.listStudentTransfers);
router.get('/transfers/:transferId/certificate', validate(intParam('transferId', 'Transfer ID')), admissionController.downloadTransferCertificate);
router.post('/students/:studentId/transcripts', requirePermission('transcripts.manage'), validate(intParam('studentId', 'Student ID')), admissionController.generateOfficialTranscript);
router.get('/transcripts', requirePermission('transcripts.manage'), admissionController.listOfficialTranscripts);
router.patch('/transcripts/:transcriptId/revoke', requirePermission('transcripts.manage'), ensureJsonBody, validate(intParam('transcriptId', 'Transcript ID')), admissionController.revokeOfficialTranscript);
router.get('/transcripts/:transcriptId/download', validate(intParam('transcriptId', 'Transcript ID')), admissionController.downloadOfficialTranscript);

// Parent search (for linking existing accounts)
router.get('/parents/search', searchParentsValidation, admissionController.searchParents);

module.exports = router;
