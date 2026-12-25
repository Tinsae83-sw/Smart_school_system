const express = require('express');
const router = express.Router();
const vpAcademicController = require('../controllers/vpAcademicController');
const timetableGeneratorController = require('../controllers/timetableGeneratorController');
const { authenticateVPAcademic } = require('../middleware/vpAcademicAuth');
const { vpAcademic: V } = require('../middleware/requestSchemas');
const { validate, intParams } = require('../middleware/apiValidation');

/**
 * VP ACADEMIC ROUTES
 * All routes are prefixed with /api/vp-academic
 */
router.use(authenticateVPAcademic);

// ==================== DASHBOARD & OVERVIEW ====================

// Get Analytics Overview
// GET /api/vp-academic/analytics
router.get('/analytics', vpAcademicController.getAnalyticsOverview);

// Get Academic Dashboard
// GET /api/vp-academic/dashboard
router.get('/dashboard', vpAcademicController.getAcademicDashboard);

// Get Quick Stats Cards
// GET /api/vp-academic/quick-stats
router.get('/quick-stats', vpAcademicController.getQuickStats);

// Get Academic Calendar
// GET /api/vp-academic/academic-calendar
router.get('/academic-calendar', vpAcademicController.getAcademicCalendar);

// Get Recent Academic Activity
// GET /api/vp-academic/recent-activity
router.get('/recent-activity', vpAcademicController.getRecentActivity);

// Get VP Academic Notifications
// GET /api/vp-academic/notifications
router.get('/notifications', vpAcademicController.getNotifications);

// ==================== CURRICULUM MANAGEMENT ====================

// Get National Curriculum
// GET /api/vp-academic/curriculum
router.get('/curriculum', vpAcademicController.getCurriculum);

// Create/Update Subject Offering
// POST /api/vp-academic/curriculum/subjects
router.post('/curriculum/subjects', V.manageSubjectOffering, vpAcademicController.manageSubjectOffering);

// Set Curriculum Objectives
// POST /api/vp-academic/curriculum/objectives
router.post('/curriculum/objectives', V.curriculumObjectives, vpAcademicController.setCurriculumObjectives);

// Map Subject to Department
// PUT /api/vp-academic/curriculum/map-department
router.put('/curriculum/map-department', V.mapSubjectToDepartment, vpAcademicController.mapSubjectToDepartment);

// View Curriculum Compliance
// GET /api/vp-academic/curriculum/compliance
router.get('/curriculum/compliance', vpAcademicController.getCurriculumCompliance);

// Export Curriculum Guide
// GET /api/vp-academic/curriculum/export
router.get('/curriculum/export', vpAcademicController.exportCurriculumGuide);

// ==================== TIMETABLE & SCHEDULING MANAGEMENT ====================

// Semester Events Management
// GET /api/vp-academic/semester-events
router.get('/semester-events', vpAcademicController.getSemesterEvents);

// Create Semester Event
// POST /api/vp-academic/semester-events
router.post('/semester-events', V.semesterEvent, vpAcademicController.createSemesterEvent);

// Delete Semester Event
// DELETE /api/vp-academic/semester-events/:id
router.delete('/semester-events/:id', validate(intParams('id')), vpAcademicController.deleteSemesterEvent);

// Automatic Timetable Generation
// POST /api/vp-academic/timetable/auto-generate
router.post('/timetable/auto-generate', timetableGeneratorController.generateTimetable);

// Create Master Timetable
// POST /api/vp-academic/timetable/master
router.post('/timetable/master', V.masterTimetable, vpAcademicController.createMasterTimetable);

// Assign Teachers to Classes
// PUT /api/vp-academic/timetable/assign-teacher
router.put('/timetable/assign-teacher', V.assignTeacherToClass, vpAcademicController.assignTeacherToClass);

// Manage Classrooms
// PUT /api/vp-academic/timetable/assign-classroom
router.put('/timetable/assign-classroom', V.assignClassroom, vpAcademicController.assignClassroom);

// View Timetable Conflicts
// GET /api/vp-academic/timetable/conflicts
router.get('/timetable/conflicts', vpAcademicController.getTimetableConflicts);

// Generate Individual Timetables
// GET /api/vp-academic/timetable/individual/:type/:id
router.get('/timetable/individual/:type/:id', vpAcademicController.getIndividualTimetable);

