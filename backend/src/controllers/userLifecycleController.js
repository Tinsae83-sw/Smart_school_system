const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { writeAuditLog } = require('../utils/auditLog');
const { generateTemporaryPassword, getTemporaryPasswordExpiry } = require('../utils/temporaryPassword');
const { validateSplitName, normalizeNamePart, buildFullName } = require('../middleware/validators');
const { isEmailConfigured } = require('../config/mailer');
const {
  sendAndRecordCredentials,
  encryptTemporaryPassword,
  decryptTemporaryPassword,
  isTemporaryPasswordExpired,
  getDeliverySummaryForUser,
  revealTemporaryPassword,
} = require('../services/credentialDeliveryService');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../utils/accountIdentity');
const { domainCanReceiveMail, DOMAIN_REJECT_MESSAGE } = require('../utils/emailDomainCheck');
const { assertActivePositionAvailable } = require('../services/staffIntegrity');
const { getSetting } = require('../utils/systemSettings');
const {
  evaluatePrincipalEligibility,
  generatePrincipalId,
  getTermWarningInfo,
  savePrincipalDocument,
  resolvePrincipalDocumentPath,
} = require('../services/principalEligibility');

const REGISTRABLE_ROLES = ['PRINCIPAL'];
const EMPLOYEE_ROLES = ['PRINCIPAL'];
const EMPLOYEE_PROFILE_DELEGATES = [
  'administrator', 'principal', 'vPAcademic', 'vPAdministration',
  'departmentHead', 'teacher', 'nonAcademicStaff', 'securityPersonnel',
];
const USER_HISTORY_RELATIONS = [
  'sent_messages', 'received_messages', 'notifications', 'audit_logs', 'reports',
  'reviewed_lesson_plans', 'resource_requests', 'reviewed_resource_requests',
  'created_exams', 'approved_exams', 'evaluation_forms', 'created_meetings',
  'meeting_attendances', 'created_minutes', 'intervention_plans', 'curriculum_maps',
  'ptsa_meetings_created', 'ptsa_meetings_approved', 'ptsa_meeting_attendances',
  'ptsa_feedback_submitted', 'ptsa_feedback_responded', 'budget_advisories_submitted',
  'budget_advisories_reviewed', 'sip_feedback_submitted', 'parent_surveys_created',
  'grievances_submitted', 'grievances_assigned', 'ptsa_fund_transactions_created',
  'ptsa_announcements_created', 'purchase_requests_requested',
];
const STUDENT_HISTORY_RELATIONS = [
  'attendance_records', 'individual_assignments', 'submissions', 'student_parents',
  'payments', 'performance_predictions', 'transcripts', 'exam_results',
  'intervention_plans', 'student_notes', 'book_progress', 'book_bookmarks',
  'book_highlights', 'book_annotations', 'quiz_attempts', 'login_history',
  'peer_evaluations_received', 'peer_evaluations_given', 'session_attendances',
  'material_progress', 'forum_posts', 'teacher_evaluations', 'evaluation_links',
  'student_marks', 'attendance_submissions', 'conduct_grades', 'student_documents',
  'academic_records',
];
const TEACHER_HISTORY_RELATIONS = [
  'homeroom_classes', 'class_subjects', 'class_schedules', 'attendance_records',
  'grades', 'lesson_plans', 'resource_allocations', 'exam_invigilations',
  'peer_evaluations_as_evaluator', 'peer_evaluations_as_evaluatee',
  'teacher_evaluations', 'department_head_evaluations', 'evaluation_links',
];

function httpError(status, message, field = null) {
  const error = new Error(message);
  error.status = status;
  if (field) error.field = field;
  return error;
}

