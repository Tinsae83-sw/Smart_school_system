const express = require('express');
const router = express.Router();
const parentController = require('../controllers/parentController');
const authController = require('../controllers/authController');

const parentAuth = require('../middleware/parentAuth');
const {
  validate,
  combine,
  intParams,
  notificationIdOrAll,
  shortText,
  longText,
  requiredShortText,
  requiredLongText,
  timeSlot
} = require('../middleware/apiValidation');

router.use(parentAuth);
router.param('childId', parentAuth.requireApprovedChild);

// ---------- reusable param/body schemas ----------
const childId = intParams('childId');
const childSubject = intParams('childId', 'subjectId');
const childAssignment = intParams('childId', 'assignmentId');
const childPayment = intParams('childId', 'paymentId');
const childEvaluation = intParams('childId', 'evaluationId');

const RELATIONSHIP_VALUES = ['Father', 'Mother', 'Guardian'];
const GRIEVANCE_CATEGORIES = ['ACADEMIC', 'DISCIPLINARY', 'ADMINISTRATIVE', 'SAFETY']; // per Grievance.category schema comment
const GRIEVANCE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']; // per Grievance.priority schema comment
const PTSA_CATEGORIES = ['ACADEMIC', 'FACILITIES', 'STAFF', 'FINANCIAL', 'GENERAL']; // per PTSAFeedback.category schema comment
const monthYearQuery = {
  query: {
    fields: {
      month: { type: 'integer', min: 1, max: 12, label: 'month' },
      year: { type: 'integer', min: 1990, max: 2100, label: 'year' }
    }
  }
};

// Body shared by "message to staff" endpoints (subject + content + optional student link)
const staffMessageBody = {
  fields: {
    subject: requiredShortText(1, 200),
    content: requiredLongText(5000),
    student_id: { type: 'integer', min: 1, label: 'student' }
  }
};

// ============================================
// 1. DASHBOARD & OVERVIEW
// ============================================
router.get('/dashboard', parentController.getParentDashboard);
router.get('/children/:childId/dashboard', validate(childId), parentController.getChildDashboard);
router.get('/children/:childId/quick-stats', validate(childId), parentController.getQuickStats);
router.get('/children/:childId/activity-feed', validate(combine(childId, {
  query: { fields: { limit: { type: 'integer', min: 1, max: 100, label: 'limit' } } }
})), parentController.getActivityFeed);

// ============================================
// 2. VIEW CHILD'S ACADEMIC PERFORMANCE (READ-ONLY)
// ============================================
router.get('/children/:childId/grades', validate(childId), parentController.getCurrentGrades);
router.get('/children/:childId/grade-distribution', validate(childId), parentController.getGradeDistribution);
router.get('/children/:childId/subjects/:subjectId/performance', validate(childSubject), parentController.getSubjectPerformance);
router.get('/children/:childId/term-reports', validate(childId), parentController.getTermReports);
router.get('/children/:childId/grade-history', validate(childId), parentController.getGradeHistory);
router.get('/children/:childId/class-comparison', validate(childId), parentController.getClassComparison);
router.get('/children/:childId/subject-ranks', validate(childId), parentController.getSubjectRanks);
router.get('/children/:childId/progress-chart', validate(childId), parentController.getProgressChart);

// ============================================
// 3. VIEW CHILD'S ATTENDANCE (READ-ONLY)
// ============================================
router.get('/children/:childId/attendance', validate(childId), parentController.getDailyAttendance);
router.get('/children/:childId/attendance/summary', validate(childId), parentController.getAttendanceSummary);
router.get('/children/:childId/attendance/daily', validate(childId), parentController.getDailyAttendance);
// NOTE: /attendance/daily intentionally gets NO query validation — the
// controller compares page/limit to the strings '1'/'30' to pick a response
// shape, and schemaValidator coerces query values to numbers.
router.get('/children/:childId/attendance/monthly', validate(combine(childId, monthYearQuery)), parentController.getMonthlyAttendance);
router.get('/children/:childId/attendance/trends', validate(childId), parentController.getAttendanceTrends);
router.get('/children/:childId/attendance/absences', validate(childId), parentController.getAbsenceReasons);
router.get('/children/:childId/attendance/alerts', validate(childId), parentController.getAttendanceAlerts);
router.get('/children/:childId/attendance/export', validate(combine(childId, {
  query: { fields: { format: shortText(10), term: shortText(50) } }
})), parentController.exportAttendanceReport);

