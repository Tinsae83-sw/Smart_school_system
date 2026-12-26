const express = require('express');
const router = express.Router();
const departmentHeadController = require('../controllers/departmentHeadController');
const financeModule = require('../controllers/financeModule');
const { authenticateDepartmentHead } = require('../middleware/authMiddleware');
const { deptHead: V } = require('../middleware/requestSchemas');
const { validate, intParams } = require('../middleware/apiValidation');

router.use(authenticateDepartmentHead);

// ==================== DASHBOARD & OVERVIEW ====================

router.get('/dashboard', departmentHeadController.getDashboardMetrics);
router.get('/activity', departmentHeadController.getActivityFeed);

// ==================== TEACHER MANAGEMENT ====================

router.get('/teachers', departmentHeadController.getDepartmentTeachers);
router.post('/teachers/ta', V.addTA, departmentHeadController.addTeachingAssistant);
router.post('/teachers/assign', V.assignCourse, departmentHeadController.assignTeacherToCourse);
// UC-106: course assignment requests pending VP Academic approval
router.get('/course-assignments', departmentHeadController.getCourseAssignmentRequests);
router.get('/teachers/:id/performance', departmentHeadController.getTeacherPerformance);

// ==================== LESSON PLAN MANAGEMENT ====================

router.get('/lesson-plans', departmentHeadController.getLessonPlans);
router.put('/lesson-plans/:id', V.reviewLessonPlan, departmentHeadController.reviewLessonPlan);

// ==================== GRADE APPROVAL MANAGEMENT ====================

router.get('/grade-approvals', departmentHeadController.getGradeApprovalSubmissions);
router.get('/grade-approvals/:id/roster', departmentHeadController.getGradeApprovalRoster);
router.put('/grade-approvals/:id/review', V.reviewGradeApproval, departmentHeadController.reviewGradeApprovalSubmission);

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
}, V.addResource, departmentHeadController.addResource);
router.delete('/resources/:id', validate(intParams('id')), departmentHeadController.deleteResource);
router.post('/resources/allocate', V.allocateResource, departmentHeadController.allocateResource);
router.post('/resources/request', V.requestResource, departmentHeadController.requestResource);

// ==================== SUBJECT MANAGEMENT ====================

router.get('/subjects', departmentHeadController.getSubjectsByGrade);

// ==================== EXAM MANAGEMENT ====================

router.get('/exams', departmentHeadController.getExams);
router.post('/exams', V.createExam, departmentHeadController.createExam);
router.put('/exams/:id/approve', validate(intParams('id')), departmentHeadController.approveExam);
router.post('/exams/:id/invigilators', V.assignInvigilator, departmentHeadController.assignInvigilator);
router.get('/exams/:id/results', departmentHeadController.getExamResults);
router.delete('/exams/:id', validate(intParams('id')), departmentHeadController.deleteExam);
router.put('/exams/:id', V.updateExam, departmentHeadController.updateExam);

// ==================== PEER EVALUATION ====================

router.get('/evaluations/forms', departmentHeadController.getEvaluationForms);
router.post('/evaluations/forms', V.createEvaluationForm, departmentHeadController.createEvaluationForm);
router.delete('/evaluations/forms/:id', validate(intParams('id')), departmentHeadController.deleteEvaluationForm);
router.put('/evaluations/forms/:id/toggle', validate(intParams('id')), departmentHeadController.toggleEvaluationForm);
router.get('/evaluations', departmentHeadController.getPeerEvaluations);
router.get('/evaluations/direct', departmentHeadController.getDepartmentHeadEvaluations);
router.post('/evaluations/submit', V.submitEvaluationForm, departmentHeadController.submitEvaluationForm);
router.post('/evaluations/direct-submit', V.directEvaluation, departmentHeadController.submitDirectEvaluation);
router.post('/evaluations/send-to-student', V.sendEvaluationToStudent, departmentHeadController.sendEvaluationToStudent);

// ==================== COMMUNICATION ====================

router.get('/meetings', departmentHeadController.getMeetings);
router.post('/meetings', V.createMeeting, departmentHeadController.createMeeting);
router.get('/announcements', departmentHeadController.getAnnouncements);
router.post('/announcements', V.sendAnnouncement, departmentHeadController.sendAnnouncement);

// ==================== STUDENT SUPPORT ====================

router.get('/students', departmentHeadController.getStudentsByClass);
router.get('/students/at-risk', departmentHeadController.getAtRiskStudents);
router.post('/interventions', V.createIntervention, departmentHeadController.createIntervention);
router.get('/interventions', departmentHeadController.getInterventions);

// ==================== REPORTS ====================

router.get('/reports', departmentHeadController.getReportsOverview);
router.get('/reports/generate', departmentHeadController.generateDepartmentReport);

// ==================== SETTINGS ====================

router.get('/settings', departmentHeadController.getDepartmentSettings);
router.put('/settings', V.updateSettings, departmentHeadController.updateDepartmentSettings);

// ==================== CURRICULUM MANAGEMENT ====================

router.get('/curriculum', departmentHeadController.getCurriculumMaps);
router.post('/curriculum', V.createCurriculumMap, departmentHeadController.createCurriculumMap);

// ==================== AUDIT LOG ====================

router.get('/audit-log', departmentHeadController.getAuditLog);

// ==================== MODULE J: FINANCE, BUDGET & PROCUREMENT ====================

// UC-70: Annual budget proposals
// GET /api/department-head/finance/budget-proposals
router.get('/finance/budget-proposals', financeModule.listBudgetProposals);
// POST /api/department-head/finance/budget-proposals
router.post('/finance/budget-proposals', financeModule.createBudgetProposal);
// PUT /api/department-head/finance/budget-proposals/:id
router.put('/finance/budget-proposals/:id', validate(intParams('id')), financeModule.updateBudgetProposal);
// POST /api/department-head/finance/budget-proposals/:id/submit
router.post('/finance/budget-proposals/:id/submit', validate(intParams('id')), financeModule.submitBudgetProposal);

// UC-85/112: Department budget & availability
// GET /api/department-head/finance/my-budget?academic_year=
router.get('/finance/my-budget', financeModule.getMyDepartmentBudget);
// GET /api/department-head/finance/budget-availability?amount=
router.get('/finance/budget-availability', financeModule.checkBudgetAvailability);

// UC-111: Purchase requests
// GET /api/department-head/finance/purchase-requests?status=
router.get('/finance/purchase-requests', financeModule.listPurchaseRequests);
// POST /api/department-head/finance/purchase-requests
router.post('/finance/purchase-requests', financeModule.createPurchaseRequest);

module.exports = router;
