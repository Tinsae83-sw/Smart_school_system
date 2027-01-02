const ROLE_BASE_PATHS = Object.freeze({
  ADMIN: '/admin',
  PRINCIPAL: '/principal',
  VP_ACADEMIC: '/vp-academic',
  VP_ADMINISTRATION: '/vp-administration',
  DEPARTMENT_HEAD: '/department-head',
  TEACHER: '/teacher',
  STUDENT: '/student',
  PARENT: '/parent',
  FINANCIAL_OFFICER: '/finance',
  REGISTRAR: '/registeral',
  PTSA_REPRESENTATIVE: '/ptsa-representative',
  SIC_MEMBER: '/sic-member',
});

function isSafeRelativeLink(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//') && !/^\/\\/.test(trimmed);
}

function getId(meta, ...keys) {
  if (!meta || typeof meta !== 'object') return null;
  for (const key of keys) {
    const val = meta[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return encodeURIComponent(String(val).trim());
    }
  }
  return null;
}

function withQuery(path, params = {}) {
  const qs = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && String(value) !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return qs ? `${path}?${qs}` : path;
}

/**
 * Resolves the exact in-app destination URL for a notification based on
 * event type, metadata record IDs, and the recipient's role.
 * Never returns external URLs or another role's path.
 */
function resolveNotificationLink({ type, metadata, role, existingLinkUrl } = {}) {
  if (isSafeRelativeLink(existingLinkUrl)) {
    return existingLinkUrl.trim();
  }

  const normalizedRole = String(role || '').toUpperCase();
  const base = ROLE_BASE_PATHS[normalizedRole];
  const meta = metadata && typeof metadata === 'object' ? metadata : {};
  const kind = String(meta.kind || meta.event || meta.entity_type || meta.type || '').toUpperCase();
  const upperType = String(type || '').toUpperCase();

  // Direct metadata URL hint (only if safe relative path)
  if (isSafeRelativeLink(meta.link_url)) return meta.link_url.trim();
  if (isSafeRelativeLink(meta.evaluation_url)) return meta.evaluation_url.trim();

  // Leave requests
  if (kind.includes('LEAVE') || upperType.includes('LEAVE')) {
    const leaveId = getId(meta, 'leave_id', 'leaveId', 'request_id', 'id');
    if (normalizedRole === 'PRINCIPAL' || normalizedRole === 'VP_ADMINISTRATION') {
      return withQuery(`${base}/staff`, { tab: 'leave', highlight: leaveId });
    }
    return withQuery('/leave', { highlight: leaveId });
  }

  // Purchase requests & budgets
  if (kind.includes('PURCHASE') || upperType.includes('PURCHASE')) {
    const requestId = getId(meta, 'request_id', 'purchase_request_id', 'id');
    if (normalizedRole === 'FINANCIAL_OFFICER') return withQuery('/finance/requests', { highlight: requestId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal/finance', { tab: 'requests', highlight: requestId });
    if (normalizedRole === 'VP_ADMINISTRATION') return withQuery('/vp-administration/finance', { tab: 'requests', highlight: requestId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/finance', { tab: 'requests', highlight: requestId });
  }
  if (kind.includes('BUDGET') || upperType.includes('BUDGET')) {
    const budgetId = getId(meta, 'budget_id', 'id');
    if (normalizedRole === 'FINANCIAL_OFFICER') return withQuery('/finance/budget', { highlight: budgetId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal/finance', { tab: 'budget', highlight: budgetId });
    if (normalizedRole === 'VP_ADMINISTRATION') return withQuery('/vp-administration/finance', { tab: 'budget', highlight: budgetId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/finance', { tab: 'budget', highlight: budgetId });
  }

  // Fees / Payments
  if (kind.includes('FEE') || kind.includes('PAYMENT') || upperType.includes('FEE') || upperType.includes('PAYMENT')) {
    const feeId = getId(meta, 'fee_id', 'payment_id', 'invoice_id', 'id');
    if (normalizedRole === 'FINANCIAL_OFFICER') return withQuery('/finance/fees', { highlight: feeId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/payments', { highlight: feeId });
    if (normalizedRole === 'STUDENT') return withQuery('/student/notifications', { highlight: feeId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal/finance', { tab: 'fees', highlight: feeId });
  }

  // Chat / Messages
  if (upperType === 'MESSAGE' || kind.includes('MESSAGE') || kind.includes('CHAT')) {
    const messageId = getId(meta, 'message_id', 'conversation_id', 'thread_id', 'id');
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/messages', { messageId });
    if (normalizedRole === 'STUDENT') return withQuery('/student/messages', { messageId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/messages', { messageId });
    if (normalizedRole === 'ADMIN') return withQuery('/admin/communications', { highlight: messageId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal/communication', { highlight: messageId });
    if (normalizedRole === 'VP_ADMINISTRATION') return withQuery('/vp-administration/communications', { highlight: messageId });
  }

  // Assignments
  if (upperType === 'ASSIGNMENT' || kind.includes('ASSIGNMENT')) {
    const assignmentId = getId(meta, 'assignment_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/assignments', { highlight: assignmentId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/assignments', { highlight: assignmentId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/assignments', { highlight: assignmentId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/assignments', { highlight: assignmentId });
  }

  // Exams
  if (upperType === 'EXAM' || kind.includes('EXAM')) {
    const examId = getId(meta, 'exam_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/exams', { highlight: examId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/exams', { highlight: examId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/exams', { highlight: examId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/exams', { highlight: examId });
  }

  // Grades & Grade Approvals
  if (upperType === 'GRADE' || kind.includes('GRADE')) {
    const gradeId = getId(meta, 'grade_id', 'submission_id', 'approval_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/grades', { highlight: gradeId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/grades', { highlight: gradeId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/grades', { highlight: gradeId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/grade-approvals', { highlight: gradeId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/reports', { tab: 'grades', highlight: gradeId });
  }

  // Attendance
  if (upperType === 'ATTENDANCE' || kind.includes('ATTENDANCE')) {
    const attendanceId = getId(meta, 'attendance_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/attendance', { highlight: attendanceId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/attendance', { highlight: attendanceId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/attendance', { highlight: attendanceId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/attendance', { highlight: attendanceId });
  }

  // Evaluations
  if (upperType === 'EVALUATION' || kind.includes('EVALUATION')) {
    const evalId = getId(meta, 'evaluation_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/evaluations', { highlight: evalId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/evaluations', { highlight: evalId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/performance', { highlight: evalId });
  }

  // Admissions & Registration
  if (kind.includes('ADMISSION') || kind.includes('APPLICATION') || upperType.includes('ADMISSION')) {
    const appId = getId(meta, 'application_id', 'student_id', 'id');
    if (normalizedRole === 'REGISTRAR') return withQuery('/registeral', { tab: 'admissions', highlight: appId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal', { tab: 'admissions', highlight: appId });
  }

  // Guardianship / Child association
  if (kind.includes('GUARDIANSHIP') || kind.includes('CHILD_ASSOCIATION') || upperType.includes('GUARDIANSHIP')) {
    const reqId = getId(meta, 'request_id', 'guardianship_id', 'id');
    if (normalizedRole === 'ADMIN') return withQuery('/admin/guardianship', { highlight: reqId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/parent-student-relationships', { highlight: reqId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/child-association', { highlight: reqId });
    if (normalizedRole === 'REGISTRAR') return withQuery('/registeral', { tab: 'guardianship', highlight: reqId });
  }

  // Student transfer / unenrollment
  if (kind.includes('STUDENT_TRANSFER') || kind.includes('STUDENT_UNENROLLMENT')) {
    const itemId = getId(meta, 'transfer_id', 'student_id', 'id');
    if (normalizedRole === 'STUDENT') return withQuery('/student/profile', { highlight: itemId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/notifications', { highlight: itemId });
    if (normalizedRole === 'REGISTRAR') return withQuery('/registeral', { tab: 'students', highlight: itemId });
  }

  // PTSA meetings / surveys / feedback
  if (kind.includes('MEETING') || kind.includes('SURVEY') || kind.includes('FEEDBACK') || meta.meeting_id) {
    const itemId = getId(meta, 'meeting_id', 'survey_id', 'feedback_id', 'id');
    if (normalizedRole === 'PTSA_REPRESENTATIVE') return withQuery('/ptsa-representative', { highlight: itemId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/conferences', { highlight: itemId });
    if (normalizedRole === 'PRINCIPAL') return withQuery('/principal/governance', { highlight: itemId });
  }

  // Department head / subject assignment
  if (kind.includes('DEPARTMENT_HEAD') || kind.includes('SUBJECT_ASSIGNMENT')) {
    const itemId = getId(meta, 'class_subject_id', 'department_id', 'id');
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/classes', { highlight: itemId });
    if (normalizedRole === 'DEPARTMENT_HEAD') return withQuery('/department-head/courses', { highlight: itemId });
    if (normalizedRole === 'VP_ACADEMIC') return withQuery('/vp-academic/assignments', { highlight: itemId });
  }

  // Announcements
  if (upperType === 'ANNOUNCEMENT' || kind.includes('ANNOUNCEMENT')) {
    const annId = getId(meta, 'announcement_id', 'id');
    if (normalizedRole === 'ADMIN') return withQuery('/admin/notifications', { highlight: annId });
    if (normalizedRole === 'PARENT') return withQuery('/parent/notifications', { highlight: annId });
    if (normalizedRole === 'STUDENT') return withQuery('/student/notifications', { highlight: annId });
    if (normalizedRole === 'TEACHER') return withQuery('/teacher/notifications', { highlight: annId });
  }

  return null;
}

module.exports = {
  ROLE_BASE_PATHS,
  isSafeRelativeLink,
  resolveNotificationLink,
};