// ============================================
// 4. VIEW CHILD'S CONDUCT (READ-ONLY)
// ============================================
router.get('/children/:childId/conduct', validate(childId), parentController.getConductSummary);
router.get('/children/:childId/conduct/summary', validate(childId), parentController.getConductSummary);
router.get('/children/:childId/conduct/history', validate(childId), parentController.getConductHistory);
router.get('/children/:childId/conduct/comments', validate(childId), parentController.getConductComments);
router.get('/children/:childId/conduct/incidents', validate(childId), parentController.getConductIncidents);
router.get('/children/:childId/conduct/trends', validate(childId), parentController.getConductTrends);

// ============================================
// 5. VIEW CHILD'S TRANSCRIPT (READ-ONLY)
// ============================================
router.get('/children/:childId/transcript', validate(childId), parentController.getOfficialTranscript);
router.get('/children/:childId/transcript/cumulative', validate(childId), parentController.getCumulativeTranscript);
router.get('/children/:childId/transcript/download', validate(combine(childId, {
  query: { fields: { type: shortText(20) } }
})), parentController.downloadTranscript);
router.post('/children/:childId/transcript/print', validate(childId), parentController.printTranscript);
router.get('/children/:childId/transcript/verify', validate(childId), parentController.verifyTranscript);

// ============================================
// 6. VIEW CHILD'S ASSIGNMENTS & SUBMISSIONS (READ-ONLY)
// ============================================
router.get('/children/:childId/assignments', validate(childId), parentController.getCurrentAssignments);
router.get('/children/:childId/assignments/deadlines', validate(combine(childId, monthYearQuery)), parentController.getAssignmentDeadlines);
router.get('/children/:childId/assignments/submitted', validate(childId), parentController.getSubmittedAssignments);
router.get('/children/:childId/assignments/scores', validate(childId), parentController.getAssignmentScores);
router.get('/children/:childId/assignments/missing', validate(childId), parentController.getMissingAssignments);
router.get('/children/:childId/assignments/:assignmentId/files', validate(childAssignment), parentController.downloadAssignmentFiles);

// ============================================
// 7. VIEW CHILD'S EXAM RESULTS (READ-ONLY)
// ============================================
router.get('/children/:childId/exams/schedule', validate(childId), parentController.getExamSchedule);
router.get('/children/:childId/exams/results', validate(combine(childId, {
  query: { fields: { exam_type: shortText(50), term: shortText(50) } }
})), parentController.getExamResults);
router.get('/children/:childId/exams/national', validate(childId), parentController.getNationalExamResults);
router.get('/children/:childId/exams/analysis', validate(childId), parentController.getExamPerformanceAnalysis);
router.get('/children/:childId/exams/report/download', validate(combine(childId, {
  query: { fields: { term: shortText(50) } }
})), parentController.downloadExamReport);