// Edit Timetable
// PUT /api/vp-academic/timetable/:id
router.put('/timetable/:id', V.editTimetable, vpAcademicController.editTimetable);

// View Substitute Teacher Assignments
// GET /api/vp-academic/timetable/substitutes
router.get('/timetable/substitutes', vpAcademicController.getSubstituteAssignments);

// Export Timetable
// GET /api/vp-academic/timetable/export
router.get('/timetable/export', vpAcademicController.exportTimetable);

// ==================== TEACHER MANAGEMENT ====================

// Register New Teacher
// POST /api/vp-academic/teachers/register
router.post('/teachers/register', V.registerTeacher, vpAcademicController.registerTeacher);

// Register Teaching Assistant
// POST /api/vp-academic/teachers/register-ta
router.post('/teachers/register-ta', V.registerTA, vpAcademicController.registerTeachingAssistant);

// View All Teachers
// GET /api/vp-academic/teachers
router.get('/teachers', vpAcademicController.getAllTeachers);

// Edit Teacher Details
// PUT /api/vp-academic/teachers/:id
router.put('/teachers/:id', V.editTeacher, vpAcademicController.editTeacher);

// Assign Teacher to Department
// PUT /api/vp-academic/teachers/:id/department
router.put('/teachers/:id/department', V.teacherDepartment, vpAcademicController.assignTeacherToDepartment);

// Assign Teacher to Classes (Homeroom)
// PUT /api/vp-academic/teachers/:id/homeroom
router.put('/teachers/:id/homeroom', V.teacherHomeroom, vpAcademicController.assignTeacherToHomeroom);

// Assign Teacher to Subjects
// PUT /api/vp-academic/teachers/:id/subjects
router.put('/teachers/:id/subjects', V.teacherSubjects, vpAcademicController.assignTeacherToSubjects);

// Remove/Transfer Teacher
// DELETE /api/vp-academic/teachers/:id
router.delete('/teachers/:id', V.removeTeacher, vpAcademicController.removeTeacher);

// View Teacher Workload
// GET /api/vp-academic/teachers/:id/workload
router.get('/teachers/:id/workload', vpAcademicController.getTeacherWorkload);

// View Teacher Performance
// GET /api/vp-academic/teachers/:id/performance
router.get('/teachers/:id/performance', vpAcademicController.getTeacherPerformance);

// Get All Teachers Performance
// GET /api/vp-academic/teachers/performance
router.get('/teachers/performance', vpAcademicController.getAllTeachersPerformance);

// ==================== STUDENT MANAGEMENT ====================

// Get Available Grade Levels and Sections
// GET /api/vp-academic/students/academic-options
router.get('/students/academic-options', vpAcademicController.getAcademicOptions);

// View All Students
// GET /api/vp-academic/students
router.get('/students', vpAcademicController.getAllStudents);

// Promote Students
// POST /api/vp-academic/students/promote
router.post('/students/promote', V.promoteStudents, vpAcademicController.promoteStudents);

// Get Parent-Student Relationships
// GET /api/vp-academic/parent-student-relationships
router.get('/parent-student-relationships', vpAcademicController.getParentStudentRelationships);

// View Student Academic History
// GET /api/vp-academic/students/:id/history
router.get('/students/:id/history', vpAcademicController.getStudentHistory);

// ==================== EXAMINATION & ASSESSMENT MANAGEMENT ====================

// Get All Exams
// GET /api/vp-academic/exams
router.get('/exams', vpAcademicController.getAllExams);

// Create Examination Schedule
// POST /api/vp-academic/exams
router.post('/exams', V.examSchedule, vpAcademicController.createExamSchedule);

// Auto-Schedule Exams (Conflict-Free)
// POST /api/vp-academic/exams/auto-schedule
router.post('/exams/auto-schedule', V.autoScheduleExams, vpAcademicController.autoScheduleExams);

// Update Examination Schedule
// PUT /api/vp-academic/exams/:id
router.put('/exams/:id', V.updateExamSchedule, vpAcademicController.updateExamSchedule);

// Delete Exam
// DELETE /api/vp-academic/exams/:exam_id
router.delete('/exams/:exam_id', validate(intParams('exam_id')), vpAcademicController.deleteExam);

// Assign Invigilators
// POST /api/vp-academic/exams/:exam_id/invigilators
router.post('/exams/:exam_id/invigilators', V.assignInvigilators, vpAcademicController.assignInvigilators);

