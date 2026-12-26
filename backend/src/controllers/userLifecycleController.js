const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { writeAuditLog } = require('../utils/auditLog');
const { generateTemporaryPassword, getTemporaryPasswordExpiry } = require('../utils/temporaryPassword');
const { MAX_IMPORT_ROWS, parseCsv, csvTemplate } = require('../utils/userCsv');
const { validatePhone, validateSplitName, normalizeNamePart, buildFullName } = require('../middleware/validators');
const { resetLoginLimiter } = require('../routes/authRoutes');
const { sendCredentialsEmail } = require('../config/mailer');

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

function normalizeCsvRow(row) {
  const data = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value === '' ? undefined : value])
  );
  data.role = typeof data.role === 'string' ? data.role.trim().toUpperCase() : data.role;
  if (typeof data.grade_levels === 'string') {
    data.grade_levels = data.grade_levels.split(';').map((grade) => Number(grade.trim()));
  }
  for (const field of ['age', 'experience_years']) {
    if (typeof data[field] === 'string') data[field] = Number(data[field]);
  }
  return data;
}

function validateAccountInput(data) {
  const errors = [];
  if (!validateSplitName(data)) {
    errors.push('First, middle, and last names are required and must be valid.');
  }
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('A valid email is required.');
  if (data.phone_number && !validatePhone(data.phone_number)) {
    errors.push('Phone must match +251[79]XXXXXXXX.');
  }
  for (const field of ['date_of_birth', 'hire_date', 'appointment_date', 'term_start', 'term_end', 'enrollment_date']) {
    if (data[field] && Number.isNaN(new Date(data[field]).getTime())) {
      errors.push(`${field.replaceAll('_', ' ')} must be a valid date.`);
    }
  }
  if (!REGISTRABLE_ROLES.includes(data.role)) errors.push('Invalid role.');
  if (EMPLOYEE_ROLES.includes(data.role) && (!data.employee_id || data.employee_id.trim().length < 3)) {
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
  if (data.email) {
    const email = data.email.trim().toLowerCase();
    const existingEmail = await tx.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}) },
      select: { user_id: true },
    });
    if (existingEmail) return 'Email already registered.';
  }

  if (data.phone_number) {
    const phone = data.phone_number.trim();
    const phones = await tx.user.findMany({
      where: { phone_number: { not: null }, ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}) },
      select: { user_id: true, phone_number: true },
    });
    if (phones.some((user) => user.phone_number?.trim() === phone)) return 'Phone number already registered.';
  }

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
    return tx.principal.create({
      data: { user_id: userId, employee_id: data.employee_id.trim(), appointment_date: data.appointment_date ? new Date(data.appointment_date) : null },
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
  if (data.role === 'PRINCIPAL') {
    const activePrincipal = await tx.user.findFirst({
      where: { role: 'PRINCIPAL', is_active: true },
      select: { user_id: true },
    });
    if (activePrincipal) throw httpError(409, 'An active Principal already exists.', 'role');
  }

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
      email: data.email.trim().toLowerCase(),
      phone_number: data.phone_number?.trim() || null,
      password_hash: await bcrypt.hash(password, 10),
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
    details: { role: user.role, email: user.email },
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
    const password = generateTemporaryPassword();
    const result = await prisma.$transaction(
      (tx) => createUserInTransaction(tx, req, req.body, password),
      { isolationLevel: 'Serializable', timeout: 30000 },
    );
    let emailSent = false;
    try {
      await sendCredentialsEmail(
        result.email,
        result.full_name,
        password,
        'PRINCIPAL',
        result.profile?.employee_id,
        result.temporaryPasswordExpiresAt,
      );
      emailSent = true;
    } catch {
      logError('Principal credentials email failed', new Error('Configured mailer could not deliver Principal credentials.'));
    }
    return res.status(201).json({
      message: `${result.role} account created.`,
      user_id: result.user_id,
      email: result.email,
      role: result.role,
      temporary_password: result.temporaryPassword,
      temporary_password_expires_at: result.temporaryPasswordExpiresAt,
      email_delivery: {
        sent: emailSent,
        retry_available: !emailSent,
        ...(emailSent ? {} : { error: 'Email delivery failed. Use the resend credentials action to try again.' }),
      },
    });
  } catch (error) {
    return sendAccountError(res, error, 'Create user error:');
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
        password_hash: true,
        principal: { select: { employee_id: true } },
      },
    });
    if (!existing) throw httpError(404, 'Active Principal account not found.');

    const password = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(password, 10);
    const expiresAt = getTemporaryPasswordExpiry();
    try {
      await sendCredentialsEmail(existing.email, existing.full_name, password, 'PRINCIPAL', existing.principal?.employee_id, expiresAt);
    } catch {
      logError('Principal credentials resend failed', new Error('Configured mailer could not deliver Principal credentials.'));
      return res.status(502).json({
        code: 'EMAIL_DELIVERY_FAILED',
        error: 'Email delivery failed. The Principal password was not changed; try again later.',
      });
    }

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
        details: { role: 'PRINCIPAL' },
      });
      return true;
    });
    if (updated) {
      resetLoginLimiter(existing.email);
      req.app.get('io')?.to(`user_${existing.user_id}`).disconnectSockets(true);
    }
    return res.json({
      email: existing.email,
      temporary_password: password,
      temporary_password_expires_at: expiresAt,
      email_delivery: { sent: true, retry_available: false },
    });
  } catch (error) {
    return sendAccountError(res, error, 'Resend Principal credentials error:');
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
          principal: { select: { employee_id: true } },
          vp_academic: { select: { employee_id: true } },
          vp_administration: { select: { employee_id: true } },
          department_head: { select: { employee_id: true, department: true } },
          non_academic_staff: { select: { employee_id: true, role: true, department: true } },
        },
      });
      return { total, users };
    });

    const items = users.map((user) => {
      const { password_hash: _password_hash, ...safeUser } = user;
      return {
        ...safeUser,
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
    const { password_hash: _password_hash, login_failed_attempts: _login_failed_attempts, ...safeUser } = user;
    return res.json(safeUser);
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
      const email = (data.email || existing.email).trim().toLowerCase();
      const phone = data.phone_number === undefined ? existing.phone_number : (data.phone_number?.trim() || null);
      if (phone && !validatePhone(phone)) throw httpError(400, 'Phone must match +251[79]XXXXXXXX.');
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
      if (isActive && existing.role === 'PRINCIPAL') {
        const otherActivePrincipal = await tx.user.findFirst({
          where: { role: 'PRINCIPAL', is_active: true, user_id: { not: userId } },
          select: { user_id: true },
        });
        if (otherActivePrincipal) throw httpError(409, 'An active principal already exists.');
      }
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
    } else {
      resetLoginLimiter(user.email);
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
    resetLoginLimiter(user.email);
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

function checkDuplicatesInFile(rows) {
  const indexes = new Map();
  for (const row of rows) {
    if (!row.values) continue;
    const data = normalizeCsvRow(row.values);
    const identifiers = [
      ['email', data.email?.trim().toLowerCase()],
      ['phone', data.phone_number?.trim()],
      ['employee_id', normalizeIdentifier(data.employee_id)],
      ['student_number', normalizeIdentifier(data.student_number)],
    ];
    for (const [type, identifier] of identifiers) {
      if (!identifier) continue;
      const key = `${type}:${identifier}`;
      const matched = indexes.get(key) || [];
      matched.push(row.rowNumber);
      indexes.set(key, matched);
    }
  }
  const duplicateRows = new Map();
  for (const [key, rowNumbers] of indexes) {
    if (rowNumbers.length < 2) continue;
    for (const rowNumber of rowNumbers) {
      const errors = duplicateRows.get(rowNumber) || [];
      errors.push(`Duplicate ${key.split(':')[0]} in the uploaded file.`);
      duplicateRows.set(rowNumber, errors);
    }
  }
  return duplicateRows;
}

async function validateImportRows(parsedRows) {
  const duplicateRows = checkDuplicatesInFile(parsedRows);
  const results = [];
  for (const row of parsedRows) {
    const errors = row.error ? [row.error] : [];
    if (row.values) {
      const data = normalizeCsvRow(row.values);
      errors.push(...validateAccountInput(data));
      errors.push(...(duplicateRows.get(row.rowNumber) || []));
      if (!errors.length) {
        const conflict = await findIdentifierConflict(prisma, data);
        if (conflict) errors.push(conflict);
      }
      if (!errors.length && data.role === 'PRINCIPAL') {
        const activePrincipal = await prisma.user.findFirst({
          where: { role: 'PRINCIPAL', is_active: true },
          select: { user_id: true },
        });
        if (activePrincipal) errors.push('An active Principal already exists.');
      }
      results.push({
        rowNumber: row.rowNumber,
        fullName: [data.first_name, data.middle_name, data.last_name].filter(Boolean).join(' '),
        email: data.email,
        role: data.role,
        valid: errors.length === 0,
        errors,
      });
    } else {
      results.push({ rowNumber: row.rowNumber, fullName: '', email: '', role: '', valid: false, errors });
    }
  }
  return results;
}

async function readImportFile(req) {
  if (!req.file || !req.file.buffer) throw httpError(400, 'Upload a CSV file in the "file" field.');
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(req.file.buffer);
  } catch {
    throw httpError(400, 'CSV file must use UTF-8 encoding.');
  }
  let rows;
  try {
    rows = parseCsv(text);
  } catch (error) {
    throw httpError(400, error.message);
  }
  if (rows.length > MAX_IMPORT_ROWS) throw httpError(400, `CSV cannot contain more than ${MAX_IMPORT_ROWS} data rows.`);
  if (rows.length > 1) throw httpError(400, 'Only one Principal account can be registered at a time. Upload one data row.');
  return rows;
}

function importSummary(results) {
  return {
    rowCount: results.length,
    validCount: results.filter((row) => row.valid).length,
    invalidCount: results.filter((row) => !row.valid).length,
    rows: results,
  };
}

async function importPreview(req, res) {
  try {
    const rows = await readImportFile(req);
    return res.json(importSummary(await validateImportRows(rows)));
  } catch (error) {
    return sendAccountError(res, error, 'User import preview error:');
  }
}

async function importUsers(req, res) {
  try {
    const parsedRows = await readImportFile(req);
    const validation = await validateImportRows(parsedRows);
    const imported = [];
    const errors = validation.filter((row) => !row.valid).map((row) => ({
      rowNumber: row.rowNumber,
      errors: row.errors,
    }));

    for (const row of parsedRows) {
      const rowValidation = validation.find((item) => item.rowNumber === row.rowNumber);
      if (!rowValidation?.valid) continue;
      try {
        const password = generateTemporaryPassword();
        const result = await prisma.$transaction(
          (tx) => createUserInTransaction(tx, req, normalizeCsvRow(row.values), password),
          { isolationLevel: 'Serializable', timeout: 30000 },
        );
        imported.push({
          rowNumber: row.rowNumber,
          user_id: result.user_id,
          email: result.email,
          temporary_password: result.temporaryPassword,
          temporary_password_expires_at: result.temporaryPasswordExpiresAt,
          email_delivery: { sent: false, retry_available: true },
        });
        const created = imported[imported.length - 1];
        try {
          await sendCredentialsEmail(
            result.email,
            result.full_name,
            result.temporaryPassword,
            'PRINCIPAL',
            result.profile?.employee_id,
            result.temporaryPasswordExpiresAt,
          );
          created.email_delivery = { sent: true, retry_available: false };
        } catch {
          logError('Principal import credentials email failed', new Error('Configured mailer could not deliver Principal credentials.'));
          created.email_delivery.error = 'Email delivery failed. Use the resend credentials action to try again.';
        }
      } catch (error) {
        errors.push({ rowNumber: row.rowNumber, errors: [error.status ? error.message : 'Account could not be created.'] });
        if (!error.status && error.code !== 'P2002') logError('User import row error:', error);
      }
    }
    return res.status(201).json({ importedCount: imported.length, imported, errors });
  } catch (error) {
    return sendAccountError(res, error, 'User import error:');
  }
}

function getImportTemplate(req, res) {
  res.type('text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="user-import-template.csv"');
  return res.send(csvTemplate());
}

module.exports = {
  createUser,
  resendCredentials,
  getUsers,
  getUserById,
  updateUser,
  toggleUserStatus,
  unlockUser,
  deleteUser,
  assertAdminRemains,
  validateAccountInput,
  checkDuplicatesInFile,
  getImportTemplate,
  importPreview,
  importUsers,
};
