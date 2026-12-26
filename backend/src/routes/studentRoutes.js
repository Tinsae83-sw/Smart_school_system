const express = require('express');
const router = express.Router();
const { authenticateStudent } = require('../middleware/studentAuth');
const { rejectIdentityFieldChanges } = require('../middleware/authMiddleware');
const {
  validate,
  combine,
  intParams,
  notificationIdOrAll,
  shortText,
  longText,
  requiredShortText,
  requiredLongText,
  dateField
} = require('../middleware/apiValidation');
const {
  getStudentDashboard,
  getStudentAnnouncements,
  getStudentNotifications,
  markNotificationRead,
  getStudentProfile,
  getStudentIdCard,
  updateStudentProfile,
  updateProfilePicture,
  uploadProfilePicture,
  changePassword,
  getStudentAssignments,
  submitAssignment,
  getStudentGrades,
  getStudentPerformance,
  getStudentTranscript,
  getStudentAttendance,
  getStudentAttendanceSummary,
  getStudentAttendanceSession,
  markStudentAttendance,
  getStudentLessonPlans,
  getStudentConduct,
  getStudentConductHistory,
  getStudentMaterials,
  getStudentPeerEvaluations,
  getStudentClassmates,
  getPeerEvaluationResults,
  submitPeerEvaluation,
  getStudentNotes,
  createStudentNote,
  updateStudentNote,
  deleteStudentNote,
  getStudentBooks,
  accessBook,
  getBookAccessLog,
  getStudentEvaluationLinks,
  getStudentTeachers,
  getActiveEvaluationForms,
  submitFormEvaluation,
  getTeacherEvaluationByToken,
  submitTeacherEvaluation,
  getStudentContacts,
  getStudentMessages,
  sendStudentMessage,
  markStudentMessageRead,
  getStudentExamSchedule,
  getStudentExamResults,
  aiQueryBook
} = require('../controllers/studentController');

// ============================================================
// DASHBOARD & OVERVIEW
// ============================================================

// GET /api/student/dashboard - Get student dashboard
router.get('/dashboard', authenticateStudent, getStudentDashboard);

// GET /api/student/profile - Get student profile
router.get('/profile', authenticateStudent, getStudentProfile);

// GET /api/student/id-card - Get the authenticated student's approved ID card data
router.get('/id-card', authenticateStudent, getStudentIdCard);

// PUT /api/student/profile - Update student profile
router.put('/profile', authenticateStudent, rejectIdentityFieldChanges, validate({
  body: {
    fields: {
      phone_number: { type: 'phone', maxLength: 20, label: 'Phone number' }
    }
  }
}), updateStudentProfile);

// PUT /api/student/profile/picture - Update profile picture
router.put('/profile/picture', authenticateStudent, validate({
  body: {
    fields: {
      profile_picture_url: shortText(500)
    }
  }
}), updateProfilePicture);