function normalizeIdentifier(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function getAcademicYearString() {
  const now = new Date();
  const year = now.getFullYear();
  return now.getMonth() + 1 >= 8 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

function validateAccountInput(data) {
  const errors = [];
  if (!validateSplitName(data)) {
    errors.push('First, middle, and last names are required and must be valid.');
  }
  const email = normalizeEmail(data.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('A valid email is required.');
  if (data.phone_number && !normalizeEthiopianPhone(data.phone_number)) {
    errors.push('Phone must match +251[79]XXXXXXXX.');
  }
  for (const field of ['date_of_birth', 'hire_date', 'appointment_date', 'term_start', 'term_end', 'enrollment_date']) {
    if (data[field] && Number.isNaN(new Date(data[field]).getTime())) {
      errors.push(`${field.replaceAll('_', ' ')} must be a valid date.`);
    }
  }
  if (!REGISTRABLE_ROLES.includes(data.role)) errors.push('Invalid role.');
  if (data.role !== 'PRINCIPAL' && EMPLOYEE_ROLES.includes(data.role) && (!data.employee_id || data.employee_id.trim().length < 3)) {
    errors.push('Employee ID is required for this role.');
  }
  if (data.role === 'TEACHER') {
    if (!data.department || !data.department.trim()) errors.push('Department is required for teachers.');
    if (!['MALE', 'FEMALE', 'OTHER'].includes(String(data.gender || '').toUpperCase())) {
      errors.push('Gender must be MALE, FEMALE, or OTHER.');
    }
    if (!['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'].includes(String(data.degree_level || '').toUpperCase())) {
      errors.push('Degree level is required and must be valid.');
    }
    if (!Number.isInteger(Number(data.age)) || Number(data.age) < 18 || Number(data.age) > 80) {
      errors.push('Age must be a whole number between 18 and 80.');
    }
    if (!Number.isInteger(Number(data.experience_years)) || Number(data.experience_years) < 0 || Number(data.experience_years) > 50) {
      errors.push('Experience must be a whole number between 0 and 50.');
    }
    if (!data.hire_date || Number.isNaN(new Date(data.hire_date).getTime())) errors.push('Hire date must be valid.');
    if (!Array.isArray(data.grade_levels) || !data.grade_levels.length ||
        data.grade_levels.some((grade) => !Number.isInteger(Number(grade)) || Number(grade) < 1 || Number(grade) > 20)) {
      errors.push('At least one valid grade level is required.');
    }
  }
  if (data.role === 'STUDENT') {
    if (!/^STU-\d{4}-\d{4}$/.test(data.student_number || '')) errors.push('Student number must use STU-YYYY-XXXX format.');
    if (!data.enrollment_date || Number.isNaN(new Date(data.enrollment_date).getTime())) errors.push('Enrollment date is required and must be valid.');
    if (!data.current_class_name && !data.current_class_id) errors.push('Current class is required.');
  }
  if (data.role === 'PARENT' && !['Father', 'Mother', 'Guardian'].includes(data.relationship)) {
    errors.push('Relationship must be Father, Mother, or Guardian.');
  }
  if (data.role === 'NON_ACADEMIC_STAFF' && (!data.staff_role || !data.staff_role.trim())) {
    errors.push('Staff role is required for non-academic staff.');
  }
  return errors;
}

async function findIdentifierConflict(tx, data, excludeUserId) {
  const identityConflict = await findAccountIdentityConflict(tx, data, excludeUserId);
  if (identityConflict) return identityConflict.message;

  if (data.employee_id) {
    const employeeId = normalizeIdentifier(data.employee_id);
    for (const delegateName of EMPLOYEE_PROFILE_DELEGATES) {
      const profiles = await tx[delegateName].findMany({ select: { user_id: true, employee_id: true } });
      if (profiles.some((profile) =>
        profile.user_id !== excludeUserId && normalizeIdentifier(profile.employee_id) === employeeId
      )) return 'Employee ID already registered.';
    }
  }

  if (data.student_number) {
    const studentNumber = data.student_number.trim();
    const student = await tx.student.findFirst({
      where: {
        student_number: { equals: studentNumber, mode: 'insensitive' },
        ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}),
      },
      select: { user_id: true },
    });
    if (student) return 'Student number already registered.';
  }
  return null;
}

async function createRoleProfile(tx, userId, data) {
  const role = data.role;
  if (role === 'TEACHER') {
    return tx.teacher.create({
      data: {
        user_id: userId,
        employee_id: data.employee_id.trim(),
        department: data.department.trim(),
        hire_date: new Date(data.hire_date),
        degree_level: data.degree_level.toUpperCase(),
        gender: data.gender.toUpperCase(),
        age: Number(data.age),
        experience_years: Number(data.experience_years),
        grade_levels: data.grade_levels.map(Number),
        subjects: [],
      },
    });
  }
  if (role === 'STUDENT') {
    let schoolClass = data.current_class_id
      ? await tx.schoolClass.findUnique({ where: { class_id: Number(data.current_class_id) } })
      : await tx.schoolClass.findFirst({ where: { class_name: data.current_class_name.trim() } });
    if (!schoolClass && data.current_class_id) throw httpError(400, 'Selected class was not found.');
    if (!schoolClass) {
      const fallbackTeacher = await tx.teacher.findFirst();
      if (!fallbackTeacher) throw httpError(400, 'No homeroom teacher is available to create the requested class.');
      schoolClass = await tx.schoolClass.create({
        data: {
          class_name: data.current_class_name.trim(),
          academic_year: getAcademicYearString(),
          homeroom_teacher_id: fallbackTeacher.teacher_id,
        },
      });
    }
    return tx.student.create({
      data: {
        user_id: userId,
        first_name: normalizeNamePart(data.first_name),
        middle_name: normalizeNamePart(data.middle_name),
        last_name: normalizeNamePart(data.last_name),
        student_number: data.student_number?.trim() || null,
        enrollment_date: new Date(data.enrollment_date),
        current_class_id: schoolClass.class_id,
        date_of_birth: data.date_of_birth ? new Date(data.date_of_birth) : null,
        gender: data.gender || null,
      },
    });
  }
  if (role === 'PARENT') {
    return tx.parent.create({
      data: {
        user_id: userId,
        relationship: data.relationship,
        address: data.address?.trim() || null,
        preferred_language: data.preferred_language || 'en',
      },
    });
  }
  if (role === 'ADMIN') {
    return tx.administrator.create({
      data: {
        user_id: userId,
        employee_id: data.employee_id.trim(),
        access_level: ['SUPER', 'SCHOOL', 'DEPARTMENT'].includes(data.access_level) ? data.access_level : 'SCHOOL',
      },
    });
  }
  if (role === 'PRINCIPAL') {
    const generatedId = await generatePrincipalId(tx);
    const eligibility = data.__principalEligibility;
    if (eligibility) {
      return tx.principal.create({
        data: {
          user_id: userId,
          employee_id: generatedId,
          appointment_date: eligibility.appointment_date,
          gender: eligibility.gender,
          date_of_birth: eligibility.date_of_birth,
          experience_years: eligibility.experience_years,
          degree_type: eligibility.degree_type,
          leadership_commitment_signed: eligibility.leadership_commitment_signed,
          leadership_commitment_target_date: eligibility.leadership_commitment_target_date,
          leadership_commitment_doc_path: data.__principalDocPaths?.leadership_commitment_document || null,
          career_rank: eligibility.career_rank,
          exception_area_type: eligibility.exception_area_type,
          exception_justification: eligibility.exception_justification,
          exception_evidence_doc_path: data.__principalDocPaths?.exception_evidence_document || null,
          appraisal_semesters: eligibility.appraisal_semesters,
          appraisal_average: eligibility.appraisal_average,
          test_score: eligibility.test_score,
          improvement_plan_score: eligibility.improvement_plan_score,
          interview_score: eligibility.interview_score,
          final_score: eligibility.final_score,
          is_top_ranked_confirmed: eligibility.is_top_ranked_confirmed,
          selection_reference: eligibility.selection_reference,
          selection_evidence_doc_path: data.__principalDocPaths?.selection_evidence_document || null,
          term_end_date: eligibility.term_end_date,
          previous_teaching_grade: eligibility.previous_teaching_grade,
          previous_benefits: eligibility.previous_benefits,
          eligibility_status: 'ASSESSED',
          eligibility_rules_snapshot: eligibility.eligibility_rules_snapshot,
          assessed_at: eligibility.assessed_at,
        },
      });
    }
    return tx.principal.create({
      data: { user_id: userId, employee_id: generatedId, appointment_date: data.appointment_date ? new Date(data.appointment_date) : null },
    });
  }
  if (role === 'VP_ACADEMIC') {
    return tx.vPAcademic.create({
      data: { user_id: userId, employee_id: data.employee_id.trim(), appointment_date: data.appointment_date ? new Date(data.appointment_date) : null },
    });
  }
  if (role === 'VP_ADMINISTRATION') {
    return tx.vPAdministration.create({
      data: { user_id: userId, employee_id: data.employee_id.trim(), appointment_date: data.appointment_date ? new Date(data.appointment_date) : null },
    });
  }
  if (role === 'DEPARTMENT_HEAD') {
    return tx.departmentHead.create({
      data: {
        user_id: userId,
        employee_id: data.employee_id.trim(),
        department: data.department?.trim() || null,
        appointment_date: data.appointment_date ? new Date(data.appointment_date) : null,
      },
    });
  }
  if (role === 'PTSA_REPRESENTATIVE') {
    return tx.pTSARepresentative.create({
      data: {
        user_id: userId,
        position: data.position || null,
        term_start: data.term_start ? new Date(data.term_start) : null,
        term_end: data.term_end ? new Date(data.term_end) : null,
      },
    });
  }
  if (role === 'SIC_MEMBER') {
    return tx.sICMember.create({
      data: {
        user_id: userId,
        role: data.sic_role || null,
        term_start: data.term_start ? new Date(data.term_start) : null,
        term_end: data.term_end ? new Date(data.term_end) : null,
      },
    });
  }
  if (role === 'NON_ACADEMIC_STAFF') {
    return tx.nonAcademicStaff.create({
      data: {
        user_id: userId,
        employee_id: data.employee_id.trim(),
        role: data.staff_role.trim(),
        department: data.department?.trim() || null,
        hire_date: data.hire_date ? new Date(data.hire_date) : null,
      },
    });
  }
  return null;
}

async function createUserInTransaction(tx, req, data, password) {
  if (req.user?.role !== 'ADMIN') throw httpError(403, 'Only the system administrator can register a Principal.', 'role');
  if (data.role !== 'PRINCIPAL') throw httpError(400, 'The system administrator can create Principal accounts only.', 'role');
  const errors = validateAccountInput(data);
  if (errors.length) {
    const firstError = errors[0];
    const field = /email/i.test(firstError)
      ? 'email'
      : /employee id/i.test(firstError)
        ? 'employee_id'
        : /phone/i.test(firstError)
          ? 'phone_number'
          : null;
    throw httpError(400, errors.join(' '), field);
  }
  const conflict = await findIdentifierConflict(tx, data);
  if (conflict) throw httpError(409, conflict, conflict === 'Email already registered.' ? 'email' : null);
  await assertActivePositionAvailable(tx, data.role);

  const names = {
    first_name: normalizeNamePart(data.first_name),
    middle_name: normalizeNamePart(data.middle_name),
    last_name: normalizeNamePart(data.last_name),
  };
  const expiresAt = getTemporaryPasswordExpiry();
  const user = await tx.user.create({
    data: {
      ...names,
      full_name: buildFullName(names),
      email: normalizeEmail(data.email),
      phone_number: normalizeEthiopianPhone(data.phone_number),
      password_hash: await bcrypt.hash(password, 10),
      temporary_password_encrypted: encryptTemporaryPassword(password),
      role: data.role,
      is_active: true,
      must_change_password: true,
      temporary_password_expires_at: expiresAt,
      preferred_language: data.preferred_language || 'en',
    },
    select: { user_id: true, full_name: true, email: true, role: true },
  });
  const profile = await createRoleProfile(tx, user.user_id, data);
  await writeAuditLog({
    client: tx,
    req,
    action: 'USER_CREATED',
    targetType: 'USER',
    targetId: user.user_id,
    details: { role: user.role, email: user.email, ...(profile?.employee_id ? { employee_id: profile.employee_id } : {}) },
  });
  return { ...user, profile, temporaryPassword: password, temporaryPasswordExpiresAt: expiresAt };
}

function sendAccountError(res, error, context) {
  if (error.status) {
    return res.status(error.status).json({
      error: error.message,
      ...(error.field ? { fieldErrors: { [error.field]: error.message } } : {}),
    });
  }
  if (error.code === 'P2002') {
    const target = error.meta?.target;
    const emailConflict = Array.isArray(target)
      ? target.includes('email')
      : String(target || '').toLowerCase().includes('email');
    const message = emailConflict ? 'Email already registered.' : 'Account identifier already exists.';
    return res.status(409).json({
      error: message,
      ...(emailConflict ? { fieldErrors: { email: message } } : {}),
    });
  }
  if (error.code === 'P2034') {
    return res.status(409).json({ error: 'The account changed during this operation. Please retry.' });
  }
  logError(context, error);
  return res.status(500).json({ error: 'Unable to complete the account operation.' });
}

async function createUser(req, res) {
  try {
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only the system administrator can register a Principal.', fieldErrors: { role: 'Only the system administrator can register a Principal.' } });
    }
    const body = req.body && typeof req.body === 'object' ? { ...req.body } : {};
    if (body.role !== 'PRINCIPAL') {
      return res.status(400).json({ error: 'The system administrator can create Principal accounts only.', fieldErrors: { role: 'The system administrator can create Principal accounts only.' } });
    }
    // Always ignore any client-supplied Principal employee_id; it is generated on the server.
    delete body.employee_id;

    const files = {
      leadership_commitment_document: req.files?.leadership_commitment_document?.[0] || null,
      exception_evidence_document: req.files?.exception_evidence_document?.[0] || null,
      selection_evidence_document: req.files?.selection_evidence_document?.[0] || null,
    };

    const policy = await getSetting('principal_eligibility_policy');
    const evaluation = evaluatePrincipalEligibility(body, files, policy);
    if (!evaluation.ok) {
      return res.status(400).json({
        error: evaluation.failedRules.length
          ? evaluation.failedRules.join(' ')
          : 'Please fix the highlighted validation errors before registering the Principal.',
        fieldErrors: evaluation.fieldErrors,
        failedRules: evaluation.failedRules,
        computed: evaluation.computed,
      });
    }

    const emailDeliverable = await domainCanReceiveMail(normalizeEmail(body.email));
    if (!emailDeliverable) {
      return res.status(400).json({
        error: `Email: ${DOMAIN_REJECT_MESSAGE}`,
        fieldErrors: { email: DOMAIN_REJECT_MESSAGE },
      });
    }

    // Store private evidence documents only after all eligibility checks pass.
    const docPaths = {};
    for (const docType of ['leadership_commitment_document', 'exception_evidence_document', 'selection_evidence_document']) {
      if (files[docType]) {
        docPaths[docType] = await savePrincipalDocument(files[docType], docType, policy.max_document_bytes);
      }
    }

    const password = generateTemporaryPassword();
    const enrichedData = {
      ...body,
      __principalEligibility: evaluation.data,
      __principalDocPaths: docPaths,
    };
    const result = await prisma.$transaction(
      (tx) => createUserInTransaction(tx, req, enrichedData, password),
      { isolationLevel: 'Serializable', timeout: 30000 },
    );
    const delivery = await sendAndRecordCredentials({
      userId: result.user_id,
      role: 'PRINCIPAL',
      email: result.email,
      fullName: result.full_name,
      password,
      employeeId: result.profile?.employee_id,
      expiresAt: result.temporaryPasswordExpiresAt,
      attemptedBy: req.user?.user_id || null,
    });
    const emailSent = delivery.status === 'SENT';
    return res.status(201).json({
      message: `${result.role} account created.`,
      user_id: result.user_id,
      employee_id: result.profile?.employee_id || null,
      email: result.email,
      role: result.role,
      eligibility_status: 'ASSESSED',
      computed: evaluation.computed,
      temporary_password: result.temporaryPassword,
      temporary_password_expires_at: result.temporaryPasswordExpiresAt,
      email_delivery: {
        sent: emailSent,
        retry_available: !emailSent,
        delivery_id: delivery.delivery_id || null,
        status: delivery.status,
        ...(emailSent ? {} : { error: delivery.reason || 'Email delivery failed. Use the resend credentials action to try again.' }),
      },
    });
  } catch (error) {
    return sendAccountError(res, error, 'Create user error:');
  }
}

