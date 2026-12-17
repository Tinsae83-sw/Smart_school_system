const express = require('express');
const router = express.Router();
const departmentHeadController = require('../controllers/departmentHeadController');
const { authenticateDepartmentHead } = require('../middleware/authMiddleware');

router.use(authenticateDepartmentHead);

// ==================== DASHBOARD & OVERVIEW ====================

router.get('/dashboard', departmentHeadController.getDashboardMetrics);
router.get('/activity', departmentHeadController.getActivityFeed);

// ==================== TEACHER MANAGEMENT ====================

router.get('/teachers', departmentHeadController.getDepartmentTeachers);
router.post('/teachers/ta', departmentHeadController.addTeachingAssistant);
router.post('/teachers/assign', departmentHeadController.assignTeacherToCourse);
router.get('/teachers/:id/performance', departmentHeadController.getTeacherPerformance);

// ==================== LESSON PLAN MANAGEMENT ====================

router.get('/lesson-plans', departmentHeadController.getLessonPlans);
router.put('/lesson-plans/:id', departmentHeadController.reviewLessonPlan);

// ==================== GRADE APPROVAL MANAGEMENT ====================

router.get('/grade-approvals', departmentHeadController.getGradeApprovalSubmissions);
router.get('/grade-approvals/:id/roster', departmentHeadController.getGradeApprovalRoster);
router.put('/grade-approvals/:id/review', departmentHeadController.reviewGradeApprovalSubmission);

// ==================== ACADEMIC MONITORING ====================

router.get('/academics/grades', departmentHeadController.getDepartmentGrades);
router.get('/academics/grade-distribution', departmentHeadController.getGradeDistribution);
router.get('/academics/subject-performance', departmentHeadController.getSubjectPerformance);
router.get('/academics/attendance-trends', departmentHeadController.getAttendanceTrends);

// ==================== RESOURCE MANAGEMENT ====================

router.get('/resources', departmentHeadController.getResources);
router.post('/resources', (req, res, next) => {
  const upload = req.upload;
  if (!upload) return res.status(500).json({ error: 'Upload middleware not configured' });
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed' });
    }
    next();
  });
}, departmentHeadController.addResource);
router.delete('/resources/:id', departmentHeadController.deleteResource);
router.post('/resources/allocate', departmentHeadController.allocateResource);
router.post('/resources/request', departmentHeadController.requestResource);

// ==================== SUBJECT MANAGEMENT ====================

router.get('/subjects', departmentHeadController.getSubjectsByGrade);

// ==================== EXAM MANAGEMENT ====================

router.get('/exams', departmentHeadController.getExams);
router.post('/exams', departmentHeadController.createExam);
router.put('/exams/:id/approve', departmentHeadController.approveExam);
router.post('/exams/:id/invigilators', departmentHeadController.assignInvigilator);
router.get('/exams/:id/results', departmentHeadController.getExamResults);
router.delete('/exams/:id', departmentHeadController.deleteExam);
router.put('/exams/:id', departmentHeadController.updateExam);

// ==================== PEER EVALUATION ====================

router.get('/evaluations/forms', departmentHeadController.getEvaluationForms);
router.post('/evaluations/forms', departmentHeadController.createEvaluationForm);
router.delete('/evaluations/forms/:id', departmentHeadController.deleteEvaluationForm);
router.get('/evaluations', departmentHeadController.getPeerEvaluations);
router.get('/evaluations/direct', departmentHeadController.getDepartmentHeadEvaluations);
router.post('/evaluations/submit', departmentHeadController.submitEvaluationForm);
router.post('/evaluations/direct-submit', departmentHeadController.submitDirectEvaluation);
router.post('/evaluations/send-to-student', departmentHeadController.sendEvaluationToStudent);

// ==================== COMMUNICATION ====================

router.get('/meetings', departmentHeadController.getMeetings);
router.post('/meetings', departmentHeadController.createMeeting);
router.get('/announcements', departmentHeadController.getAnnouncements);
router.post('/announcements', departmentHeadController.sendAnnouncement);

// ==================== STUDENT SUPPORT ====================

router.get('/students', departmentHeadController.getStudentsByClass);
router.get('/students/at-risk', departmentHeadController.getAtRiskStudents);
router.post('/interventions', departmentHeadController.createIntervention);
router.get('/interventions', departmentHeadController.getInterventions);

// ==================== REPORTS ====================

router.get('/reports', departmentHeadController.getReportsOverview);
router.get('/reports/generate', departmentHeadController.generateDepartmentReport);

// ==================== SETTINGS ====================

router.get('/settings', departmentHeadController.getDepartmentSettings);
router.put('/settings', departmentHeadController.updateDepartmentSettings);

// ==================== CURRICULUM MANAGEMENT ====================

router.get('/curriculum', departmentHeadController.getCurriculumMaps);
router.post('/curriculum', departmentHeadController.createCurriculumMap);

// ==================== AUDIT LOG ====================

router.get('/audit-log', departmentHeadController.getAuditLog);

module.exports = router;