// POST /api/student/profile/photo - Upload profile picture file
router.post('/profile/photo', authenticateStudent, (req, res, next) => {
  const upload = req.upload;
  if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, uploadProfilePicture);

// POST /api/student/change-password - Change password
// NOTE: 'password' type would enforce the strong-password policy; the
// controller contract only requires >= 6 chars, so plain strings are used.
router.post('/change-password', authenticateStudent, validate({
  body: {
    fields: {
      currentPassword: requiredShortText(1, 128),
      newPassword: { type: 'string', required: true, minLength: 6, maxLength: 128, label: 'New password' }
    }
  }
}), changePassword);

// ============================================================
// ANNOUNCEMENTS & NOTIFICATIONS
// ============================================================

// GET /api/student/announcements - Get announcements
router.get('/announcements', authenticateStudent, getStudentAnnouncements);

// GET /api/student/notifications - Get notifications
router.get('/notifications', authenticateStudent, getStudentNotifications);

// POST /api/student/notifications/read - Mark notification as read
// notificationId is "all" or a numeric id (union type handled by helper)
router.post('/notifications/read', authenticateStudent, notificationIdOrAll, markNotificationRead);

// ============================================================
// ASSIGNMENTS
// ============================================================

// GET /api/student/assignments - Get student assignments
router.get('/assignments', authenticateStudent, getStudentAssignments);

// POST /api/student/assignments/:assignmentId/submit - Submit assignment (multipart file upload)
// Validation runs AFTER multer so multipart text fields are populated.
router.post('/assignments/:assignmentId/submit', authenticateStudent,
  validate(intParams('assignmentId')),
  (req, res, next) => {
    const upload = req.upload;
    if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
    upload.single('file')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  },
  validate({
    body: {
      fields: {
        file_name: shortText(255),
        file_size: { type: 'integer', min: 0, max: 100 * 1024 * 1024 },
        file_type: shortText(100)
      }
    }
  }),
  submitAssignment);

// ============================================================
// GRADES & PERFORMANCE
// ============================================================

// GET /api/student/grades - Get student grades
router.get('/grades', authenticateStudent, getStudentGrades);

// GET /api/student/performance - Get student performance
router.get('/performance', authenticateStudent, getStudentPerformance);

// GET /api/student/transcript - Get student transcript
router.get('/transcript', authenticateStudent, getStudentTranscript);

// ============================================================
// ATTENDANCE
// ============================================================

// GET /api/student/attendance - Get student attendance records
router.get('/attendance', authenticateStudent, getStudentAttendance);

// GET /api/student/attendance/summary - Get student attendance summary
router.get('/attendance/summary', authenticateStudent, getStudentAttendanceSummary);
router.get('/attendance/session', authenticateStudent, validate({
  query: { fields: { date: dateField(false) } }
}), getStudentAttendanceSession);
router.post('/attendance/mark', authenticateStudent, validate(combine({
  body: { fields: { date: dateField(false) } },
  query: { fields: { date: dateField(false) } }
})), markStudentAttendance);
router.get('/lesson-plans', authenticateStudent, getStudentLessonPlans);

// ============================================================
// CONDUCT & PEER EVALUATIONS
// ============================================================

// GET /api/student/conduct - Get student conduct grade
router.get('/conduct', authenticateStudent, getStudentConduct);

// GET /api/student/conduct/history - Get student conduct history
router.get('/conduct/history', authenticateStudent, getStudentConductHistory);

// GET /api/student/materials - Get student materials
router.get('/materials', authenticateStudent, getStudentMaterials);

// GET /api/student/classmates - Get classmates in the student's class
router.get('/classmates', authenticateStudent, getStudentClassmates);

// GET /api/student/peer-evaluations - Get student peer evaluations
router.get('/peer-evaluations', authenticateStudent, getStudentPeerEvaluations);

// GET /api/student/peer-evaluations/:evaluationId/results - Get peer evaluation results
router.get('/peer-evaluations/:evaluationId/results', authenticateStudent, validate(intParams('evaluationId')), getPeerEvaluationResults);

// POST /api/student/peer-evaluations/:evaluationId/submit - Submit peer evaluation
router.post('/peer-evaluations/:evaluationId/submit', authenticateStudent,
  validate(combine(intParams('evaluationId'), {
    body: {
      fields: {
        reviewee_id: { type: 'integer', required: true, min: 1, label: 'reviewee' },
        score: { type: 'number', required: true, min: 0, max: 10, label: 'score' },
        comments: longText(2000)
      }
    }
  })),
  submitPeerEvaluation);

// ============================================================
// NOTES & BOOKS
// ============================================================

// GET /api/student/notes - Get student notes
router.get('/notes', authenticateStudent, getStudentNotes);

const noteBody = {
  fields: {
    title: requiredShortText(1, 200),
    content: requiredLongText(20000),
    subject: shortText(100),
    tags: { type: 'array', maxLength: 20, each: { type: 'string', maxLength: 50 } }
  }
};

// POST /api/student/notes - Create student note
router.post('/notes', authenticateStudent, validate({ body: noteBody }), createStudentNote);

// PUT /api/student/notes/:noteId - Update student note
// All fields optional on update (clients may send partial payloads).
router.put('/notes/:noteId', authenticateStudent,
  validate(combine(intParams('noteId'), {
    body: {
      fields: {
        title: shortText(200),
        content: longText(20000),
        subject: shortText(100),
        tags: { type: 'array', maxLength: 20, each: { type: 'string', maxLength: 50 } }
      }
    }
  })),
  updateStudentNote);

// DELETE /api/student/notes/:noteId - Delete student note
router.delete('/notes/:noteId', authenticateStudent, validate(intParams('noteId')), deleteStudentNote);

// GET /api/student/books - Get AI books
router.get('/books', authenticateStudent, getStudentBooks);

// POST /api/student/books/:bookId/access - Access book
router.post('/books/:bookId/access', authenticateStudent, validate(intParams('bookId')), accessBook);

// GET /api/student/books/access-log - Get book access log
router.get('/books/access-log', authenticateStudent, getBookAccessLog);

// POST /api/student/books/:bookId/ai-query - AI interactive book assistant
router.post('/books/:bookId/ai-query', authenticateStudent,
  validate(combine(intParams('bookId'), {
    body: { fields: { query: requiredLongText(2000) } }
  })),
  aiQueryBook);

// ============================================================
// EXAM MANAGEMENT & SCHEDULE
// ============================================================

// GET /api/student/exams/schedule - Get student exam timetable & schedule
router.get('/exams/schedule', authenticateStudent, getStudentExamSchedule);

// GET /api/student/exams/results - Get student personal exam results
router.get('/exams/results', authenticateStudent, getStudentExamResults);

// GET /api/student/evaluations - List evaluation links assigned to the student
router.get('/evaluations', authenticateStudent, getStudentEvaluationLinks);

// GET /api/student/teachers - Teachers of the student's class (for evaluations)
router.get('/teachers', authenticateStudent, getStudentTeachers);

// GET /api/student/evaluation-forms - Active evaluation forms activated by department head
router.get('/evaluation-forms', authenticateStudent, getActiveEvaluationForms);

// POST /api/student/evaluation-forms/:formId/submit - Submit an activated evaluation form
router.post('/evaluation-forms/:formId/submit', authenticateStudent,
  validate(combine(intParams('formId'), {
    body: {
      fields: {
        teacher_id: { type: 'number', required: true, min: 1, label: 'Teacher' },
        scores: { type: 'object', required: false },
        comments: longText(2000)
      }
    }
  })),
  submitFormEvaluation);

const tokenParam = {
  params: { fields: { token: { type: 'string', required: true, minLength: 8, maxLength: 200, label: 'token' } } }
};

// GET /api/student/evaluation/:token - Get teacher evaluation form by one-time link
router.get('/evaluation/:token', validate(tokenParam), getTeacherEvaluationByToken);
router.post('/evaluation/:token', validate(combine(tokenParam, {
  body: {
    fields: {
      scores: { type: 'object', label: 'scores' },
      comments: longText(5000),
      additional_data: { type: 'object', label: 'additional data' }
    }
  }
})), submitTeacherEvaluation);

// ============================================================
// COMMUNICATION
// ============================================================
router.get('/contacts', authenticateStudent, getStudentContacts);
router.get('/messages', authenticateStudent, getStudentMessages);
router.post('/messages/upload-attachment', authenticateStudent, (req, res) => {
  const upload = req.upload;
  if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
  upload.single('attachment')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = `/uploads/messages/${req.file.filename}`;
    res.json({
      url: fileUrl,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype
    });
  });
});
router.post('/messages', authenticateStudent, validate({
  body: {
    fields: {
      receiver_id: { type: 'integer', required: true, min: 1, label: 'receiver' },
      content: longText(5000),
      attachment: shortText(500)
    }
  }
}), sendStudentMessage);
router.put('/messages/:messageId/read', authenticateStudent, validate(intParams('messageId')), markStudentMessageRead);

module.exports = router;