async function getPrincipalPolicy(req, res) {
  try {
    const policy = await getSetting('principal_eligibility_policy');
    return res.json(policy);
  } catch (error) {
    return sendAccountError(res, error, 'Get principal policy error:');
  }
}

async function getPrincipalDocument(req, res) {
  try {
    const userId = Number(req.params.id);
    const { docType } = req.params;
    const fieldMap = {
      leadership_commitment_document: 'leadership_commitment_doc_path',
      exception_evidence_document: 'exception_evidence_doc_path',
      selection_evidence_document: 'selection_evidence_doc_path',
    };
    const column = fieldMap[docType];
    if (!column) return res.status(400).json({ error: 'Invalid document type.' });

    const principal = await prisma.principal.findUnique({
      where: { user_id: userId },
      select: { [column]: true },
    });
    if (!principal || !principal[column]) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    const filePath = resolvePrincipalDocumentPath(principal[column]);
    if (!filePath) return res.status(404).json({ error: 'Document not found.' });
    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        return res.status(404).json({ error: 'Document file is unavailable.' });
      }
      return undefined;
    });
  } catch (error) {
    return sendAccountError(res, error, 'Get principal document error:');
  }
}

async function resendCredentials(req, res) {
  const userId = Number(req.params.id);
  try {
    const existing = await prisma.user.findFirst({
      where: { user_id: userId, role: 'PRINCIPAL', is_active: true },
      select: {
        user_id: true,
        email: true,
        full_name: true,
        is_active: true,
        must_change_password: true,
        password_hash: true,
        temporary_password_expires_at: true,
        temporary_password_encrypted: true,
        principal: { select: { employee_id: true } },
      },
    });
    if (!existing) throw httpError(404, 'Active Principal account not found.');

    if (existing.is_active && !existing.must_change_password) {
      return res.status(409).json({
        code: 'PASSWORD_ALREADY_CHANGED',
        error: 'This account is already active and has changed its password. Temporary credentials cannot be resent.',
      });
    }

    if (!isEmailConfigured()) {
      return res.status(503).json({
        code: 'EMAIL_NOT_CONFIGURED',
        error: 'Email service is not configured. Configure SMTP settings and try again.',
      });
    }

    let password = null;
    let passwordRegenerated = false;
    let expiresAt = existing.temporary_password_expires_at;

    const expired = isTemporaryPasswordExpired(existing);
    if (!expired && existing.temporary_password_encrypted) {
      try {
        password = decryptTemporaryPassword(existing.temporary_password_encrypted);
      } catch {
        password = null;
      }
    }

    if (!password) {
      password = generateTemporaryPassword();
      expiresAt = getTemporaryPasswordExpiry();
      passwordRegenerated = true;
    }

    const delivery = await sendAndRecordCredentials({
      userId: existing.user_id,
      role: 'PRINCIPAL',
      email: existing.email,
      fullName: existing.full_name,
      password,
      employeeId: existing.principal?.employee_id,
      expiresAt,
      attemptedBy: req.user?.user_id || null,
    });

    if (delivery.status !== 'SENT') {
      return res.status(502).json({
        code: 'EMAIL_DELIVERY_FAILED',
        error: delivery.reason || 'Email delivery failed. Try again later or use manual view after failure.',
        password_regenerated: passwordRegenerated,
        delivery,
      });
    }

    if (passwordRegenerated) {
      const passwordHash = await bcrypt.hash(password, 10);
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.user.updateMany({
          where: {
            user_id: existing.user_id,
            role: 'PRINCIPAL',
            is_active: true,
            password_hash: existing.password_hash,
          },
          data: {
            password_hash: passwordHash,
            temporary_password_encrypted: encryptTemporaryPassword(password),
            must_change_password: true,
            temporary_password_expires_at: expiresAt,
            login_failed_attempts: 0,
            login_blocked_until: null,
          },
        });
        if (result.count !== 1) throw httpError(409, 'Account changed during email delivery. No password change was made.');
        await tx.userSession.deleteMany({ where: { user_id: existing.user_id } });
        await writeAuditLog({
          client: tx,
          req,
          action: 'PRINCIPAL_CREDENTIALS_RESENT',
          targetType: 'USER',
          targetId: existing.user_id,
          details: { role: 'PRINCIPAL', password_regenerated: true },
        });
        return true;
      });
      if (updated) {
        req.app.get('io')?.to(`user_${existing.user_id}`).disconnectSockets(true);
      }
    } else {
      await writeAuditLog({
        req,
        action: 'PRINCIPAL_CREDENTIALS_RESENT',
        targetType: 'USER',
        targetId: existing.user_id,
        details: { role: 'PRINCIPAL', password_regenerated: false },
      });
    }

    return res.json({
      email: existing.email,
      password_regenerated: passwordRegenerated,
      temporary_password_expires_at: expiresAt,
      message: passwordRegenerated
        ? 'The previous temporary password had expired or was unavailable. A new temporary password was generated and sent to the mail server.'
        : 'Existing valid temporary credentials were resent to the mail server.',
      email_delivery: { sent: true, retry_available: false, delivery_id: delivery.delivery_id || null },
    });
  } catch (error) {
    return sendAccountError(res, error, 'Resend Principal credentials error:');
  }
}