// Approve Exam Papers
// PUT /api/vp-academic/exams/:id/approve
router.put('/exams/:id/approve', validate(intParams('id')), vpAcademicController.approveExamPaper);

// View Exam Results
// GET /api/vp-academic/exams/:id/results
router.get('/exams/:id/results', vpAcademicController.getExamResults);

// Analyze Exam Performance
// GET /api/vp-academic/exams/:id/analysis
router.get('/exams/:id/analysis', vpAcademicController.analyzeExamPerformance);

// Generate National Exam Results
// POST /api/vp-academic/exams/national-results
router.post('/exams/national-results', V.nationalExamResults, vpAcademicController.generateNationalExamResults);

// Compare Results to Previous Years
// GET /api/vp-academic/exams/comparison
router.get('/exams/comparison', vpAcademicController.compareExamResults);

// Export Exam Results
// GET /api/vp-academic/exams/export
router.get('/exams/export', vpAcademicController.exportExamResults);

// ==================== ACADEMIC MONITORING & REPORTING ====================

// Get Reports Overview
// GET /api/vp-academic/reports
router.get('/reports', vpAcademicController.getReportsOverview);

// View School-Wide Grades
// GET /api/vp-academic/academic/grades
router.get('/academic/grades', vpAcademicController.getSchoolWideGrades);

// View Student Grades List
// GET /api/vp-academic/academic/student-grades
router.get('/academic/student-grades', vpAcademicController.getSchoolWideStudentGrades);

// View Grade Distribution Charts
// GET /api/vp-academic/academic/grade-distribution
router.get('/academic/grade-distribution', vpAcademicController.getGradeDistribution);

// View Attendance Summary
// GET /api/vp-academic/academic/attendance
router.get('/academic/attendance', vpAcademicController.getAttendanceSummary);

// View Student Attendance & Grade Details
// GET /api/vp-academic/academic/attendance/students
router.get('/academic/attendance/students', vpAcademicController.getStudentAttendanceAndGrades);

// Identify At-Risk Students
// GET /api/vp-academic/academic/at-risk
router.get('/academic/at-risk', vpAcademicController.getAtRiskStudents);

// Generate Academic Report
// POST /api/vp-academic/academic/reports
router.post('/academic/reports', V.academicReport, vpAcademicController.generateAcademicReport);

// ==================== LESSON PLAN OVERSIGHT ====================

// View All Lesson Plans
// GET /api/vp-academic/lesson-plans
router.get('/lesson-plans', vpAcademicController.getAllLessonPlans);

// Review Pending Lesson Plans
// GET /api/vp-academic/lesson-plans/pending
router.get('/lesson-plans/pending', vpAcademicController.getPendingLessonPlans);

// Approve/Reject Lesson Plans
// PUT /api/vp-academic/lesson-plans/:id/review
router.put('/lesson-plans/:id/review', V.reviewLessonPlan, vpAcademicController.reviewLessonPlan);

// View Lesson Plan Statistics
// GET /api/vp-academic/lesson-plans/statistics
router.get('/lesson-plans/statistics', vpAcademicController.getLessonPlanStatistics);

// Export Lesson Plan Report
// GET /api/vp-academic/lesson-plans/export
router.get('/lesson-plans/export', vpAcademicController.exportLessonPlanReport);

// ==================== PARENT-TEACHER COMMUNICATION ====================

// View Parent Feedback
// GET /api/vp-academic/parent-feedback
router.get('/parent-feedback', vpAcademicController.getParentFeedback);

// Schedule Parent-Teacher Conferences
// POST /api/vp-academic/conferences
router.post('/conferences', V.scheduleConference, vpAcademicController.scheduleConference);

// Send Academic Alerts to Parents
// POST /api/vp-academic/parent-alerts
router.post('/parent-alerts', V.parentAlert, vpAcademicController.sendParentAlert);

// ==================== DEPARTMENT HEAD & TEACHER SUPERVISION ====================

// View All Department Heads
// GET /api/vp-academic/department-heads
router.get('/department-heads', vpAcademicController.getAllDepartmentHeads);

// Assign Department Heads
// POST /api/vp-academic/department-heads
router.post('/department-heads', V.assignDepartmentHead, vpAcademicController.assignDepartmentHead);

// View Department Performance
// GET /api/vp-academic/department-performance
router.get('/department-performance', vpAcademicController.getDepartmentPerformance);