// ============================================
// 8. COMMUNICATION WITH TEACHERS (WRITE)
// ============================================
router.post('/messages/send', validate({
  body: {
    fields: {
      receiver_id: { type: 'integer', required: true, min: 1, label: 'receiver' },
      student_id: { type: 'integer', required: true, min: 1, label: 'student' },
      subject: shortText(200),
      content: requiredLongText(5000),
      attachment_url: shortText(500)
    }
  }
}), parentController.sendMessageToTeacher);
router.post('/messages/send-vp-academic', validate({ body: staffMessageBody }), parentController.sendMessageToVPAcademic);
router.get('/messages/history', parentController.getMessageHistory);
router.get('/messages/:threadId', validate({
  params: { fields: { threadId: { type: 'string', required: true, pattern: /^\d+-\d+$/, maxLength: 40, label: 'thread id', message: 'thread id must look like "12-34"' } } }
}), parentController.getMessageThread);
router.post('/messages/:messageId/reply', validate(combine(intParams('messageId'), {
  body: {
    fields: {
      content: requiredLongText(5000),
      attachment_url: shortText(500)
    }
  }
})), parentController.replyToMessage);
router.put('/messages/:messageId/read', validate(intParams('messageId')), parentController.markMessageAsRead);
router.put('/messages/read-all', parentController.markAllMessagesAsRead);

// ============================================
// 9. COMMUNICATION WITH SCHOOL ADMINISTRATION (WRITE)
// ============================================
router.post('/messages/principal', validate({ body: staffMessageBody }), parentController.sendMessageToPrincipal);
router.post('/messages/vp-admin', validate({ body: staffMessageBody }), parentController.sendMessageToVPAdmin);
router.post('/grievances', validate({
  body: {
    fields: {
      category: { type: 'string', values: GRIEVANCE_CATEGORIES, label: 'category' },
      subject: requiredShortText(1, 200),
      description: requiredLongText(5000),
      student_id: { type: 'integer', min: 1, label: 'student' },
      priority: { type: 'string', values: GRIEVANCE_PRIORITIES, label: 'priority' }
    }
  }
}), parentController.submitGrievance);
router.post('/feedback', validate({
  body: {
    fields: {
      category: shortText(50),
      subject: requiredShortText(1, 200),
      description: requiredLongText(5000),
      student_id: { type: 'integer', min: 1, label: 'student' }
    }
  }
}), parentController.submitFeedback);
router.get('/grievances', parentController.trackGrievanceStatus);
router.get('/grievances/:grievanceId', validate(intParams('grievanceId')), parentController.getGrievanceDetails);

// ============================================
// 10. VIEW ANNOUNCEMENTS & NOTICES (READ-ONLY)
// ============================================
router.get('/announcements', validate({
  query: {
    fields: {
      target: shortText(50),
      limit: { type: 'integer', min: 1, max: 100, label: 'limit' }
    }
  }
}), parentController.getSchoolAnnouncements);
router.get('/announcements/parent-specific', parentController.getParentSpecificAnnouncements);
router.get('/announcements/ptsa', parentController.getPTSAAnnouncements);
router.get('/announcements/urgent', parentController.getUrgentNotices);
router.get('/events/calendar', validate(monthYearQuery), parentController.getEventCalendar);

// ============================================
// 11. CHILD'S PEER EVALUATION RESULTS (READ-ONLY)
// ============================================
router.get('/children/:childId/peer-evaluations', validate(childId), parentController.getPeerEvaluationSummary);
router.get('/children/:childId/peer-evaluations/:evaluationId/comments', validate(childEvaluation), parentController.getPeerEvaluationComments);
router.get('/children/:childId/peer-evaluations/:evaluationId/rating', validate(childEvaluation), parentController.getPeerRating);
router.get('/children/:childId/peer-evaluations/:evaluationId/comparison', validate(childEvaluation), parentController.getPeerComparison);

// ============================================
// 12. SCHOOL FEE & PAYMENT MANAGEMENT (MOCK / READ-ONLY)
// ============================================
router.get('/children/:childId/fees', validate(childId), parentController.getFeeStructure);
router.get('/children/:childId/payments', validate(childId), parentController.getPaymentHistory);
router.post('/children/:childId/payments', validate(combine(childId, {
  body: {
    fields: {
      amount: { type: 'number', required: true, min: 0.01, max: 100000000, label: 'amount' },
      payment_method: shortText(50)
    }
  }
})), parentController.processPayment);
router.get('/children/:childId/payments/balance', validate(childId), parentController.getOutstandingBalance);
router.get('/children/:childId/payments/:paymentId/receipt', validate(childPayment), parentController.generateFeeReceipt);
router.post('/messages/fee-inquiry', validate({ body: staffMessageBody }), parentController.requestFeeClarification);