async function resendActiveStudentCredentials(req, res) {
  const applicationId = Number(req.params.id);
  const userId = Number(req.params.userId);
  try {
    if (!['ADMIN', 'REGISTRAR'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      select: {
        application_id: true,
        status: true,
        no_guardian_available: true,
        student: { select: { user_id: true } },
      },
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    if (application.status !== 'ACTIVE' || application.student?.user_id !== userId) {
      return res.status(404).json({ error: 'Active student account not found for this application.' });
    }

    const confirmedNoOtherDelivery = req.body?.confirmed_no_other_delivery === true;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!application.no_guardian_available && (!confirmedNoOtherDelivery || reason.length < 10)) {
      return res.status(400).json({
        code: 'RECOVERY_CONFIRMATION_REQUIRED',
        error: 'Confirm that the student has no other way to receive credentials and provide a reason.',
      });
    }

    const existing = await prisma.user.findUnique({
      where: { user_id: userId },
      select: {
        user_id: true,
        role: true,
        email: true,
        full_name: true,
        is_active: true,
        must_change_password: true,
        password_hash: true,
        temporary_password_expires_at: true,
        temporary_password_encrypted: true,
      },
    });
    if (!existing || existing.role !== 'STUDENT' || !existing.is_active) {
      return res.status(404).json({ error: 'Active student account not found.' });
    }
    if (!existing.must_change_password) {
      return res.status(409).json({
        code: 'PASSWORD_ALREADY_CHANGED',
        error: 'The student has already changed the temporary password. Use the Forgot Password flow instead.',
      });
    }

    let password = null;
    let passwordRegenerated = false;
    let expiresAt = existing.temporary_password_expires_at;
    if (!isTemporaryPasswordExpired(existing) && existing.temporary_password_encrypted) {
      try {
        password = decryptTemporaryPassword(existing.temporary_password_encrypted);
      } catch {
        password = null;
      }
    }

    const auditDetails = {
      application_id: applicationId,
      role: 'STUDENT',
      no_guardian_available: application.no_guardian_available,
      confirmed_no_other_delivery: confirmedNoOtherDelivery,
      reason: application.no_guardian_available ? 'No guardian is available.' : reason,
    };

    if (!password) {
      password = generateTemporaryPassword();
      expiresAt = getTemporaryPasswordExpiry();
      const passwordHash = await bcrypt.hash(password, 10);
      const encryptedPassword = encryptTemporaryPassword(password, { required: true });
      await prisma.$transaction(async (tx) => {
        const updated = await tx.user.updateMany({
          where: {
            user_id: userId,
            role: 'STUDENT',
            is_active: true,
            must_change_password: true,
            password_hash: existing.password_hash,
          },
          data: {
            password_hash: passwordHash,
            temporary_password_encrypted: encryptedPassword,
            must_change_password: true,
            temporary_password_expires_at: expiresAt,
            login_failed_attempts: 0,
            login_blocked_until: null,
          },
        });
        if (updated.count !== 1) {
          throw httpError(409, 'Student account changed during credential recovery. Retry the action.');
        }
        await tx.userSession.deleteMany({ where: { user_id: userId } });
        await writeAuditLog({
          client: tx,
          req,
          action: 'ACTIVE_STUDENT_CREDENTIAL_RECOVERY_REQUESTED',
          targetType: 'USER',
          targetId: userId,
          details: { ...auditDetails, password_regenerated: true },
        });
      });
      passwordRegenerated = true;
      const io = req.app?.get?.('io');
      if (io) io.to(`user_${userId}`).disconnectSockets(true);
    } else {
      await writeAuditLog({
        req,
        action: 'ACTIVE_STUDENT_CREDENTIAL_RECOVERY_REQUESTED',
        targetType: 'USER',
        targetId: userId,
        details: { ...auditDetails, password_regenerated: false },
      });
    }

    const delivery = await sendAndRecordCredentials({
      userId,
      role: 'STUDENT',
      email: existing.email,
      fullName: existing.full_name,
      password,
      expiresAt,
      attemptedBy: req.user.user_id,
    });

    if (delivery.status !== 'SENT') {
      return res.status(502).json({
        code: 'EMAIL_DELIVERY_FAILED',
        error: delivery.reason || 'Credential email delivery failed.',
        password_regenerated: passwordRegenerated,
        manual_view_available: true,
        delivery,
      });
    }

    return res.json({
      success: true,
      message: 'Student credentials sent to the mail server.',
      data: {
        user_id: userId,
        password_regenerated: passwordRegenerated,
        temporary_password_expires_at: expiresAt,
        delivery,
      },
    });
  } catch (error) {
    return sendAccountError(res, error, 'Resend active student credentials error:');
  }
}

async function updateRoleProfile(tx, userId, role, data) {
  const profileConfigurations = {
    ADMIN: ['administrator', { employee_id: 'employee_id', access_level: 'access_level' }],
    PRINCIPAL: ['principal', { employee_id: 'employee_id', appointment_date: 'appointment_date' }],
    VP_ACADEMIC: ['vPAcademic', { employee_id: 'employee_id', appointment_date: 'appointment_date' }],
    VP_ADMINISTRATION: ['vPAdministration', { employee_id: 'employee_id', appointment_date: 'appointment_date' }],
    DEPARTMENT_HEAD: ['departmentHead', { employee_id: 'employee_id', department: 'department', appointment_date: 'appointment_date' }],
    TEACHER: ['teacher', {
      employee_id: 'employee_id', department: 'department', degree_level: 'degree_level',
      gender: 'gender', age: 'age', experience_years: 'experience_years',
      grade_levels: 'grade_levels', subjects: 'subjects', hire_date: 'hire_date',
    }],
    STUDENT: ['student', {
      student_number: 'student_number', current_class_id: 'current_class_id',
      date_of_birth: 'date_of_birth', gender: 'gender',
    }],
    PARENT: ['parent', { address: 'address', preferred_language: 'preferred_language', relationship: 'relationship' }],
    PTSA_REPRESENTATIVE: ['pTSARepresentative', {
      position: 'position', term_start: 'term_start', term_end: 'term_end',
    }],
    SIC_MEMBER: ['sICMember', {
      sic_role: 'role', term_start: 'term_start', term_end: 'term_end',
    }],
    NON_ACADEMIC_STAFF: ['nonAcademicStaff', {
      employee_id: 'employee_id', staff_role: 'role', department: 'department', hire_date: 'hire_date',
    }],
  };
  const configuration = profileConfigurations[role];
  const profileKeys = [
    'employee_id', 'department', 'degree_level', 'grade_levels', 'age', 'experience_years',
    'hire_date', 'gender', 'student_number', 'current_class_id', 'date_of_birth',
    'relationship', 'preferred_language', 'address', 'appointment_date', 'access_level',
    'position', 'sic_role', 'term_start', 'term_end', 'staff_role', 'subjects',
  ];
  const providedKeys = profileKeys.filter((key) => data[key] !== undefined);
  if (!providedKeys.length) return;
  if (!configuration) throw httpError(400, `No role-specific fields can be edited for ${role}.`);

  const [delegateName, fieldMap] = configuration;
  const profileData = {};
  for (const [inputKey, profileKey] of Object.entries(fieldMap)) {
    if (data[inputKey] !== undefined) profileData[profileKey] = data[inputKey];
  }
  const unsupportedKeys = providedKeys.filter((key) => fieldMap[key] === undefined);
  if (unsupportedKeys.length) throw httpError(400, `These fields do not apply to the ${role} role.`);
  for (const key of ['appointment_date', 'date_of_birth', 'hire_date', 'term_start', 'term_end']) {
    if (profileData[key] === '') profileData[key] = null;
    else if (profileData[key]) profileData[key] = new Date(profileData[key]);
  }
  for (const key of ['age', 'experience_years', 'current_class_id']) {
    if (profileData[key] === '') profileData[key] = null;
    else if (profileData[key] !== undefined) profileData[key] = Number(profileData[key]);
  }
  if (profileData.grade_levels) profileData.grade_levels = profileData.grade_levels.map(Number);
  if (profileData.degree_level) profileData.degree_level = String(profileData.degree_level).toUpperCase();
  if (profileData.gender) profileData.gender = String(profileData.gender).toUpperCase();
  if (profileData.relationship && !['Father', 'Mother', 'Guardian'].includes(profileData.relationship)) {
    throw httpError(400, 'Relationship must be Father, Mother, or Guardian.');
  }
  if (profileData.access_level && !['SUPER', 'SCHOOL', 'DEPARTMENT'].includes(profileData.access_level)) {
    throw httpError(400, 'Access level is invalid.');
  }
  const previousProfile = await tx[delegateName].findUnique({ where: { user_id: userId } });
  await tx[delegateName].update({ where: { user_id: userId }, data: profileData });
  const oldValues = {};
  const newValues = {};
  for (const [key, value] of Object.entries(profileData)) {
    const prev = previousProfile ? previousProfile[key] : null;
    const prevSerialized = prev instanceof Date ? prev.toISOString() : prev;
    const nextSerialized = value instanceof Date ? value.toISOString() : value;
    if (JSON.stringify(prevSerialized) !== JSON.stringify(nextSerialized)) {
      oldValues[key] = prevSerialized;
      newValues[key] = nextSerialized;
    }
  }
  return { oldValues, newValues };
}

async function getUsers(req, res) {
  try {
    const page = Number(req.query.page || 1);
    const pageSize = Number(req.query.pageSize || 20);
    const where = {};
    if (req.query.role) where.role = req.query.role;
    if (req.query.status === 'active') where.is_active = true;
    if (req.query.status === 'inactive') where.is_active = false;
    if (req.query.locked === 'locked') where.login_blocked_until = { gt: new Date() };
    if (req.query.locked === 'unlocked') {
      where.OR = [{ login_blocked_until: null }, { login_blocked_until: { lte: new Date() } }];
    }
    if (req.query.search) {
      const search = req.query.search.trim();
      const searchConditions = [
        { full_name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone_number: { contains: search, mode: 'insensitive' } },
      ];
      if (/^\d+$/.test(search)) searchConditions.push({ user_id: Number(search) });
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const { total, users } = await prisma.$transaction(async (tx) => {
      const total = await tx.user.count({ where });
      const users = await tx.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { created_at: 'desc' },
        include: {
          administrator: { select: { employee_id: true, access_level: true } },
          teacher: { select: { employee_id: true, department: true, degree_level: true, gender: true, age: true, experience_years: true, grade_levels: true, subjects: true, hire_date: true } },
          student: { select: { student_number: true, enrollment_date: true, current_class_id: true, current_class: { select: { class_name: true } }, date_of_birth: true, gender: true } },
          parent: { select: { relationship: true, address: true, preferred_language: true } },
          principal: {
            select: {
              employee_id: true,
              appointment_date: true,
              term_end_date: true,
              eligibility_status: true,
              final_score: true,
              appraisal_average: true,
            },
          },
          vp_academic: { select: { employee_id: true } },
          vp_administration: { select: { employee_id: true } },
          department_head: { select: { employee_id: true, department: true } },
          non_academic_staff: { select: { employee_id: true, role: true, department: true } },
        },
      });
      return { total, users };
    });

    const policy = await getSetting('principal_eligibility_policy').catch(() => ({ term_warning_days: 90 }));
    const items = users.map((user) => {
      const {
        password_hash: _password_hash,
        temporary_password_encrypted: _temporary_password_encrypted,
        ...safeUser
      } = user;
      const principalInfo = user.principal
        ? {
            ...user.principal,
            eligibility_status: user.principal.eligibility_status || 'NOT_ASSESSED',
            ...getTermWarningInfo(user.principal.term_end_date, policy.term_warning_days || 90),
          }
        : null;
      return {
        ...safeUser,
        principal: principalInfo,
        is_locked: Boolean(user.login_blocked_until && user.login_blocked_until > new Date()),
      };
    });
    return res.json({
      items,
      pagination: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    });
  } catch (error) {
    logError('Get users error:', error);
    return res.status(500).json({ error: 'Unable to load user accounts.' });
  }
}

