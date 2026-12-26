const express = require('express');
const router = express.Router();
const {
  // Profile & Dashboard
  getTeacherProfile,
  updateTeacherProfile,
  uploadProfilePicture,
  getTeacherDashboard,
  
  // Classes & Students
  getTeacherClasses,
  getClassRoster,
  getStudentProfile,
  getClassTimetable,
  getTeacherTimetable,
  
  // Attendance
  getAttendance,
  saveAttendance,
  updateAttendance,
  getAttendanceSummary,
  getStudentAttendanceRates,
  toggleAttendanceSession,
  getAttendanceByDay,
  getRecordedAttendanceDates,
  
  // Assignments
  getAssignments,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  gradeSubmission,
  bulkGradeAssignments,
  
  // Grades
  getClassGrades,
  enterExamGrades,
  bulkEnterGrades,
  submitSubjectFinalGrades,
  
  // Conduct
  getClassConduct,
  gradeConduct,
  addConductComment,
  bulkGradeConduct,
  
  // Lesson Plans
  getLessonPlans,
  createLessonPlan,
  updateLessonPlan,
  submitLessonPlan,
  
  // Course Materials
  getMaterials,
  createMaterial,
  deleteMaterial,
  
  // Online Classes
  getOnlineClasses,
  createOnlineClass,
  startOnlineClass,
  endOnlineClass,
  
  // Exams
  getExams,
  createExam,
  submitExam,
  getExamResults,
  
  // Peer Evaluation
  getPeerEvaluationForms,
  createPeerEvaluationForm,
  assignPeerEvaluation,
  getPeerEvaluationResults,
  
  // Communication
  getMessages,
  sendMessage,
  markMessageRead,
  getRelatedContacts,
  
  // Notifications
  getNotifications,
  markNotificationRead,
  getAnnouncements,
  
  // Reports
  generateClassReport,
  generateStudentReport,
  
  // Settings
  getTeacherSettings,
  updateTeacherSettings,
  changePassword,
  
  // Activity Log
  getActivityLog
} = require('../controllers/teacherController');

const {
  validateAssignmentCreation,
  validateAssignmentUpdate,
  validateGradeSubmission,
  validateBulkGrade,
  validateAttendance,
  validateConduct,
  validateLessonPlan,
  validateCourseMaterial,
  validateOnlineClass
} = require('../middleware/teacherValidators');
const { teacher: teacherV } = require('../middleware/requestSchemas');
const { validate, intParams } = require('../middleware/apiValidation');
const { rejectIdentityFieldChanges } = require('../middleware/authMiddleware');

// ============================================================
// PROFILE & DASHBOARD
// ============================================================

// GET /api/teacher/profile - Get teacher profile
router.get('/profile', getTeacherProfile);

// PUT /api/teacher/profile - Update teacher profile
router.put('/profile', rejectIdentityFieldChanges, teacherV.updateProfile, updateTeacherProfile);

// POST /api/teacher/upload-profile-picture - Upload profile picture
router.post('/upload-profile-picture', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, uploadProfilePicture);

// GET /api/teacher/dashboard - Get teacher dashboard
router.get('/dashboard', getTeacherDashboard);

// ============================================================
// CLASSES & STUDENTS
// ============================================================

// GET /api/teacher/classes - Get teacher's classes
router.get('/classes', getTeacherClasses);

// GET /api/teacher/classes/:classId/roster - Get class roster
router.get('/classes/:classId/roster', getClassRoster);

// GET /api/teacher/students/:studentId - Get student profile
router.get('/students/:studentId', getStudentProfile);

// GET /api/teacher/classes/:classId/timetable - Get class timetable
router.get('/classes/:classId/timetable', getClassTimetable);

// GET /api/teacher/timetable - Get teacher's personal timetable
router.get('/timetable', getTeacherTimetable);

// ============================================================
// ATTENDANCE MANAGEMENT
// ============================================================

// GET /api/teacher/attendance - Get attendance for a class on a date
router.get('/attendance', getAttendance);

// POST /api/teacher/attendance - Save attendance
router.post('/attendance', validateAttendance, teacherV.saveAttendanceExtra, saveAttendance);

// PUT /api/teacher/attendance/:attendanceId - Update attendance
router.put('/attendance/:attendanceId', validate(intParams('attendanceId')), updateAttendance);