// ============================================
// 13. PARENT PROFILE & SETTINGS
// ============================================
router.get('/profile', parentController.getParentProfile);
router.put('/profile', validate({
  body: {
    fields: {
      first_name: { type: 'string', maxLength: 50, label: 'First name' },
      middle_name: { type: 'string', maxLength: 50, label: 'Middle name' },
      last_name: { type: 'string', maxLength: 50, label: 'Last name' },
      phone_number: { type: 'phone', maxLength: 20, label: 'Phone number' },
      address: longText(1000),
      preferred_language: shortText(30),
      relationship: { type: 'string', values: RELATIONSHIP_VALUES, label: 'relationship' }
    }
  }
}), parentController.updateParentProfile);
router.get('/notifications/preferences', parentController.getNotificationPreferences);
router.put('/notifications/preferences', validate({
  body: {
    fields: {
      email: { type: 'object', label: 'email preferences' },
      sms: { type: 'object', label: 'sms preferences' },
      in_app: { type: 'object', label: 'in-app preferences' }
    }
  }
}), parentController.updateNotificationPreferences);
// Same handler as /api/auth/change-password: it applies the password policy and
// signs out the other sessions.
router.post('/change-password', validate({
  body: {
    fields: {
      currentPassword: requiredShortText(1, 128),
      newPassword: { type: 'string', required: true, minLength: 1, maxLength: 128, label: 'New password' }
    }
  }
}), authController.changePassword);
router.get('/children', parentController.getAssociatedChildren);
router.post('/children/request', validate({
  body: {
    fields: {
      student_number: { type: 'string', required: true, minLength: 3, maxLength: 20, pattern: /^STU-\d{4}-\d{4}$/, label: 'Student number', message: 'Student number must look like STU-2025-0001' },
      relationship: { type: 'string', values: RELATIONSHIP_VALUES, label: 'relationship' },
      reason: longText(1000)
    }
  }
}), parentController.requestChildAssociation);
router.get('/login-history', parentController.getLoginHistory);
router.post('/account/deactivate', validate({
  body: { fields: { reason: longText(1000) } }
}), parentController.requestAccountDeactivation);

// ============================================
// 14. PARENT-TEACHER CONFERENCE SCHEDULING
// ============================================
router.get('/conferences/schedule', parentController.getConferenceSchedule);
router.post('/conferences/book', validate({
  body: {
    fields: {
      conference_id: { type: 'integer', min: 1, label: 'conference' },
      time_slot: timeSlot(true),
      teacher_id: { type: 'integer', required: true, min: 1, label: 'teacher' },
      student_id: { type: 'integer', required: true, min: 1, label: 'student' }
    }
  }
}), parentController.bookConferenceSlot);
router.get('/conferences/history', parentController.getConferenceHistory);
router.delete('/conferences/:bookingId', validate(intParams('bookingId')), parentController.cancelConferenceBooking);
router.put('/conferences/:bookingId/reschedule', validate(combine(intParams('bookingId'), {
  body: {
    fields: {
      new_time_slot: timeSlot(false),
      new_date: { type: 'date', label: 'New date' }
    }
  }
})), parentController.rescheduleConferenceBooking);