async function getUserById(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: Number(req.params.id) },
      include: {
        administrator: true,
        principal: true,
        vp_academic: true,
        vp_administration: true,
        department_head: true,
        teacher: true,
        student: { include: { current_class: true } },
        parent: true,
        ptsa_representative: true,
        sic_member: true,
        non_academic_staff: true,
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const {
      password_hash: _password_hash,
      temporary_password_encrypted: _temporary_password_encrypted,
      login_failed_attempts: _login_failed_attempts,
      ...safeUser
    } = user;
    const policy = user.principal
      ? await getSetting('principal_eligibility_policy').catch(() => ({ term_warning_days: 90 }))
      : null;
    return res.json({
      ...safeUser,
      principal: user.principal
        ? {
            ...user.principal,
            eligibility_status: user.principal.eligibility_status || 'NOT_ASSESSED',
            ...getTermWarningInfo(user.principal.term_end_date, policy?.term_warning_days || 90),
          }
        : null,
      is_locked: Boolean(user.login_blocked_until && user.login_blocked_until > new Date()),
    });
  } catch (error) {
    logError('Get user error:', error);
    return res.status(500).json({ error: 'Unable to load the user account.' });
  }
}

async function updateUser(req, res) {
  const userId = Number(req.params.id);
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { user_id: userId } });
      if (!existing) throw httpError(404, 'User not found.');
      if (req.body.role && req.body.role !== existing.role) {
        throw httpError(409, 'Changing an account role is not supported.');
      }

      const data = req.body;
      if (data.full_name !== undefined) {
        throw httpError(400, 'Update first_name, middle_name, and last_name instead of full_name.');
      }
      const email = normalizeEmail(data.email || existing.email);
      if (data.email !== undefined && data.email.trim() && email !== existing.email) {
        const emailDeliverable = await domainCanReceiveMail(email);
        if (!emailDeliverable) {
          throw httpError(400, `Email: ${DOMAIN_REJECT_MESSAGE}`, 'email');
        }
      }
      const phone = data.phone_number === undefined
        ? existing.phone_number
        : (data.phone_number?.trim() ? normalizeEthiopianPhone(data.phone_number) : null);
      if (data.phone_number && !phone) throw httpError(400, 'Phone must match +251[79]XXXXXXXX.');
      if (data.employee_id !== undefined && data.employee_id.trim().length < 3) {
        throw httpError(400, 'Employee ID must contain at least three characters.');
      }
      if (data.student_number !== undefined && !/^STU-\d{4}-\d{4}$/.test(data.student_number)) {
        throw httpError(400, 'Student number must use STU-YYYY-XXXX format.');
      }
      if (data.student_number !== undefined) {
        if (existing.role !== 'STUDENT' || !existing.is_active) {
          throw httpError(409, 'A student number can only be assigned to an active student with an approved admission.');
        }
        const student = await tx.student.findUnique({
          where: { user_id: userId },
          select: { admission_application: { select: { status: true } } },
        });
        if (student?.admission_application?.status !== 'ACTIVE') {
          throw httpError(409, 'A student number can only be assigned to an active student with an approved admission.');
        }
      }
      const nextNames = {
        first_name: data.first_name === undefined ? existing.first_name : normalizeNamePart(data.first_name),
        middle_name: data.middle_name === undefined ? existing.middle_name : normalizeNamePart(data.middle_name),
        last_name: data.last_name === undefined ? existing.last_name : normalizeNamePart(data.last_name),
      };
      if ([data.first_name, data.middle_name, data.last_name].some((value) => value !== undefined) &&
          !validateSplitName(nextNames)) {
        throw httpError(400, 'First, middle, and last names must all be provided and valid when changing name parts.');
      }
      const fullName = [data.first_name, data.middle_name, data.last_name].some((value) => value !== undefined)
        ? buildFullName(nextNames)
        : existing.full_name;
      if (fullName.length < 3) throw httpError(400, 'Full name must be at least three characters.');

      const conflict = await findIdentifierConflict(tx, {
        email: data.email === undefined || !data.email.trim() ? undefined : email,
        phone_number: data.phone_number === undefined || phone === existing.phone_number ? undefined : phone,
        employee_id: data.employee_id,
        student_number: data.student_number,
      }, userId);
      if (conflict) throw httpError(409, conflict);

      const userUpdateData = {
        ...nextNames,
        full_name: fullName,
        email,
        phone_number: phone,
      };
      const user = await tx.user.update({
        where: { user_id: userId },
        data: userUpdateData,
        select: { user_id: true, role: true, email: true },
      });
      const profileDiff = (await updateRoleProfile(tx, userId, existing.role, data)) || { oldValues: {}, newValues: {} };
      const oldValues = { ...profileDiff.oldValues };
      const newValues = { ...profileDiff.newValues };
      for (const [key, value] of Object.entries(userUpdateData)) {
        const prev = existing[key] ?? null;
        if (prev !== value) {
          oldValues[key] = prev;
          newValues[key] = value;
        }
      }
      await writeAuditLog({
        client: tx,
        req,
        action: 'USER_UPDATED',
        targetType: 'USER',
        targetId: userId,
        details: {
          actor_id: req.user?.user_id ?? null,
          target_id: userId,
          role: user.role,
          email: user.email,
          fields: Object.keys(newValues),
          old_values: oldValues,
          new_values: newValues,
        },
      });
      return user;
    }, { isolationLevel: 'Serializable' });
    return res.json({ message: 'User updated successfully.', user_id: updated.user_id });
  } catch (error) {
    return sendAccountError(res, error, 'Update user error:');
  }
}