// Conduct Teacher Evaluation
// POST /api/vp-academic/teacher-evaluations
router.post('/teacher-evaluations', V.teacherEvaluation, vpAcademicController.createTeacherEvaluation);

// ==================== COMMUNICATION & ANNOUNCEMENTS ====================

// Post Academic Announcements
// POST /api/vp-academic/announcements
router.post('/announcements', V.announcement, vpAcademicController.createAnnouncement);

// Get Academic Announcements
// GET /api/vp-academic/announcements
router.get('/announcements', vpAcademicController.getAnnouncements);

// ==================== SETTINGS & PREFERENCES ====================

// Manage Academic Calendar
// POST /api/vp-academic/settings/academic-calendar
router.post('/settings/academic-calendar', V.academicCalendar, vpAcademicController.manageAcademicCalendar);

// Manage Grading Rubrics
// POST /api/vp-academic/settings/grading-scale
router.post('/settings/grading-scale', V.gradingScale, vpAcademicController.manageGradingScale);

// Get Personal Profile
// GET /api/vp-academic/settings/profile
router.get('/settings/profile', vpAcademicController.getProfile);

// Update Personal Profile
// PUT /api/vp-academic/settings/profile
router.put('/settings/profile', V.updateProfile, vpAcademicController.updateProfile);

// ==================== COURSE ASSIGNMENT APPROVALS (UC-106) ====================

// List teacher-course assignment requests
// GET /api/vp-academic/course-assignments
router.get('/course-assignments', V.courseAssignmentQuery, vpAcademicController.listCourseAssignmentRequests);

// Approve a pending assignment
// POST /api/vp-academic/course-assignments/:id/approve
router.post('/course-assignments/:id/approve', validate(intParams('id')), vpAcademicController.approveCourseAssignment);

// Reject a pending assignment
// POST /api/vp-academic/course-assignments/:id/reject
router.post('/course-assignments/:id/reject', validate(intParams('id')), V.courseAssignmentReject, vpAcademicController.rejectCourseAssignment);

// ==================== ACADEMIC STRUCTURE: FACULTIES & DEPARTMENTS (UC-60) ====================

// Faculties
// GET /api/vp-academic/faculties
router.get('/faculties', vpAcademicController.getFaculties);
// POST /api/vp-academic/faculties
router.post('/faculties', V.facultyWrite, vpAcademicController.createFaculty);
// PUT /api/vp-academic/faculties/:id
router.put('/faculties/:id', validate(intParams('id')), V.facultyUpdate, vpAcademicController.updateFaculty);
// DELETE /api/vp-academic/faculties/:id
router.delete('/faculties/:id', validate(intParams('id')), vpAcademicController.deleteFaculty);

// Departments
// GET /api/vp-academic/departments
router.get('/departments', vpAcademicController.getDepartments);
// POST /api/vp-academic/departments
router.post('/departments', V.departmentWrite, vpAcademicController.createDepartment);
// PUT /api/vp-academic/departments/:id
router.put('/departments/:id', validate(intParams('id')), V.departmentUpdate, vpAcademicController.updateDepartment);
// DELETE /api/vp-academic/departments/:id
router.delete('/departments/:id', validate(intParams('id')), vpAcademicController.deleteDepartment);

// Department head assignment & history
// POST /api/vp-academic/departments/:id/head
router.post('/departments/:id/head', validate(intParams('id')), V.departmentHeadAssign, vpAcademicController.assignDepartmentHeadToDepartment);
// DELETE /api/vp-academic/departments/:id/head
router.delete('/departments/:id/head', validate(intParams('id')), vpAcademicController.removeDepartmentHead);
// GET /api/vp-academic/departments/:id/head-history
router.get('/departments/:id/head-history', validate(intParams('id')), vpAcademicController.getDepartmentHeadHistory);
// GET /api/vp-academic/departments/:id/personnel
router.get('/departments/:id/personnel', validate(intParams('id')), vpAcademicController.getDepartmentPersonnel);
// GET /api/vp-academic/department-head-candidates
router.get('/department-head-candidates', vpAcademicController.getDepartmentHeadCandidates);

// ==================== AUDIT LOG ====================

// View Academic Audit Log
// GET /api/vp-academic/audit-log
router.get('/audit-log', V.auditLogQuery, vpAcademicController.getAuditLog);

module.exports = router;