// ============================================
// 15. PTSA ENGAGEMENT (ADVISORY/PARTICIPATORY)
// ============================================
router.get('/ptsa/dashboard', parentController.getPTSADashboard);
router.get('/ptsa/meetings/schedule', parentController.getPTSAMeetingSchedule);
router.get('/ptsa/meetings/:meetingId/minutes', validate(intParams('meetingId')), parentController.getPTSAMeetingMinutes);
router.post('/ptsa/feedback', validate({
  body: {
    fields: {
      subject: requiredShortText(1, 200),
      content: requiredLongText(5000),
      category: { type: 'string', values: PTSA_CATEGORIES, label: 'category' }
    }
  }
}), parentController.submitPTSAFeedback);
router.get('/ptsa/announcements', parentController.getPTSAAnnouncementsRoute);
router.get('/ptsa/elections', parentController.getPTSAElectionInformation);
router.post('/ptsa/elections/:electionId/vote', validate(combine(intParams('electionId'), {
  body: {
    fields: {
      candidate_id: { type: 'integer', required: true, min: 1, label: 'candidate' },
      position: shortText(50)
    }
  }
})), parentController.submitPTSAElectionVote);

// ============================================
// 16. MOBILE & ACCESSIBILITY
// ============================================
router.get('/mobile/settings', parentController.getMobileSettings);
router.put('/mobile/settings', validate({
  body: {
    fields: {
      push_notifications: { type: 'object', label: 'push notifications' },
      offline_mode: { type: 'object', label: 'offline mode' }
    }
  }
}), parentController.updateMobileSettings);
router.get('/accessibility/settings', parentController.getAccessibilitySettings);
router.put('/accessibility/settings', validate({
  body: {
    fields: {
      high_contrast: { type: 'boolean', label: 'high contrast' },
      screen_reader: { type: 'boolean', label: 'screen reader' },
      font_size: { type: 'string', maxLength: 20, label: 'font size' },
      language: shortText(10)
    }
  }
}), parentController.updateAccessibilitySettings);

// ============================================
// 17. REPORTS & EXPORT
// ============================================
const reportBody = {
  fields: {
    term: shortText(50),
    include_charts: { type: 'boolean' },
    include_comments: { type: 'boolean' },
    include_calendar: { type: 'boolean' }
  }
};
router.post('/children/:childId/reports/academic', validate(combine(childId, { body: reportBody })), parentController.generateAcademicReport);
router.post('/children/:childId/reports/attendance', validate(combine(childId, { body: reportBody })), parentController.generateAttendanceReport);
router.post('/children/:childId/reports/conduct', validate(combine(childId, { body: reportBody })), parentController.generateConductReport);
router.post('/children/:childId/reports/combined', validate(combine(childId, { body: reportBody })), parentController.generateCombinedReport);
router.get('/children/:childId/export/csv', validate(combine(childId, {
  query: { fields: { type: shortText(20), term: shortText(50) } }
})), parentController.exportDataToCSV);
router.get('/reports/:reportId/download', validate(intParams('reportId')), parentController.downloadGeneratedReport);

// ============================================
// 18. SUPPORT & HELP
// ============================================
router.get('/support/user-guide', parentController.getUserGuide);
router.post('/support/help-request', validate({
  body: {
    fields: {
      category: shortText(50),
      subject: requiredShortText(1, 200),
      description: requiredLongText(5000),
      priority: { type: 'string', values: GRIEVANCE_PRIORITIES, label: 'priority' }
    }
  }
}), parentController.submitHelpRequest);
router.get('/support/troubleshooting', parentController.getTroubleshootingTips);
router.get('/support/contact', parentController.getSupportContact);

// ============================================
// NOTIFICATIONS
// ============================================
router.get('/notifications', parentController.getNotifications);
// notificationId is a numeric id (union helper kept for parity with student route)
router.post('/notifications/read', notificationIdOrAll, parentController.markNotificationRead);

// ============================================
// COMMUNICATION
// ============================================
router.get('/contacts', parentController.getParentContacts);
router.get('/messages', parentController.getParentMessages);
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
router.post('/messages', validate({
  body: {
    fields: {
      receiver_id: { type: 'integer', required: true, min: 1, label: 'receiver' },
      content: longText(5000),
      attachment: shortText(500)
    }
  }
}), parentController.sendParentMessage);
router.put('/messages/:messageId/read', validate(intParams('messageId')), parentController.markParentMessageRead);

module.exports = router;