async function assertAdminRemains(tx, user) {
  if (user.role !== 'ADMIN' || !user.is_active) return;
  const activeAdmins = await tx.user.count({ where: { role: 'ADMIN', is_active: true } });
  if (activeAdmins <= 1) throw httpError(409, 'The last active administrator cannot be removed or deactivated.');
}

async function toggleUserStatus(req, res) {
  const userId = Number(req.params.id);
  const isActive = req.body.is_active;
  try {
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { user_id: userId } });
      if (!existing) throw httpError(404, 'User not found.');
      if (!isActive && userId === req.user.user_id) throw httpError(403, 'You cannot deactivate your own account.');
      if (!isActive) await assertAdminRemains(tx, existing);
      if (isActive) await assertActivePositionAvailable(tx, existing.role, userId);
      const updated = await tx.user.update({
        where: { user_id: userId },
        data: {
          is_active: isActive,
          ...(isActive ? { login_failed_attempts: 0, login_blocked_until: null } : {}),
        },
        select: { user_id: true, email: true, role: true, is_active: true },
      });
      if (!isActive) await tx.userSession.deleteMany({ where: { user_id: userId } });
      await writeAuditLog({
        client: tx,
        req,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        targetType: 'USER',
        targetId: userId,
        details: { role: updated.role },
      });
      return updated;
    }, { isolationLevel: 'Serializable' });
    if (!isActive) {
      const io = req.app.get('io');
      if (io) io.to(`user_${userId}`).disconnectSockets(true);
    }
    return res.json({ message: `User ${isActive ? 'activated' : 'deactivated'} successfully.`, ...user });
  } catch (error) {
    return sendAccountError(res, error, 'Toggle status error:');
  }
}