// GET /api/teacher/attendance/summary/:classId - Get attendance summary
router.get('/attendance/summary/:classId', getAttendanceSummary);
router.get('/attendance/student-rates/:classId', getStudentAttendanceRates);

// POST /api/teacher/attendance/session/toggle - Toggle student self-marking
router.post('/attendance/session/toggle', teacherV.toggleAttendanceSession, toggleAttendanceSession);

// GET /api/teacher/attendance/history-day - Search attendance of a specific day
router.get('/attendance/history-day', getAttendanceByDay);

// GET /api/teacher/attendance/recorded-dates/:classId - Get dates with attendance logged
router.get('/attendance/recorded-dates/:classId', getRecordedAttendanceDates);

// ============================================================
// ASSIGNMENT MANAGEMENT
// ============================================================

// GET /api/teacher/assignments - Get all assignments
router.get('/assignments', getAssignments);

// POST /api/teacher/assignments - Create assignment (single class, many classes, or individual student assignments)
router.post('/assignments', validateAssignmentCreation, createAssignment);

// POST /api/teacher/assignments/upload-attachment - Upload an assignment attachment file
router.post('/assignments/upload-attachment', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({
    url: `/uploads/assignments/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
    mimeType: req.file.mimetype
  });
});

// PUT /api/teacher/assignments/:assignmentId - Update assignment
router.put('/assignments/:assignmentId', validateAssignmentUpdate, updateAssignment);

// DELETE /api/teacher/assignments/:assignmentId - Delete assignment
router.delete('/assignments/:assignmentId', validate(intParams('assignmentId')), deleteAssignment);

// POST /api/teacher/assignments/:assignmentId/grade - Grade submission
router.post('/assignments/:assignmentId/grade', validateGradeSubmission, gradeSubmission);

// POST /api/teacher/assignments/:assignmentId/bulk-grade - Bulk grade assignments
router.post('/assignments/:assignmentId/bulk-grade', validateBulkGrade, bulkGradeAssignments);

// ============================================================
// GRADE MANAGEMENT
// ============================================================

// GET /api/teacher/grades/:classId - Get grades for a class
router.get('/grades/:classId', getClassGrades);

// POST /api/teacher/grades/final - Submit immutable semester final-grade snapshots
router.post('/grades/final', teacherV.submitFinalGrades, submitSubjectFinalGrades);

// POST /api/teacher/grades/bulk - Bulk enter student marks (test/mid/final/other)
router.post('/grades/bulk', teacherV.bulkMarks, bulkEnterGrades);

// POST /api/teacher/exam-grades - Enter exam grades
router.post('/exam-grades', teacherV.examGrades, enterExamGrades);

// ============================================================
// CONDUCT MANAGEMENT
// ============================================================

// GET /api/teacher/conduct/:classId - Get conduct grades for class
router.get('/conduct/:classId', getClassConduct);

// POST /api/teacher/conduct - Grade student conduct
router.post('/conduct', validateConduct, gradeConduct);

// POST /api/teacher/conduct/bulk - Bulk grade student conduct
router.post('/conduct/bulk', teacherV.bulkConduct, bulkGradeConduct);

// POST /api/teacher/conduct/:conductId/comment - Add conduct comment
router.post('/conduct/:conductId/comment', teacherV.conductComment, addConductComment);

// ============================================================
// LESSON PLANS
// ============================================================

// GET /api/teacher/lesson-plans - Get teacher's lesson plans
router.get('/lesson-plans', getLessonPlans);

// POST /api/teacher/lesson-plans - Create lesson plan
router.post('/lesson-plans', validateLessonPlan, createLessonPlan);

// PUT /api/teacher/lesson-plans/:lessonPlanId - Update lesson plan
router.put('/lesson-plans/:lessonPlanId', teacherV.updateLessonPlan, updateLessonPlan);

// POST /api/teacher/lesson-plans/:lessonPlanId/submit - Submit lesson plan for approval
router.post('/lesson-plans/:lessonPlanId/submit', validate(intParams('lessonPlanId')), submitLessonPlan);

// ============================================================
// COURSE MATERIALS
// ============================================================

// GET /api/teacher/materials - Get teacher's course materials
router.get('/materials', getMaterials);

// POST /api/teacher/materials - Create course material
router.post('/materials', (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, teacherV.createMaterial, createMaterial);

// DELETE /api/teacher/materials/:materialId - Delete course material
router.delete('/materials/:materialId', validate(intParams('materialId')), deleteMaterial);

// ============================================================
// ONLINE CLASSES
// ============================================================

// GET /api/teacher/online-classes - Get online classes
router.get('/online-classes', getOnlineClasses);

// POST /api/teacher/online-classes - Create online class
router.post('/online-classes', validateOnlineClass, createOnlineClass);

// POST /api/teacher/online-classes/:onlineClassId/start - Start online class
router.post('/online-classes/:onlineClassId/start', teacherV.startOnlineClass, startOnlineClass);

// POST /api/teacher/online-classes/:onlineClassId/end - End online class
router.post('/online-classes/:onlineClassId/end', teacherV.endOnlineClass, endOnlineClass);

// ============================================================
// EXAMINATION MANAGEMENT
// ============================================================

// GET /api/teacher/exams - Get exams
router.get('/exams', getExams);

// POST /api/teacher/exams - Create exam
router.post('/exams', teacherV.createExam, createExam);

// POST /api/teacher/exams/:examId/submit - Submit exam for approval
router.post('/exams/:examId/submit', validate(intParams('examId')), submitExam);

// GET /api/teacher/exams/:examId/results - Get exam results
router.get('/exams/:examId/results', getExamResults);

// ============================================================
// PEER EVALUATION
// ============================================================

// GET /api/teacher/peer-evaluation-forms - Get peer evaluation forms
router.get('/peer-evaluation-forms', getPeerEvaluationForms);

// POST /api/teacher/peer-evaluation-forms - Create peer evaluation form
router.post('/peer-evaluation-forms', teacherV.peerEvaluationForm, createPeerEvaluationForm);

// POST /api/teacher/peer-evaluation-forms/:formId/assign - Assign peer evaluation
router.post('/peer-evaluation-forms/:formId/assign', teacherV.assignPeerEvaluation, assignPeerEvaluation);

// GET /api/teacher/peer-evaluation-results/:classId - Get peer evaluation results
router.get('/peer-evaluation-results/:classId', getPeerEvaluationResults);

// ============================================================
// COMMUNICATION
// ============================================================

// GET /api/teacher/messages - Get messages
router.get('/messages', getMessages);

// POST /api/teacher/messages/upload-attachment - Upload message attachment
router.post('/messages/upload-attachment', (req, res) => {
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

// POST /api/teacher/messages - Send message
router.post('/messages', teacherV.sendMessage, sendMessage);

// PUT /api/teacher/messages/:messageId/read - Mark message as read
router.put('/messages/:messageId/read', validate(intParams('messageId')), markMessageRead);

// GET /api/teacher/contacts - Get related students and parents
router.get('/contacts', getRelatedContacts);

// ============================================================
// NOTIFICATIONS
// ============================================================

// GET /api/teacher/notifications - Get notifications
router.get('/notifications', getNotifications);

// GET /api/teacher/announcements - Get school announcements & urgent alerts
router.get('/announcements', getAnnouncements);

// PUT /api/teacher/notifications/:notificationId/read - Mark notification as read
router.put('/notifications/:notificationId/read', validate(intParams('notificationId')), markNotificationRead);

// ============================================================
// REPORTS
// ============================================================

// GET /api/teacher/reports/class/:classId - Generate class academic report
router.get('/reports/class/:classId', generateClassReport);

// GET /api/teacher/reports/student/:studentId - Generate student academic report
router.get('/reports/student/:studentId', generateStudentReport);

// ============================================================
// SETTINGS
// ============================================================

// GET /api/teacher/settings - Get teacher settings
router.get('/settings', getTeacherSettings);

// PUT /api/teacher/settings - Update teacher settings
router.put('/settings', teacherV.updateSettings, updateTeacherSettings);

// POST /api/teacher/change-password - Change password
router.post('/change-password', teacherV.changePassword, changePassword);

// ============================================================
// ACTIVITY LOG
// ============================================================

// GET /api/teacher/activity-log - Get teacher activity log
router.get('/activity-log', getActivityLog);

module.exports = router;