async function unlockUser(req, res) {
  const userId = Number(req.params.id);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { user_id: userId }, select: { user_id: true, email: true, role: true } });
      if (!existing) throw httpError(404, 'User not found.');
      await tx.user.update({
        where: { user_id: userId },
        data: { login_failed_attempts: 0, login_blocked_until: null },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'USER_UNLOCKED',
        targetType: 'USER',
        targetId: userId,
        details: { role: existing.role },
      });
      return existing;
    });
    return res.json({ message: 'User unlocked successfully.', user_id: user.user_id });
  } catch (error) {
    return sendAccountError(res, error, 'Unlock user error:');
  }
}

async function hasAccountHistory(tx, userId, role) {
  const user = await tx.user.findUnique({
    where: { user_id: userId },
    include: { _count: { select: Object.fromEntries(USER_HISTORY_RELATIONS.map((relation) => [relation, true])) } },
  });
  if (Object.values(user._count).some((count) => count > 0)) return true;

  if (role === 'STUDENT') {
    const profile = await tx.student.findUnique({
      where: { user_id: userId },
      include: {
        _count: { select: Object.fromEntries(STUDENT_HISTORY_RELATIONS.map((relation) => [relation, true])) },
        admission_application: true,
        student_profile: true,
      },
    });
    return Boolean(profile && (
      profile.admission_application ||
      profile.student_profile ||
      Object.values(profile._count).some((count) => count > 0)
    ));
  }
  if (role === 'TEACHER') {
    const profile = await tx.teacher.findUnique({
      where: { user_id: userId },
      include: { _count: { select: Object.fromEntries(TEACHER_HISTORY_RELATIONS.map((relation) => [relation, true])) } },
    });
    return Boolean(profile && Object.values(profile._count).some((count) => count > 0));
  }
  if (role === 'PARENT') {
    const profile = await tx.parent.findUnique({
      where: { user_id: userId },
      include: { _count: { select: { student_parents: true, payments: true, survey_responses: true } } },
    });
    return Boolean(profile && Object.values(profile._count).some((count) => count > 0));
  }
  if (role === 'DEPARTMENT_HEAD') {
    const profile = await tx.departmentHead.findUnique({
      where: { user_id: userId },
      include: { _count: { select: { managed_departments: true, department_head_evaluations: true } } },
    });
    return Boolean(profile && Object.values(profile._count).some((count) => count > 0));
  }
  return false;
}

async function deleteUser(req, res) {
  const userId = Number(req.params.id);
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { user_id: userId } });
      if (!user) throw httpError(404, 'User not found.');
      if (userId === req.user.user_id) throw httpError(403, 'You cannot delete your own account.');
      if (req.body.confirmation_email?.trim().toLowerCase() !== user.email.toLowerCase()) {
        throw httpError(400, 'Type the account email to confirm deletion.');
      }
      await assertAdminRemains(tx, user);
      if (await hasAccountHistory(tx, userId, user.role)) {
        throw httpError(409, 'This account has academic, financial, audit, or other history. Deactivate it instead.');
      }
      await writeAuditLog({
        client: tx,
        req,
        action: 'USER_DELETED',
        targetType: 'USER',
        targetId: userId,
        details: { role: user.role, email: user.email },
      });
      await tx.user.delete({ where: { user_id: userId } });
    }, { isolationLevel: 'Serializable' });
    const io = req.app.get('io');
    if (io) io.to(`user_${userId}`).disconnectSockets(true);
    return res.json({ message: 'User deleted successfully.', user_id: userId });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({ error: 'Related records prevent deletion. Deactivate the account instead.' });
    }
    return sendAccountError(res, error, 'Delete user error:');
  }
}

async function getUserCredentialDeliveries(req, res) {
  const userId = Number(req.params.id);
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: userId },
      select: { user_id: true, email: true, role: true, is_active: true, must_change_password: true },
    });
    if (!user) throw httpError(404, 'User not found.');
    const summary = await getDeliverySummaryForUser(userId);
    return res.json({
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      must_change_password: user.must_change_password,
      ...summary,
    });
  } catch (error) {
    return sendAccountError(res, error, 'Get credential deliveries error:');
  }
}

async function viewUserTemporaryPassword(req, res) {
  const userId = Number(req.params.id);
  try {
    if (req.body?.confirmed !== true) {
      return res.status(400).json({
        code: 'CONFIRMATION_REQUIRED',
        error: 'You must confirm the security warning before viewing a temporary password.',
      });
    }
    const result = await revealTemporaryPassword({
      userId,
      viewerUserId: req.user?.user_id || null,
      req,
      writeAuditLog,
    });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        code: error.code || 'MANUAL_VIEW_ERROR',
        error: error.message,
      });
    }
    return sendAccountError(res, error, 'View temporary password error:');
  }
}

module.exports = {
  createUser,
  getPrincipalPolicy,
  getPrincipalDocument,
  resendCredentials,
  resendActiveStudentCredentials,
  getUserCredentialDeliveries,
  viewUserTemporaryPassword,
  getUsers,
  getUserById,
  updateUser,
  toggleUserStatus,
  unlockUser,
  deleteUser,
  assertAdminRemains,
  validateAccountInput,
};
