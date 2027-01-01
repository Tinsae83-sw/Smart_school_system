const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { sendClassAssignedEmail, sendAdmissionStatusEmail, isEmailConfigured } = require('../config/mailer');
const { logError } = require('../utils/safeLog');
const { emitNewNotifications } = require('../utils/notificationEvents');
const { writeAuditLog } = require('../utils/auditLog');
const { clearanceForStudent, transferOutOfSchool } = require('../services/studentTransferService');
const { generateOfficialTranscript, revokeTranscript, verifyTranscriptBySerial } = require('../services/officialTranscriptService');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone, validateEmail } = require('../middleware/validators');
const { assignStudentToClass, enrollApprovedStudent, unassignStudent } = require('../services/studentEnrollmentService');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../utils/accountIdentity');
const { domainCanReceiveMail, DOMAIN_REJECT_MESSAGE } = require('../utils/emailDomainCheck');
const { matchesSignature } = require('../utils/uploadSecurity');
const {
  sendAndRecordCredentials,
  encryptTemporaryPassword,
  decryptTemporaryPassword,
  isTemporaryPasswordExpired,
  getDeliverySummaryForUser,
  revealTemporaryPassword,
  sendAndRecordAdmissionApprovalEmail,
} = require('../services/credentialDeliveryService');

const MIN_PHOTO_DIM = 150;
const MAX_PHOTO_DIM = 6000;

function readImageDimensions(filePath, mimetype) {
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch {
    return null;
  }
  if (mimetype === 'image/png' && buf.length >= 24) {
    // PNG IHDR chunk starts at byte 16 (width uint32 BE, height uint32 BE)
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (mimetype === 'image/jpeg' && buf.length >= 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xFF) break;
      const marker = buf[offset + 1];
      offset += 2;
      if (marker === 0xD8 || marker === 0xD9) continue;
      if (offset + 2 > buf.length) break;
      const length = buf.readUInt16BE(offset);
      if (length < 2 || offset + length > buf.length) break;
      if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) || (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
        if (offset + 7 > buf.length) break;
        return { height: buf.readUInt16BE(offset + 3), width: buf.readUInt16BE(offset + 5) };
      }
      offset += length;
    }
  }
  return null;
}
const {
  lookupReturningStudent,
  reviewPromotionRequest,
  sanitizePromotionSnapshot,
  submitPromotionRequest
} = require('../services/studentPromotionService');
const {
  normalizeComparableName,
  isValidEmergencyContactNamePart,
  isForbiddenPreviousSchoolName,
  isAtLeastAgeOnDate
} = require('../utils/registrationRules');
const { notifyDecision, notifySubmission } = require('../utils/communicationNotifications');

const ADMISSION_ROLES = ['PRINCIPAL', 'REGISTRAR'];
const APPROVER_ROLES = ['PRINCIPAL'];
const DOCUMENT_ROLES = ['PRINCIPAL', 'VP_ADMINISTRATION', 'REGISTRAR'];
const ADMISSION_TYPES = ['NEW_ADMISSION', 'TRANSFER'];
const TRANSFER_GRADE_9_MESSAGE = 'Grade 9 is only available for New Admission. Please choose New Admission instead of Transfer.';
const STORED_ADMISSION_TYPES = ['NEW_ADMISSION', 'TRANSFER', 'RETURNING'];
const DOCUMENT_TYPES = [
  'BIRTH_CERTIFICATE',
  'PREVIOUS_CERTIFICATE',
  'TRANSCRIPT',
  'TRANSFER_CERTIFICATE',
  'OTHER'
];
const ALLOWED_UPLOAD_TYPES = ['BIRTH_CERTIFICATE', 'PREVIOUS_CERTIFICATE', 'TRANSCRIPT', 'TRANSFER_CERTIFICATE', 'OTHER'];
const MAX_DOCUMENT_FILE_SIZE = 15 * 1024 * 1024;
const MAX_PHOTO_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png'
]);
const ALLOWED_EXT = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

const privateDocsDir = path.join(__dirname, '../../private-documents');
if (!fs.existsSync(privateDocsDir)) {
  fs.mkdirSync(privateDocsDir, { recursive: true });
}

async function notifyAdmissionRoles(req, roles, title, content, applicationId) {
  try {
    const recipients = await prisma.user.findMany({
      where: { role: { in: roles }, is_active: true },
      select: { user_id: true },
    });
    if (recipients.length === 0) return;

    await Promise.all(recipients.map(({ user_id }) =>
      roles.includes('PRINCIPAL')
        ? notifySubmission({
            recipientId: user_id,
            actorId: req.user?.user_id,
            event: 'ADMISSION_SUBMITTED',
            title,
            content,
            linkPath: `/principal/admissions?application=${applicationId}`,
            recordId: applicationId,
          })
        : notifyDecision({
            recipientId: user_id,
            actorId: req.user?.user_id,
            event: 'ADMISSION_DECISION',
            title,
            content,
            linkPath: `/registeral/applications?application=${applicationId}`,
            recordId: applicationId,
          })
    ));
  } catch (error) {
    logError('Admission notification delivery failed:', error);
  }
}

function isAdmissionAdmin(req) {
  return ADMISSION_ROLES.includes(req.user?.role);
}

function canVerifyDocuments(req) {
  return req.user?.role === 'PRINCIPAL';
}

function canManageDocumentReview(req) {
  return DOCUMENT_ROLES.includes(req.user?.role);
}

async function getRegistrationWindowStatus() {
  const window = await prisma.registrationWindow.findFirst({
    orderBy: { window_id: 'desc' }
  });
  const now = Date.now();
  const isOpen = Boolean(
    window &&
    !window.is_closed &&
    window.opens_at.getTime() <= now &&
    now <= window.closes_at.getTime()
  );
  return {
    is_open: isOpen,
    opens_at: window?.opens_at || null,
    closes_at: window?.closes_at || null,
    is_closed: window?.is_closed || false,
    timezone: 'Africa/Addis_Ababa'
  };
}

exports.getRegistrationStatus = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    return res.json(await getRegistrationWindowStatus());
  } catch (error) {
    logError('Get admission registration status error:', error);
    return res.status(500).json({ error: 'Unable to get registration status.' });
  }
};

async function previousAcademicYear() {
  const current = await prisma.academicYear.findFirst({
    where: { is_current: true },
    select: { year_name: true, start_date: true }
  });
  if (current?.year_name) {
    const separator = current.year_name.includes('/') ? '/' : '-';
    const match = current.year_name.match(/^(\d{4})[/-](\d{4})$/);
    if (match) {
      const start = Number(match[1]) - 1;
      const end = Number(match[2]) - 1;
      return `${start}${separator}${end}`;
    }
  }
  const now = new Date();
  const start = now.getMonth() >= 8 ? now.getFullYear() - 1 : now.getFullYear() - 2;
  return `${start}-${start + 1}`;
}

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url');
}

async function uniqueApplicationNumber() {
  const year = new Date().getFullYear();
  for (let i = 0; i < 20; i++) {
    const serial = String(Math.floor(Math.random() * 90000) + 10000);
    const candidate = `APP-${year}-${serial}`;
    const exists = await prisma.admissionApplication.findUnique({
      where: { application_number: candidate },
      select: { application_id: true }
    });
    if (!exists) return candidate;
  }
  return `APP-${year}-${Date.now()}`;
}

async function uniqueStudentNumber(client = prisma) {
  const year = new Date().getFullYear();
  for (let i = 0; i < 20; i++) {
    const serial = String(Math.floor(Math.random() * 90000) + 10000);
    const candidate = `STU-${year}-${serial}`;
    const exists = await client.student.findUnique({
      where: { student_number: candidate },
      select: { student_id: true }
    });
    if (!exists) return candidate;
  }
  return `STU-${year}-${Date.now()}`;
}

/**
 * Find an existing parent user by email or phone, or create a new one.
 * Returns { parent, created, credentials }.
 */
async function findOrCreateParent(guardian, tx) {
  const email = guardian.email ? normalizeEmail(String(guardian.email)) : null;
  const phone = guardian.phone_number ? normalizeEthiopianPhone(String(guardian.phone_number)) : null;
  if (!email) {
    return { error: 'Each guardian email is required.' };
  }
  if (guardian.full_name !== undefined) {
    return { error: 'Use guardian first_name, middle_name, and last_name; full_name is read-only.' };
  }
  if (!validateSplitName(guardian)) {
    return { error: 'Guardian first_name, middle_name, and last_name are required and must be valid.' };
  }
  if (!['Father', 'Mother', 'Guardian'].includes(guardian.relationship)) {
    return { error: 'Guardian relationship must be Father, Mother, or Guardian.' };
  }
  const guardianFullName = buildFullName(guardian);
  if (email && email.length > 100) return { error: 'Guardian email is too long (max 100 characters).' };
  if (phone && phone.length > 20) return { error: 'Guardian phone number is too long (max 20 characters).' };
  if (guardian.phone_number && !phone) return { error: 'Guardian phone number must match +251[79]XXXXXXXX.' };
  if (guardianFullName.length > 152) return { error: 'Guardian name is too long.' };

  let user = null;
  if (email) {
    user = await tx.user.findUnique({ where: { email } });
  }
  if (!user && phone) {
    user = await tx.user.findFirst({
      where: { phone_number: phone, role: 'PARENT' }
    });
  }

  if (user) {
    if (user.role === 'STUDENT') {
      return { error: `A student account already exists for ${email || phone} and cannot be used as a guardian.`, statusCode: 409 };
    }
    const isStaffDualRole = user.role !== 'PARENT';
    const parent = await tx.parent.findUnique({ where: { user_id: user.user_id } });
    if (parent) {
      return {
        parent,
        created: false,
        name: user.full_name,
        linkedToExistingStaff: isStaffDualRole,
        staffUserId: user.user_id,
        staffRole: user.role,
      };
    }
    const created = await tx.parent.create({
      data: {
        user_id: user.user_id,
        relationship: guardian.relationship || 'Guardian',
        preferred_language: guardian.preferred_language || 'English',
      }
    });
    return {
      parent: created,
      created: false,
      name: user.full_name,
      linkedToExistingStaff: isStaffDualRole,
      staffUserId: user.user_id,
      staffRole: user.role,
    };
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  // User.email is required/unique; guardians without email get a placeholder
  // address that can be claimed later via profile update.
  const placeholderEmail = email || `guardian-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@pending.smartschool.local`;
  const identityConflict = await findAccountIdentityConflict(tx, {
    email: placeholderEmail,
    phone_number: phone,
  });
  if (identityConflict) return { error: identityConflict.message, statusCode: 409 };

  const newUser = await tx.user.create({
    data: {
      full_name: guardianFullName,
      first_name: normalizeNamePart(guardian.first_name),
      middle_name: normalizeNamePart(guardian.middle_name),
      last_name: normalizeNamePart(guardian.last_name),
      email: placeholderEmail,
      phone_number: phone,
      password_hash: passwordHash,
      role: 'PARENT',
      is_active: false,
      must_change_password: true,
      temporary_password_expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000)
    }
  });

  const parent = await tx.parent.create({
    data: {
      user_id: newUser.user_id,
      relationship: guardian.relationship || 'Guardian',
      preferred_language: guardian.preferred_language || 'English'
    }
  });

  return {
    parent,
    created: true,
    name: guardianFullName,
    credentials: email
      ? { email, temporaryPassword: tempPassword }
      : { phone, temporaryPassword: tempPassword, placeholderEmail }
  };
}

/**
 * POST /api/admissions/applications
 * Create a student admission application (principal/registrar only).
 */
exports.createApplication = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Only principals and registrars can create admission applications.' });
    }
    const registrationStatus = await getRegistrationWindowStatus();
    if (!registrationStatus.is_open) {
      return res.status(409).json({
        error: 'Registration is closed. A new application cannot be created until the principal opens registration.',
        code: 'REGISTRATION_CLOSED',
        registration_status: registrationStatus
      });
    }

    const {
      student,
      academic,
      guardians: rawGuardians,
      declaration_accepted,
      no_guardian_available: rawNoGuardian,
      guardian_exception_reason: rawExceptionReason,
      guardian_exception_note: rawExceptionNote,
    } = req.body || {};

    const noGuardianAvailable = rawNoGuardian === true || rawNoGuardian === 'true';
    const guardians = Array.isArray(rawGuardians) ? rawGuardians : [];
    const GUARDIAN_EXCEPTION_REASONS = ['ORPHAN', 'UNACCOMPANIED_MINOR', 'OTHER'];
    let exceptionReason = null;
    let exceptionNote = null;

    if (noGuardianAvailable) {
      if (req.user?.role !== 'REGISTRAR') {
        return res.status(403).json({ error: 'Only the Registrar can register a student without a guardian.' });
      }
      exceptionReason = typeof rawExceptionReason === 'string' ? rawExceptionReason.trim().toUpperCase() : '';
      exceptionNote = typeof rawExceptionNote === 'string' ? rawExceptionNote.trim() : '';
      if (!GUARDIAN_EXCEPTION_REASONS.includes(exceptionReason)) {
        return res.status(400).json({ error: 'Select a guardian exception reason (ORPHAN, UNACCOMPANIED_MINOR, or OTHER).' });
      }
      if (exceptionReason === 'OTHER' && exceptionNote.length < 5) {
        return res.status(400).json({ error: 'A note (at least 5 characters) is required when the reason is OTHER.' });
      }
    } else if (!student || !academic || guardians.length === 0) {
      return res.status(400).json({ error: 'student, academic, and at least one guardian are required.' });
    }
    if (!student || !academic) {
      return res.status(400).json({ error: 'student and academic details are required.' });
    }
    if (Object.prototype.hasOwnProperty.call(student, 'nationality')) {
      return res.status(400).json({ error: 'Nationality is no longer collected during registration.' });
    }
    if (student.full_name !== undefined || !validateSplitName(student) || !student.gender || !student.date_of_birth) {
      return res.status(400).json({ error: 'first_name, middle_name, last_name, gender, and date_of_birth are required and must be valid.' });
    }
    const emergencyContactFields = [
      ['emergency_contact_first_name', student.emergency_contact_first_name],
      ['emergency_contact_middle_name', student.emergency_contact_middle_name],
      ['emergency_contact_last_name', student.emergency_contact_last_name]
    ];
    for (const [field, value] of emergencyContactFields) {
      if (!isValidEmergencyContactNamePart(value)) {
        return res.status(400).json({
          error: `${field} is required and must be 2 to 50 Latin or Ethiopic letters, spaces, apostrophes, or hyphens.`
        });
      }
    }
    if (!student.student_email) {
      return res.status(400).json({ error: 'Student email is required.' });
    }
    const studentEmail = String(student.student_email).trim().toLowerCase();
    if (!validateEmail(studentEmail)) {
      return res.status(400).json({ error: 'Student email must be a valid email address.' });
    }
    const guardianEmails = (guardians || []).map(g =>
      g.email ? String(g.email).trim().toLowerCase() : ''
    );
    if (guardianEmails.some(email => !email)) {
      return res.status(400).json({ error: 'Each guardian email is required.' });
    }
    if (guardianEmails.includes(studentEmail)) {
      return res.status(400).json({ error: 'Student email must be different from guardian emails.' });
    }
    if (new Set(guardianEmails).size !== guardianEmails.length) {
      return res.status(400).json({ error: 'Guardian emails must be unique.' });
    }
    if (guardianEmails.some(email => !validateEmail(email))) {
      return res.status(400).json({ error: 'Each guardian email must be a valid email address.' });
    }
    if (!(await domainCanReceiveMail(studentEmail))) {
      return res.status(400).json({
        error: `Student email: ${DOMAIN_REJECT_MESSAGE}`,
        fieldErrors: { student_email: DOMAIN_REJECT_MESSAGE },
      });
    }
    for (let i = 0; i < guardianEmails.length; i++) {
      if (!(await domainCanReceiveMail(guardianEmails[i]))) {
        return res.status(400).json({
          error: `Guardian email (${guardianEmails[i]}): ${DOMAIN_REJECT_MESSAGE}`,
          fieldErrors: { [`guardian_${i}_email`]: DOMAIN_REJECT_MESSAGE },
        });
      }
    }
    for (const [label, rawPhone] of [['Student phone', student.student_phone], ['Emergency contact phone', student.emergency_contact_phone]]) {
      if (rawPhone && !validatePhone(String(rawPhone).trim())) {
        return res.status(400).json({ error: `${label} must match +251[79]XXXXXXXX.` });
      }
    }
    const [studentEmailOwner, ...guardianEmailChecks] = await Promise.all([
      prisma.user.findUnique({ where: { email: studentEmail }, select: { user_id: true } }),
      ...guardianEmails.map(email =>
        prisma.user.findUnique({ where: { email }, select: { user_id: true, role: true } })
      )
    ]);
    if (studentEmailOwner) {
      return res.status(409).json({ error: 'Student email is already registered.' });
    }
    if (guardianEmailChecks.some(owner => owner && owner.role === 'STUDENT')) {
      return res.status(409).json({ error: 'A student account email cannot be used as a guardian email.' });
    }
    if (!ADMISSION_TYPES.includes(academic.admission_type)) {
      return res.status(400).json({ error: 'Invalid admission_type.' });
    }
    if (declaration_accepted !== true) {
      return res.status(400).json({ error: 'The declaration must be accepted.' });
    }

    // The approved application is enrolled later through the shared enrollment
    // service. Draft creation intentionally does not reserve class capacity.
    let schoolClass = null;
    let targetGradeLevel;
    if (academic.current_class_id) {
      schoolClass = await prisma.schoolClass.findUnique({
        where: { class_id: Number(academic.current_class_id) }
      });
      if (!schoolClass) {
        return res.status(400).json({ error: 'The selected class does not exist.' });
      }
      targetGradeLevel = Number(schoolClass.grade_level);
      if (academic.admission_type === 'NEW_ADMISSION' && targetGradeLevel !== 9) {
        return res.status(400).json({
          error: 'New Admission is only available for Grade 9. Use Transfer for a new student joining a higher grade, or Returning-student registration for an existing student moving up.'
        });
      }
      if (academic.admission_type === 'TRANSFER' && targetGradeLevel === 9) {
        return res.status(400).json({ error: TRANSFER_GRADE_9_MESSAGE });
      }
      if (academic.admission_type === 'TRANSFER' && ![10, 11, 12].includes(targetGradeLevel)) {
        return res.status(400).json({ error: 'Transfer applications are only available for Grades 10, 11, and 12.' });
      }
      schoolClass = null;
    } else if (academic.grade_level) {
      targetGradeLevel = parseInt(academic.grade_level, 10);
      if (![9, 10, 11, 12].includes(targetGradeLevel)) {
        return res.status(400).json({ error: 'grade_level must be 9, 10, 11, or 12.' });
      }
      if (academic.admission_type === 'TRANSFER' && targetGradeLevel === 9) {
        return res.status(400).json({ error: TRANSFER_GRADE_9_MESSAGE });
      }
      if (academic.admission_type === 'NEW_ADMISSION' && targetGradeLevel !== 9) {
        return res.status(400).json({
          error: 'New Admission is only available for Grade 9. Use Transfer for a new student joining a higher grade, or Returning-student registration for an existing student moving up.'
        });
      }
    } else {
      return res.status(400).json({ error: 'Provide either current_class_id or grade_level.' });
    }
    const hasStream = academic.stream !== undefined && academic.stream !== null && String(academic.stream).trim() !== '';
    if (targetGradeLevel === 11) {
      if (!hasStream || !['NATURAL_SCIENCE', 'SOCIAL_SCIENCE'].includes(String(academic.stream).trim().toUpperCase())) {
        return res.status(400).json({ error: 'stream must be NATURAL_SCIENCE or SOCIAL_SCIENCE for grade 11.' });
      }
    } else if (hasStream) {
      return res.status(400).json({ error: 'Stream can only be chosen when entering grade 11.' });
    }
    if (declaration_accepted !== true) {
      return res.status(400).json({ error: 'The declaration must be accepted.' });
    }
    if (!guardians.every(g => g && g.first_name && g.middle_name && g.last_name && g.relationship)) {
      return res.status(400).json({ error: 'Each guardian requires first_name, middle_name, last_name, and relationship.' });
    }
    const normalizedStudentName = normalizeComparableName(buildFullName(student));
    if (guardians.some((guardian) => normalizeComparableName(buildFullName(guardian)) === normalizedStudentName)) {
      return res.status(400).json({ error: 'Student full name must be different from every guardian full name.' });
    }
    if (academic.admission_type === 'TRANSFER' && !academic.previous_school_name) {
      return res.status(400).json({ error: 'Transfer students require a previous school name.' });
    }
    if (academic.admission_type === 'TRANSFER' && isForbiddenPreviousSchoolName(academic.previous_school_name)) {
      return res.status(400).json({ error: 'Yekatit 25/67 is not a valid previous school.' });
    }
    const previousYear = await previousAcademicYear();

    const dob = new Date(student.date_of_birth);
    if (isNaN(dob.getTime())) {
      return res.status(400).json({ error: 'Invalid date_of_birth.' });
    }
    if (!isAtLeastAgeOnDate(dob, new Date(), 14)) {
      return res.status(400).json({ error: 'Student must be at least 14 years old on the registration date.' });
    }

    // Enforce schema column lengths (VarChar limits) with clear errors
    const studentFieldLimits = {
      student_phone: 20, emergency_contact_phone: 20, student_email: 150,
      first_name: 100, middle_name: 100, last_name: 100,
      place_of_birth: 100, religion: 50, photo_url: 500
    };
    for (const [field, max] of Object.entries(studentFieldLimits)) {
      if (student[field] != null && String(student[field]).length > max) {
        return res.status(400).json({ error: `${field} is too long (max ${max} characters).` });
      }
    }

    const gender = String(student.gender).toUpperCase();
    if (!['MALE', 'FEMALE'].includes(gender)) {
      return res.status(400).json({ error: 'gender must be MALE or FEMALE.' });
    }

    const studentPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(studentPassword, 10);
    const fullName = buildFullName(student);
    const emergencyContactName = emergencyContactFields
      .map(([, value]) => normalizeNamePart(value))
      .join(' ');

    const emailBase = normalizeEmail(String(student.student_email));
    const studentPhone = student.student_phone ? normalizeEthiopianPhone(String(student.student_phone)) : null;
    if (student.student_phone && !studentPhone) {
      return res.status(400).json({ error: 'Student phone number must match +251[79]XXXXXXXX.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const identityConflict = await findAccountIdentityConflict(tx, {
        email: emailBase,
        phone_number: studentPhone,
      });
      if (identityConflict) {
        throw Object.assign(new Error(identityConflict.message), { statusCode: 409 });
      }
      const applicationNumber = await uniqueApplicationNumber();

      const user = await tx.user.create({
        data: {
          full_name: fullName,
          first_name: normalizeNamePart(student.first_name),
          middle_name: normalizeNamePart(student.middle_name),
          last_name: normalizeNamePart(student.last_name),
          email: emailBase,
          phone_number: studentPhone,
          password_hash: passwordHash,
          role: 'STUDENT',
          is_active: false, // activated only after admission approval
          must_change_password: true,
          temporary_password_expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000)
        }
      });

      const studentRecord = await tx.student.create({
        data: {
          user_id: user.user_id,
          student_number: null,
          enrollment_date: new Date(),
          current_class_id: null,
          grade_level: academic.grade_level ? Number(academic.grade_level) : null,
          date_of_birth: dob,
          gender,
          religion: student.religion || null,
          home_address: student.home_address || null,
          emergency_contact_name: emergencyContactName.length <= 100 ? emergencyContactName : null,
          emergency_contact_first_name: normalizeNamePart(student.emergency_contact_first_name),
          emergency_contact_middle_name: normalizeNamePart(student.emergency_contact_middle_name),
          emergency_contact_last_name: normalizeNamePart(student.emergency_contact_last_name),
          emergency_contact_phone: student.emergency_contact_phone || null,
          first_name: normalizeNamePart(student.first_name),
          middle_name: normalizeNamePart(student.middle_name),
          last_name: normalizeNamePart(student.last_name),
          place_of_birth: student.place_of_birth || null,
          photo_url: student.photo_url || null,
          student_phone: studentPhone,
          student_email: student.student_email || null
        }
      });

      const parentResults = [];
      for (const [index, guardian] of guardians.entries()) {
        const found = await findOrCreateParent(guardian, tx);
        if (found.error) throw Object.assign(new Error(found.error), { statusCode: found.statusCode || 400 });
        await tx.studentParent.upsert({
          where: {
            student_id_parent_id: {
              student_id: studentRecord.student_id,
              parent_id: found.parent.parent_id
            }
          },
          update: { relationship: guardian.relationship, is_primary_contact: index === 0 },
          create: {
            student_id: studentRecord.student_id,
            parent_id: found.parent.parent_id,
            relationship: guardian.relationship,
            is_primary_contact: index === 0
          }
        });
        parentResults.push(found);
        if (found.linkedToExistingStaff) {
          await writeAuditLog({
            client: tx,
            req,
            action: 'STAFF_PARENT_PROFILE_LINKED',
            targetType: 'PARENT',
            targetId: String(found.parent.parent_id),
            details: {
              staff_user_id: found.staffUserId,
              staff_role: found.staffRole,
              student_id: studentRecord.student_id,
              relationship: guardian.relationship,
            },
          });
        }
      }

      const application = await tx.admissionApplication.create({
        data: {
          student_id: studentRecord.student_id,
          application_number: applicationNumber,
          admission_type: academic.admission_type,
          status: 'INCOMPLETE',
          previous_school_name: academic.previous_school_name || null,
          previous_grade: academic.previous_grade || null,
          previous_academic_year: previousYear,
          transfer_date: academic.transfer_date ? new Date(academic.transfer_date) : null,
          declaration_accepted: true,
          no_guardian_available: noGuardianAvailable,
          guardian_exception_reason: exceptionReason,
          guardian_exception_note: exceptionNote,
        }
      });

      if (noGuardianAvailable) {
        await writeAuditLog({
          client: tx,
          req,
          action: 'GUARDIAN_EXCEPTION_SUBMITTED',
          targetType: 'ADMISSION_APPLICATION',
          targetId: String(application.application_id),
          details: {
            student_id: studentRecord.student_id,
            reason: exceptionReason,
            note: exceptionNote,
          },
        });
      }

      if (Array.isArray(academic.records) && academic.records.length > 0) {
        await tx.studentAcademicRecord.createMany({
          data: academic.records.map(r => ({
            student_id: studentRecord.student_id,
            application_id: application.application_id,
            school_name: String(r.school_name || ''),
            grade: String(r.grade || ''),
            academic_year: String(r.academic_year || '')
          }))
        });
      }

      return { user, studentRecord, application, parentResults };
    }, { isolationLevel: 'Serializable', timeout: 15000 });

    res.status(201).json({
      success: true,
      message: 'Admission draft created. Upload the required documents, then submit for review.',
      data: {
        application_id: result.application.application_id,
        application_number: result.application.application_number,
        student_id: result.studentRecord.student_id,
        student_number: result.studentRecord.student_number,
        status: result.application.status,
        previous_academic_year: previousYear
      }
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    if (error.code === 'P2034') {
      return res.status(409).json({ error: 'Admission data changed during registration. Please retry.' });
    }
    if (error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target) ? error.meta.target.join(', ') : error.meta?.target;
      if (target && String(target).includes('email')) {
        return res.status(409).json({ error: 'That email address is already registered to another account. Use a different student or guardian email.' });
      }
      return res.status(409).json({ error: 'A record with those unique details already exists.' });
    }
    logError('Create admission application error:', error);
    res.status(500).json({ error: 'Unable to create the admission application.' });
  }
};

/**
 * GET /api/admissions/applications?status=&admission_type=&search=&page=
 */
exports.listApplications = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const { status, admission_type, search, page = '1', limit = '20' } = req.query;
    const where = {};
    if (status) where.status = status;
    if (admission_type) where.admission_type = admission_type;
    if (search) {
      where.OR = [
        { application_number: { contains: String(search), mode: 'insensitive' } },
        { student: { first_name: { contains: String(search), mode: 'insensitive' } } },
        { student: { last_name: { contains: String(search), mode: 'insensitive' } } },
        { student: { user: { email: { contains: String(search), mode: 'insensitive' } } } }
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const [total, applications] = await Promise.all([
      prisma.admissionApplication.count({ where }),
      prisma.admissionApplication.findMany({
        where,
        include: {
          student: {
            include: {
              user: { select: { full_name: true, email: true } },
              current_class: { select: { class_name: true, academic_year: true } },
              student_parents: {
                include: {
                  parent: { include: { user: { select: { full_name: true, email: true, phone_number: true } } } }
                }
              }
            }
          },
          _count: { select: { documents: true } }
        },
        orderBy: { submitted_at: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize
      })
    ]);

    res.json({
      success: true,
      data: applications.map(a => ({
        application_id: a.application_id,
        application_number: a.application_number,
        status: a.status,
        admission_type: a.admission_type,
        submitted_at: a.submitted_at,
        student: a.student ? {
          student_id: a.student.student_id,
          student_number: a.status === 'ACTIVE' ? a.student.student_number : null,
          full_name: a.student.user?.full_name,
          email: a.student.user?.email,
          class_name: a.student.current_class?.class_name,
          academic_year: a.student.current_class?.academic_year
        } : null,
        primary_parent: a.student?.student_parents?.find(sp => sp.is_primary_contact)?.parent?.user || null,
        document_count: a._count.documents
      })),
      pagination: { page: pageNum, limit: pageSize, total, totalPages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    logError('List applications error:', error);
    res.status(500).json({ error: 'Unable to fetch applications.' });
  }
};

exports.getPendingAdmissionCount = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    const count = await prisma.admissionApplication.count({
      where: { status: 'PENDING_APPROVAL' },
    });
    return res.json({ success: true, pending_count: count, data: { pending_count: count } });
  } catch (error) {
    logError('Pending admission count error:', error);
    return res.status(500).json({ error: 'Unable to get pending admission count.' });
  }
};

/**
 * GET /api/admissions/applications/:id
 */
exports.getApplication = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: parseInt(req.params.id, 10) },
      include: {
        student: {
          include: {
            user: {
              select: {
                user_id: true, full_name: true, email: true, phone_number: true,
                is_active: true, role: true, created_at: true
              }
            },
            current_class: true,
            student_parents: {
              include: {
                parent: {
                  include: {
                    user: {
                      select: { user_id: true, full_name: true, email: true, phone_number: true, is_active: true }
                    }
                  }
                }
              }
            },
            student_documents: { orderBy: { created_at: 'desc' } },
            academic_records: true
          }
        },
        documents: { orderBy: { created_at: 'desc' } }
      }
    });

    if (!application) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const timeline = await prisma.auditLog.findMany({
      where: {
        target_type: 'ADMISSION_APPLICATION',
        target_id: String(application.application_id),
      },
      include: { user: { select: { user_id: true, full_name: true, role: true } } },
      orderBy: { timestamp: 'asc' },
      take: 100,
    });

    res.json({
      success: true,
      data: {
        ...application,
        student: application.student ? {
          ...application.student,
          student_number: application.status === 'ACTIVE' ? application.student.student_number : null,
        } : application.student,
        existing_number_issued_too_early:
          application.status !== 'ACTIVE' && Boolean(application.student?.student_number),
        timeline: timeline.map((entry) => ({
          log_id: entry.log_id,
          action: entry.action,
          at: entry.timestamp,
          actor: entry.user ? {
            user_id: entry.user.user_id,
            full_name: entry.user.full_name,
            role: entry.user.role,
          } : null,
          details: entry.details,
        })),
      },
    });
  } catch (error) {
    logError('Get application error:', error);
    res.status(500).json({ error: 'Unable to fetch the application.' });
  }
};

/**
 * POST /api/admissions/applications/:id/documents
 * Multipart upload: file + document_type (+ academic_year for transcripts)
 */
exports.uploadDocument = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const applicationId = parseInt(req.params.id, 10);
    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: { student: { select: { student_id: true } } }
    });
    if (!application) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    if (!['INCOMPLETE'].includes(application.status)) {
      return res.status(400).json({ error: 'Documents can only be uploaded or replaced for INCOMPLETE applications.' });
    }

    const documentType = String(req.body.document_type || '').toUpperCase();
    if (!ALLOWED_UPLOAD_TYPES.includes(documentType)) {
      return res.status(400).json({ error: `document_type must be one of: ${ALLOWED_UPLOAD_TYPES.join(', ')}` });
    }
    if (documentType === 'TRANSCRIPT') {
      const academicYear = String(req.body.academic_year || '').trim();
      if (!application.previous_academic_year ||
          academicYear !== application.previous_academic_year) {
        return res.status(400).json({
          error: `Transcript must be for the previous academic year (${application.previous_academic_year || 'not available'}).`
        });
      }
    }
    if (!req.file) {
      return res.status(400).json({ error: 'A file is required.' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const mimeOk = ALLOWED_MIME.has(req.file.mimetype);
    const extOk = ALLOWED_EXT.has(ext);
    if (!mimeOk || !extOk) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Only PDF, JPG, JPEG, and PNG files are allowed.' });
    }
    if (req.file.size >= MAX_DOCUMENT_FILE_SIZE) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'File must be smaller than 15 MB.' });
    }

    // Move from multer temp dir into private storage with a generated name
    const safeName = `${documentType.toLowerCase()}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const destPath = path.join(privateDocsDir, safeName);
    fs.renameSync(req.file.path, destPath);

    const document = await prisma.studentDocument.create({
      data: {
        student_id: application.student_id,
        application_id: application.application_id,
        document_type: documentType,
        file_name: req.file.originalname,
        storage_key: safeName,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
        verification_status: 'PENDING'
      }
    });

    res.status(201).json({ success: true, data: document });
  } catch (error) {
    logError('Upload document error:', error);
    res.status(500).json({ error: 'Unable to upload the document.' });
  }
};

/**
 * POST /api/admissions/applications/:id/photo
 * Multipart upload: file (student photo). Sets student.photo_url.
 */
exports.uploadStudentPhoto = async (req, res) => {
  try {
    const isAdminOverrideRole = req.user?.role === 'ADMIN';
    if (!isAdmissionAdmin(req) && !isAdminOverrideRole) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const applicationId = parseInt(req.params.id, 10);
    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: { student: { select: { student_id: true, photo_url: true } } }
    });
    if (!application) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ error: 'Application not found.' });
    }
    const isApproved = application.status === 'ACTIVE';
    if (isApproved && !isAdminOverrideRole) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(403).json({
        code: 'PHOTO_LOCKED',
        error: 'Student photo is permanently locked after approval. Only a System Administrator can replace it for corrections.',
      });
    }
    const overrideReason = String(req.body?.reason || '').trim();
    if (isApproved && isAdminOverrideRole && overrideReason.length < 5) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'A reason (at least 5 characters) is required for an Admin photo override.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'A photo file is required.' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const mimeOk = ['image/jpeg', 'image/png'].includes(req.file.mimetype);
    const extOk = ['.jpg', '.jpeg', '.png'].includes(ext);
    if (!mimeOk || !extOk) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Only real JPG or PNG images are allowed.' });
    }
    if (req.file.size >= MAX_PHOTO_FILE_SIZE) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Photo must be smaller than 5 MB.' });
    }
    const head = Buffer.alloc(16);
    const fd = fs.openSync(req.file.path, 'r');
    try {
      fs.readSync(fd, head, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!matchesSignature(head, req.file.mimetype)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'File content does not match a real JPG or PNG image.' });
    }
    const dims = readImageDimensions(req.file.path, req.file.mimetype);
    if (!dims || dims.width < MIN_PHOTO_DIM || dims.height < MIN_PHOTO_DIM || dims.width > MAX_PHOTO_DIM || dims.height > MAX_PHOTO_DIM) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: `Photo dimensions must be between ${MIN_PHOTO_DIM}×${MIN_PHOTO_DIM} and ${MAX_PHOTO_DIM}×${MAX_PHOTO_DIM} pixels.`,
      });
    }

    const previousPhotoUrl = application.student.photo_url || null;
    const photoUrl = `/uploads/photos/${req.file.filename}`;
    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { student_id: application.student.student_id },
        data: { photo_url: photoUrl }
      });
      if (isApproved && isAdminOverrideRole) {
        await writeAuditLog({
          client: tx,
          req,
          action: 'STUDENT_PHOTO_ADMIN_OVERRIDE',
          targetType: 'ADMISSION_APPLICATION',
          targetId: String(applicationId),
          details: {
            student_id: application.student.student_id,
            previous_photo_url: previousPhotoUrl,
            new_photo_url: photoUrl,
            reason: overrideReason,
          },
        });
      }
    });

    res.json({ success: true, data: { photo_url: photoUrl, locked: isApproved } });
  } catch (error) {
    if (req.file?.path) fs.unlink(req.file.path, () => {});
    logError('Upload student photo error:', error);
    res.status(500).json({ error: 'Unable to upload the student photo.' });
  }
};

/**
 * GET /api/admissions/applications/:id/documents
 */
exports.listApplicationDocuments = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const documents = await prisma.studentDocument.findMany({
      where: { application_id: parseInt(req.params.id, 10) },
      orderBy: { created_at: 'desc' }
    });
    res.json({ success: true, data: documents });
  } catch (error) {
    logError('List documents error:', error);
    res.status(500).json({ error: 'Unable to fetch documents.' });
  }
};

/**
 * GET /api/admissions/documents/:documentId/download
 * Authenticated download; authorized admission staff, linked parents, and the student.
 */
exports.downloadDocument = async (req, res) => {
  try {
    const document = await prisma.studentDocument.findUnique({
      where: { document_id: parseInt(req.params.documentId, 10) },
      include: {
        student: {
          select: {
            user_id: true,
            student_parents: { select: { parent: { select: { user_id: true } } } }
          }
        }
      }
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    const role = req.user?.role;
    const userId = req.user?.user_id;
    const isAdmin = ADMISSION_ROLES.includes(role) || DOCUMENT_ROLES.includes(role);
    const isOwnStudent = role === 'STUDENT' && document.student?.user_id === userId;
    const isLinkedParent = role === 'PARENT' &&
      document.student?.student_parents?.some(sp => sp.parent?.user_id === userId);

    if (!isAdmin && !isOwnStudent && !isLinkedParent) {
      return res.status(403).json({ error: 'You are not authorized to access this document.' });
    }

    const filePath = path.join(privateDocsDir, path.basename(document.storage_key));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File is missing from storage.' });
    }

    res.setHeader('Content-Type', document.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${document.file_name.replace(/"/g, '')}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    logError('Download document error:', error);
    res.status(500).json({ error: 'Unable to download the document.' });
  }
};

async function setDocumentVerification(req, res, status) {
  try {
    const authorized = status === 'VERIFIED'
      ? canVerifyDocuments(req)
      : canManageDocumentReview(req);
    if (!authorized) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const documentId = parseInt(req.params.documentId, 10);
    const { comment } = req.body || {};

    if ((status === 'REJECTED' || status === 'CORRECTION_REQUIRED') && !comment) {
      return res.status(400).json({ error: 'A comment/reason is required.' });
    }

    const document = await prisma.$transaction(async (tx) => {
      const updated = await tx.studentDocument.update({
        where: { document_id: documentId },
        data: {
          verification_status: status,
          verification_comment: comment || null,
          verified_by: req.user.user_id,
          verified_at: new Date()
        }
      });
      await writeAuditLog({
        client: tx,
        req,
        action: `ADMISSION_DOCUMENT_${status}`,
        targetType: 'ADMISSION_APPLICATION',
        targetId: String(updated.application_id),
        details: { document_id: documentId, document_type: updated.document_type, comment: comment || null },
      });
      if (updated.application_id) {
        const application = await tx.admissionApplication.findUnique({
          where: { application_id: updated.application_id },
          include: {
            student: {
              select: {
                user_id: true,
                student_parents: {
                  select: { parent: { select: { user_id: true } } },
                },
              },
            },
          },
        });
        const recipients = new Set([
          application?.student?.user_id,
          ...(application?.student?.student_parents || []).map((relation) => relation.parent?.user_id),
        ].filter(Number.isInteger));
        // Direct notification dispatch occurs outside the transaction in setDocumentVerification.
        updated._notificationRecipients = [...recipients];
      }
      return updated;
    });

    for (const recipientId of document._notificationRecipients || []) {
      await notifyDecision({
        recipientId,
        actorId: req.user?.user_id,
        event: `ADMISSION_DOCUMENT_${status}`,
        title: status === 'VERIFIED' ? 'Admission document verified' : 'Admission document needs attention',
        content: `${document.document_type.replace(/_/g, ' ')} was ${status === 'VERIFIED' ? 'verified' : 'returned for correction'}.${comment ? ` Comment: ${comment}` : ''}`,
        linkPath: `/student/admissions?document=${document.document_id}`,
        recordId: document.document_id,
      });
    }

    res.json({ success: true, data: document });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Document not found.' });
    }
    logError('Document verification error:', error);
    res.status(500).json({ error: 'Unable to update document verification.' });
  }
}

exports.verifyDocument = (req, res) => setDocumentVerification(req, res, 'VERIFIED');
exports.rejectDocument = (req, res) => setDocumentVerification(req, res, 'REJECTED');
exports.requestDocumentCorrection = (req, res) => setDocumentVerification(req, res, 'CORRECTION_REQUIRED');

/**
 * PATCH /api/admissions/applications/:id/submit
 * Submits an INCOMPLETE draft after required documents are present.
 */
exports.submitApplication = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const applicationId = parseInt(req.params.id, 10);
    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        documents: true,
        student: {
          include: {
            user: true,
            student_parents: { include: { parent: { include: { user: true } } } }
          }
        }
      }
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    if (application.status !== 'INCOMPLETE') {
      return res.status(409).json({
        error: application.status === 'PENDING_APPROVAL'
          ? 'Application is already submitted and pending approval.'
          : `Only INCOMPLETE applications can be submitted (current status: ${application.status}).`
      });
    }

    const types = new Set(application.documents.map(d => d.document_type));
    const missing = [];
    if (!application.student?.photo_url && ['NEW_ADMISSION', 'TRANSFER'].includes(application.admission_type)) {
      missing.push('Student photo');
    }
    if (!types.has('BIRTH_CERTIFICATE')) missing.push('Birth certificate');
    if (!types.has('TRANSCRIPT')) missing.push('Last year transcript');
    if (application.admission_type === 'TRANSFER') {
      if (!types.has('TRANSFER_CERTIFICATE')) missing.push('Transfer certificate');
      if (!types.has('PREVIOUS_CERTIFICATE')) missing.push('Previous academic certificate');
    }
    if (missing.length > 0) {
      return res.status(400).json({
        error: `Cannot submit: required documents are missing: ${missing.join(', ')}.`,
        missing
      });
    }

    const previousYear = await previousAcademicYear();
    const transcript = application.documents.find(d => d.document_type === 'TRANSCRIPT');
    // Upload already enforced academic_year === application.previous_academic_year;
    // StudentDocument has no academic_year column, so verify via the application.
    if (!transcript || application.previous_academic_year !== previousYear) {
      return res.status(400).json({
        error: `Application previous academic year (${application.previous_academic_year}) does not match the current previous academic year (${previousYear}).`,
        previous_academic_year: previousYear
      });
    }

    const studentPassword = generateTempPassword();
    const studentPasswordHash = await bcrypt.hash(studentPassword, 10);
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const parentCredentials = [];

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { user_id: application.student.user_id },
        data: {
          password_hash: studentPasswordHash,
          temporary_password_encrypted: encryptTemporaryPassword(studentPassword),
          must_change_password: true,
          temporary_password_expires_at: expiresAt
        }
      });

      for (const relation of application.student.student_parents) {
        const parentUser = relation.parent.user;
        const isNewDraftParent = parentUser.must_change_password &&
          parentUser.temporary_password_expires_at &&
          parentUser.temporary_password_expires_at.getTime() > Date.now();
        if (!isNewDraftParent) continue;
        const parentPassword = generateTempPassword();
        const parentPasswordHash = await bcrypt.hash(parentPassword, 10);
        await tx.user.update({
          where: { user_id: parentUser.user_id },
          data: {
            password_hash: parentPasswordHash,
            temporary_password_encrypted: encryptTemporaryPassword(parentPassword),
            must_change_password: true,
            temporary_password_expires_at: expiresAt
          }
        });
        parentCredentials.push({
          user_id: parentUser.user_id,
          email: parentUser.email,
          full_name: parentUser.full_name,
          password: parentPassword
        });
      }

      await tx.admissionApplication.update({
        where: { application_id: applicationId },
        data: {
          status: 'PENDING_APPROVAL',
          previous_academic_year: previousYear,
          rejection_reason: null
        }
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'ADMISSION_SUBMITTED',
        targetType: 'ADMISSION_APPLICATION',
        targetId: String(applicationId),
        details: { student_id: application.student_id, admission_type: application.admission_type },
      });
    }, { timeout: 15000 });

    const credentialDelivery = [];
    credentialDelivery.push(await sendAndRecordCredentials({
      userId: application.student.user_id,
      role: 'STUDENT',
      email: application.student.user.email,
      fullName: application.student.user.full_name,
      password: studentPassword,
      attemptedBy: req.user?.user_id || null,
    }));
    for (const credential of parentCredentials) {
      credentialDelivery.push(await sendAndRecordCredentials({
        userId: credential.user_id,
        role: 'PARENT',
        email: credential.email,
        fullName: credential.full_name,
        password: credential.password,
        attemptedBy: req.user?.user_id || null,
      }));
    }

    await notifyAdmissionRoles(
      req,
      ['PRINCIPAL'],
      'Admission application awaiting approval',
      `${application.student.user.full_name}'s application is ready for principal review.`,
      applicationId
    );

    return res.json({
      success: true,
      message: 'Application submitted for approval.',
      data: {
        application_id: applicationId,
        status: 'PENDING_APPROVAL',
        credentialDelivery
      }
    });
  } catch (error) {
    logError('Submit admission application error:', error);
    return res.status(500).json({ error: 'Unable to submit the admission application.' });
  }
};

/**
 * POST /api/admissions/applications/:id/resend-credentials
 * Rotates temporary passwords and resends credentials to the student and/or guardians.
 */
exports.resendApplicationCredentials = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const applicationId = parseInt(req.params.id, 10);
    const recipient = String(req.body?.recipient || 'ALL').trim().toUpperCase();
    if (!['ALL', 'STUDENT', 'PARENT'].includes(recipient)) {
      return res.status(400).json({ error: 'recipient must be ALL, STUDENT, or PARENT.' });
    }

    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        student: {
          include: {
            user: true,
            student_parents: { include: { parent: { include: { user: true } } } }
          }
        }
      }
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    if (!['INCOMPLETE', 'PENDING_APPROVAL'].includes(application.status)) {
      return res.status(409).json({ error: 'Credentials can only be resent for INCOMPLETE or PENDING_APPROVAL applications.' });
    }

    if (!isEmailConfigured()) {
      return res.status(503).json({
        error: 'Email service is not configured. Configure SMTP and retry.',
        credentialDelivery: [{ role: 'ALL', email: null, status: 'FAILED', reason: 'Email service is not configured.' }]
      });
    }

    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const deliveries = [];

    async function resendForUser(targetUser, role) {
      if (targetUser.is_active && !targetUser.must_change_password) {
        return {
          role,
          email: targetUser.email,
          status: 'SKIPPED',
          reason: 'Account is already active with a changed password.',
          password_regenerated: false,
        };
      }
      let password = null;
      let passwordRegenerated = false;
      const expired = isTemporaryPasswordExpired(targetUser);
      if (!expired && targetUser.temporary_password_encrypted) {
        try {
          password = decryptTemporaryPassword(targetUser.temporary_password_encrypted);
        } catch {
          password = null;
        }
      }
      if (!password) {
        password = generateTempPassword();
        const passwordHash = await bcrypt.hash(password, 10);
        await prisma.user.update({
          where: { user_id: targetUser.user_id },
          data: {
            password_hash: passwordHash,
            temporary_password_encrypted: encryptTemporaryPassword(password),
            must_change_password: true,
            temporary_password_expires_at: expiresAt,
          },
        });
        passwordRegenerated = true;
      }
      const delivery = await sendAndRecordCredentials({
        userId: targetUser.user_id,
        role,
        email: targetUser.email,
        fullName: targetUser.full_name,
        password,
        attemptedBy: req.user?.user_id || null,
      });
      return { ...delivery, password_regenerated: passwordRegenerated };
    }

    if (recipient === 'ALL' || recipient === 'STUDENT') {
      deliveries.push(await resendForUser(application.student.user, 'STUDENT'));
    }

    if (recipient === 'ALL' || recipient === 'PARENT') {
      for (const relation of application.student.student_parents) {
        deliveries.push(await resendForUser(relation.parent.user, 'PARENT'));
      }
    }

    return res.json({
      success: true,
      message: 'Credential resend completed.',
      data: { application_id: applicationId, credentialDelivery: deliveries }
    });
  } catch (error) {
    logError('Resend admission credentials error:', error);
    return res.status(500).json({ error: 'Unable to resend credentials.' });
  }
};

/**
 * POST /api/admissions/applications/:id/users/:userId/resend-approval-email
 * Retries a previously failed admission approval notice for one recipient.
 */
exports.resendAdmissionApprovalEmail = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    const applicationId = parseInt(req.params.id, 10);
    const userId = parseInt(req.params.userId, 10);
    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        student: {
          include: {
            user: true,
            current_class: true,
            student_parents: { include: { parent: { include: { user: true } } } },
          },
        },
      },
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });
    if (application.status !== 'ACTIVE') {
      return res.status(409).json({ error: 'Approval emails can only be resent after the application is approved.' });
    }

    const recipients = [
      { user: application.student.user, role: 'STUDENT' },
      ...(application.student.student_parents || []).map((relation) => ({
        user: relation.parent?.user,
        role: 'PARENT',
      })),
    ];
    const target = recipients.find((recipient) => recipient.user?.user_id === userId);
    if (!target) return res.status(404).json({ error: 'Recipient is not linked to this application.' });
    if (!target.user.email) return res.status(409).json({ error: 'Recipient has no email address.' });

    const latestApprovalAttempt = await prisma.credentialDelivery.findFirst({
      where: {
        user_id: userId,
        channel: 'APPROVAL',
      },
      orderBy: { attempted_at: 'desc' },
      select: { delivery_id: true, status: true },
    });
    if (!latestApprovalAttempt || latestApprovalAttempt.status !== 'FAILED') {
      return res.status(409).json({ error: 'There is no failed approval email to resend.' });
    }

    const delivery = await sendAndRecordAdmissionApprovalEmail({
      userId,
      role: target.role,
      email: target.user.email,
      fullName: target.user.full_name,
      assignedClass: application.student.current_class,
      attemptedBy: req.user?.user_id || null,
    });
    if (delivery.status === 'FAILED') {
      return res.status(502).json({
        error: delivery.reason || 'Admission approval email retry failed.',
        data: { application_id: applicationId, delivery },
      });
    }
    return res.json({
      success: true,
      message: 'Admission approval email resent.',
      data: { application_id: applicationId, delivery },
    });
  } catch (error) {
    logError('Resend admission approval email error:', error);
    return res.status(500).json({ error: 'Unable to resend the admission approval email.' });
  }
};

/**
 * POST /api/admissions/credential-delivery-reports
 * Public, neutral response for reports of missing login-detail emails.
 */
exports.reportMissingCredentials = async (req, res) => {
  const neutralResponse = {
    success: true,
    message: 'If this matches our records, the Registrar has been notified.',
  };

  try {
    const reference = String(req.body?.reference || '').trim();
    const expectedEmail = String(req.body?.email || '').trim().toLowerCase();
    const referenceCandidates = [
      { application_number: { equals: reference, mode: 'insensitive' } },
      { student: { student_number: { equals: reference, mode: 'insensitive' } } },
    ];
    const numericReference = Number(reference);
    if (Number.isSafeInteger(numericReference) && numericReference > 0) {
      referenceCandidates.push({ application_id: numericReference });
    }

    const applications = await prisma.admissionApplication.findMany({
      where: { OR: referenceCandidates },
      select: {
        application_id: true,
        application_number: true,
        student: {
          select: {
            student_number: true,
            user: { select: { user_id: true, email: true, role: true } },
            student_parents: {
              select: {
                parent: { select: { user: { select: { user_id: true, email: true, role: true } } } },
              },
            },
          },
        },
      },
    });

    const matches = applications
      .flatMap((application) => [
        { application, user: application.student.user, role: 'STUDENT' },
        ...(application.student.student_parents || []).map((relation) => ({
          application,
          user: relation.parent?.user,
          role: 'PARENT',
        })),
      ])
      .filter((candidate) => candidate.user?.email?.trim().toLowerCase() === expectedEmail);

    if (new Set(matches.map(({ application }) => application.application_id)).size !== 1) {
      return res.status(202).json(neutralResponse);
    }
    const match = matches[0];

    const report = await prisma.credentialDeliveryReport.create({
      data: {
        application_id: match.application.application_id,
        user_id: match.user.user_id,
        recipient_role: match.role,
        expected_email: expectedEmail,
      },
      select: { report_id: true, reported_at: true },
    });

    try {
      const registrars = await prisma.user.findMany({
        where: { role: 'REGISTRAR', is_active: true },
        select: { user_id: true },
      });
      await Promise.all(registrars.map(({ user_id }) => notifyDecision({
        recipientId: user_id,
        event: 'LOGIN_DETAILS_NOT_RECEIVED',
        title: 'Login details reported as not received',
        content: `A person reported not receiving login details for application ${match.application.application_number}.`,
        linkPath: `/registeral/applications?application=${match.application.application_id}&report=${report.report_id}`,
        recordId: report.report_id,
      })));
    } catch (error) {
      logError('Missing credentials report notification failed:', error);
    }

    return res.status(202).json(neutralResponse);
  } catch (error) {
    logError('Missing credentials report failed:', error);
    return res.status(503).json({ error: 'Unable to submit the report right now. Please try again later.' });
  }
};

/**
 * GET /api/admissions/applications/:id/credential-deliveries
 */
exports.getApplicationCredentialDeliveries = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    const applicationId = parseInt(req.params.id, 10);
    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        student: {
          include: {
            user: { select: { user_id: true, email: true, full_name: true, role: true, is_active: true, must_change_password: true } },
            student_parents: {
              include: {
                parent: {
                  include: {
                    user: { select: { user_id: true, email: true, full_name: true, role: true, is_active: true, must_change_password: true } }
                  }
                }
              }
            }
          }
        }
      }
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });

    const targets = [
      { user: application.student.user, role: 'STUDENT' },
      ...application.student.student_parents.map((rel) => ({ user: rel.parent.user, role: 'PARENT' })),
    ];

    const accounts = [];
    for (const target of targets) {
      const summary = await getDeliverySummaryForUser(target.user.user_id);
      accounts.push({
        user_id: target.user.user_id,
        full_name: target.user.full_name,
        email: target.user.email,
        role: target.role,
        must_change_password: target.user.must_change_password,
        ...summary,
      });
    }

    const reports = await prisma.credentialDeliveryReport.findMany({
      where: { application_id: applicationId },
      orderBy: { reported_at: 'desc' },
      select: {
        report_id: true,
        recipient_role: true,
        expected_email: true,
        reported_at: true,
      },
    });

    return res.json({
      success: true,
      data: {
        application_id: applicationId,
        email_configured: isEmailConfigured(),
        accounts,
        reports,
      }
    });
  } catch (error) {
    logError('Get admission credential deliveries error:', error);
    return res.status(500).json({ error: 'Unable to load credential delivery history.' });
  }
};

/**
 * POST /api/admissions/applications/:id/users/:userId/view-temporary-password
 */
exports.viewAdmissionTemporaryPassword = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    if (req.body?.confirmed !== true) {
      return res.status(400).json({
        code: 'CONFIRMATION_REQUIRED',
        error: 'You must confirm the security warning before viewing a temporary password.',
      });
    }
    const applicationId = parseInt(req.params.id, 10);
    const targetUserId = parseInt(req.params.userId, 10);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        student: {
          include: {
            student_parents: { include: { parent: { select: { user_id: true } } } }
          }
        }
      }
    });
    if (!application) return res.status(404).json({ error: 'Application not found.' });

    const allowedIds = new Set([
      application.student.user_id,
      ...application.student.student_parents.map((rel) => rel.parent.user_id),
    ]);
    if (!allowedIds.has(targetUserId)) {
      return res.status(404).json({ error: 'User is not linked to this admission application.' });
    }

    const result = await revealTemporaryPassword({
      userId: targetUserId,
      viewerUserId: req.user?.user_id || null,
      req,
      writeAuditLog,
    });
    return res.json({ success: true, data: result });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        code: error.code || 'MANUAL_VIEW_ERROR',
        error: error.message,
      });
    }
    logError('View admission temporary password error:', error);
    return res.status(500).json({ error: 'Unable to retrieve temporary password.' });
  }
};

/**
 * Required verified documents depend on admission type.
 */
function missingRequiredDocuments(application, documents) {
  const verified = new Set(
    documents.filter(d => d.verification_status === 'VERIFIED').map(d => d.document_type)
  );
  const missing = [];
  if (!verified.has('BIRTH_CERTIFICATE')) missing.push('Birth certificate');
  if (!verified.has('TRANSCRIPT')) missing.push('Last year transcript');
  if (application.admission_type === 'TRANSFER') {
    if (!verified.has('TRANSFER_CERTIFICATE')) missing.push('Transfer certificate');
    if (!verified.has('PREVIOUS_CERTIFICATE')) missing.push('Previous academic certificate');
  } else if (application.admission_type === 'RETURNING') {
    // Previous records optional for returning students already in the system
  } else {
    // New admission: previous certificate not required for KG/new students
  }
  return missing;
}

async function transitionApplication(req, res, action) {
  try {
    if (!APPROVER_ROLES.includes(req.user?.role)) {
      return res.status(403).json({ error: 'Only a principal can approve or reject applications.' });
    }

    const applicationId = parseInt(req.params.id, 10);
    const { reason } = req.body || {};

    const application = await prisma.admissionApplication.findUnique({
      where: { application_id: applicationId },
      include: {
        documents: true,
        student: {
          select: {
            user_id: true,
            user: { select: { user_id: true, email: true, full_name: true } },
            student_parents: { include: { parent: { include: { user: true } } } }
          }
        }
      }
    });
    if (!application) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    if (['ACTIVE', 'REJECTED'].includes(application.status)) {
      return res.status(400).json({ error: `Application is already ${application.status.toLowerCase()}.` });
    }
    if (action === 'approve' && application.status !== 'PENDING_APPROVAL') {
      return res.status(409).json({ error: 'Only PENDING_APPROVAL applications can be approved.' });
    }

    const reviewerId = req.user.user_id;

    if (action === 'approve') {
      if (application.no_guardian_available && req.body?.approve_guardian_exception !== true) {
        return res.status(400).json({
          code: 'GUARDIAN_EXCEPTION_APPROVAL_REQUIRED',
          error: 'Explicit Principal approval of the no-guardian exception is required before approving this admission.',
        });
      }
      const missing = missingRequiredDocuments(application, application.documents);
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Cannot approve: required documents are not verified: ${missing.join(', ')}.`
        });
      }

      let enrollmentResult = null;
      await prisma.$transaction(async (tx) => {
        const studentNumber = application.student.student_number || await uniqueStudentNumber(tx);
        await tx.student.update({
          where: { student_id: application.student_id },
          data: { student_number: studentNumber },
        });
        await tx.admissionApplication.update({
          where: { application_id: applicationId },
          data: {
            status: 'ACTIVE',
            reviewed_by: reviewerId,
            reviewed_at: new Date(),
            rejection_reason: null,
            ...(application.no_guardian_available ? {
              guardian_exception_approved: true,
              guardian_exception_approved_by: reviewerId,
              guardian_exception_approved_at: new Date(),
            } : {}),
          }
        });
        await tx.user.update({
          where: { user_id: application.student.user_id },
          data: { is_active: true }
        });
        const parentUserIds = (application.student.student_parents || [])
          .map(relation => relation.parent?.user?.user_id)
          .filter(Boolean);
        if (parentUserIds.length > 0) {
          await tx.user.updateMany({
            where: { user_id: { in: parentUserIds } },
            data: { is_active: true }
          });
        }
        enrollmentResult = await enrollApprovedStudent(tx, {
          application,
          studentId: application.student_id,
          createdBy: reviewerId,
          io: req.app.get('io'),
        });
        await writeAuditLog({
          client: tx,
          req,
          action: 'ADMISSION_APPROVED',
          targetType: 'ADMISSION_APPLICATION',
          targetId: String(applicationId),
          details: {
            student_id: application.student_id,
            enrollment: enrollmentResult,
            ...(application.no_guardian_available ? {
              guardian_exception_approved: true,
              guardian_exception_reason: application.guardian_exception_reason,
            } : {}),
          },
        });
      }, { timeout: 15000 });

      const approvalEmailRecipients = [
        { user: application.student.user, role: 'STUDENT' },
        ...(application.student.student_parents || []).map((relation) => ({
          user: relation.parent?.user,
          role: 'PARENT',
        })),
      ].filter((recipient) => recipient.user?.email);
      const approvalEmailDeliveries = await Promise.all(approvalEmailRecipients.map(({ user, role }) =>
        sendAndRecordAdmissionApprovalEmail({
          userId: user.user_id,
          role,
          email: user.email,
          fullName: user.full_name,
          assignedClass: enrollmentResult?.assignedClass || null,
          attemptedBy: reviewerId,
        })
      ));

      await notifyAdmissionRoles(
        req,
        ['REGISTRAR'],
        'Admission application approved',
        `${application.student.user.full_name}'s application was approved.`,
        applicationId
      );
      return res.json({
        success: true,
        message: 'Application approved and student account activated.',
        data: { approvalEmailDeliveries },
      });
    }

    if (action === 'reject') {
      if (!reason) {
        return res.status(400).json({ error: 'A rejection reason is required.' });
      }
      await prisma.$transaction(async (tx) => {
        await tx.admissionApplication.update({
          where: { application_id: applicationId },
          data: {
            status: 'REJECTED',
            reviewed_by: reviewerId,
            reviewed_at: new Date(),
            rejection_reason: String(reason)
          }
        });
        await writeAuditLog({
          client: tx,
          req,
          action: 'ADMISSION_REJECTED',
          targetType: 'ADMISSION_APPLICATION',
          targetId: String(applicationId),
          details: {
            student_id: application.student_id,
            admission_type: application.admission_type,
            reason: String(reason),
          },
        });

        if (['NEW_ADMISSION', 'TRANSFER'].includes(application.admission_type)) {
          const parentIds = (application.student.student_parents || [])
            .map(relation => relation.parent?.parent_id)
            .filter(Boolean);

          await tx.student.delete({ where: { student_id: application.student_id } });
          await tx.user.delete({ where: { user_id: application.student.user_id } });

          for (const parentId of [...new Set(parentIds)]) {
            const remainingLink = await tx.studentParent.findFirst({
              where: { parent_id: parentId },
              select: { student_parent_id: true },
            });
            if (!remainingLink) {
              const parent = await tx.parent.findUnique({
                where: { parent_id: parentId },
                select: { user_id: true },
              });
              if (parent) await tx.parent.delete({ where: { parent_id: parentId } });
              if (parent?.user_id) {
                await tx.user.delete({ where: { user_id: parent.user_id } }).catch(() => null);
              }
            }
          }
        }
      }, { isolationLevel: 'Serializable', timeout: 30000 });

      if (isEmailConfigured()) {
        const recipients = new Set();
        if (application.student.user?.email) recipients.add(application.student.user.email);
        for (const relation of application.student.student_parents || []) {
          if (relation.parent?.user?.email) recipients.add(relation.parent.user.email);
        }
        for (const email of recipients) {
          sendAdmissionStatusEmail(
            email,
            application.student.user.full_name,
            'REJECTED',
            String(reason),
            application.application_number,
          ).catch(err => logError('Admission rejection email failed', err));
        }
      }
      await notifyAdmissionRoles(
        req,
        ['REGISTRAR'],
        'Admission application rejected',
        `${application.student.user.full_name}'s application was rejected. Reason: ${String(reason).slice(0, 350)}`,
        applicationId
      );
      return res.json({ success: true, message: 'Application rejected.' });
    }

    // request-information
    if (!reason) {
      return res.status(400).json({ error: 'A message describing the required information is required.' });
    }
    await prisma.admissionApplication.update({
      where: { application_id: applicationId },
      data: {
        status: 'INCOMPLETE',
        reviewed_by: reviewerId,
        reviewed_at: new Date(),
        rejection_reason: String(reason)
      }
    });
    await writeAuditLog({
      req,
      action: 'ADMISSION_INFORMATION_REQUESTED',
      targetType: 'ADMISSION_APPLICATION',
      targetId: String(applicationId),
      details: { student_id: application.student_id, reason: String(reason) },
    });

    if (isEmailConfigured()) {
      const recipients = new Set();
      if (application.student.user?.email) recipients.add(application.student.user.email);
      for (const relation of application.student.student_parents || []) {
        if (relation.parent?.user?.email) recipients.add(relation.parent.user.email);
      }
      for (const email of recipients) {
        sendAdmissionStatusEmail(
          email,
          application.student.user.full_name,
          'INCOMPLETE',
          String(reason),
          application.application_number,
        ).catch(err => logError('Admission information email failed', err));
      }
    }
    await notifyAdmissionRoles(
      req,
      ['REGISTRAR'],
      'More information requested for an admission application',
      `${application.student.user.full_name}'s application needs more information. Reason: ${String(reason).slice(0, 350)}`,
      applicationId
    );
    return res.json({ success: true, message: 'Additional information requested.' });
  } catch (error) {
    logError(`Application ${action} error:`, error);
    res.status(500).json({ error: 'Unable to update the application.' });
  }
}

exports.approveApplication = (req, res) => transitionApplication(req, res, 'approve');
exports.rejectApplication = (req, res) => transitionApplication(req, res, 'reject');
exports.requestApplicationInformation = (req, res) => transitionApplication(req, res, 'request-information');

/**
 * GET /api/admissions/by-student/:studentId
 * Accessible to admins, the student themself, and linked parents.
 */
exports.getApplicationByStudent = async (req, res) => {
  try {
    const studentId = parseInt(req.params.studentId, 10);
    const role = req.user?.role;
    const userId = req.user?.user_id;

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: {
        user_id: true,
        student_parents: { select: { parent: { select: { user_id: true } } } }
      }
    });
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const isAdmin = ADMISSION_ROLES.includes(role) || DOCUMENT_ROLES.includes(role);
    const isOwnStudent = role === 'STUDENT' && student.user_id === userId;
    const isLinkedParent = role === 'PARENT' &&
      student.student_parents?.some(sp => sp.parent?.user_id === userId);

    if (!isAdmin && !isOwnStudent && !isLinkedParent) {
      return res.status(403).json({ error: 'You are not authorized to view this application.' });
    }

    const application = await prisma.admissionApplication.findUnique({
      where: { student_id: studentId },
      include: {
        documents: {
          select: {
            document_id: true, document_type: true, file_name: true, mime_type: true,
            file_size: true, verification_status: true, verification_comment: true,
            created_at: true, verified_at: true
          },
          orderBy: { created_at: 'desc' }
        }
      }
    });

    if (!application) {
      return res.status(404).json({ error: 'No admission application found for this student.' });
    }

    res.json({ success: true, data: application });
  } catch (error) {
    logError('Get application by student error:', error);
    res.status(500).json({ error: 'Unable to fetch the application.' });
  }
};

/**
 * GET /api/admissions/parents/search?q=
 */
exports.searchParents = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.status(400).json({ error: 'Search query must be at least 2 characters.' });
    }

    const users = await prisma.user.findMany({
      where: {
        role: 'PARENT',
        OR: [
          { full_name: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone_number: { contains: q } }
        ]
      },
      include: {
        parent: {
          include: {
            student_parents: {
              include: { student: { select: { student_id: true, student_number: true } } }
            }
          }
        }
      },
      take: 20
    });

    res.json({
      success: true,
      data: users.map(u => ({
        user_id: u.user_id,
        parent_id: u.parent?.parent_id,
        full_name: u.full_name,
        first_name: u.first_name,
        middle_name: u.middle_name,
        last_name: u.last_name,
        email: u.email,
        phone_number: u.phone_number,
        children_count: u.parent?.student_parents?.length || 0
      }))
    });
  } catch (error) {
    logError('Search parents error:', error);
    res.status(500).json({ error: 'Unable to search parents.' });
  }
};

/**
 * GET /api/admissions/students-by-class
 * Returns all classes with their enrolled students, plus unassigned students.
 */
exports.getStudentsByClass = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const q = String(req.query.q || '').trim();
    const classFilter = String(req.query.class || '').trim();

    const studentSelect = {
      student_id: true,
      student_number: true,
      user: { select: { full_name: true } },
      student_parents: {
        include: { parent: { include: { user: { select: { full_name: true } } } } }
      }
    };

    const classes = await prisma.schoolClass.findMany({
      ...(classFilter ? { where: { class_name: { contains: classFilter, mode: 'insensitive' } } } : {}),
      orderBy: [{ academic_year: 'desc' }, { class_name: 'asc' }],
      include: {
        students: {
          ...(q ? { where: {
            OR: [
              { student_number: { contains: q, mode: 'insensitive' } },
              { user: { full_name: { contains: q, mode: 'insensitive' } } },
              { student_parents: { some: { parent: { user: { full_name: { contains: q, mode: 'insensitive' } } } } } }
            ]
          } } : {}),
          orderBy: { student_number: 'asc' },
          select: studentSelect
        }
      }
    });

    const unassigned = await prisma.student.findMany({
      where: {
        current_class_id: null,
        ...(q ? { OR: [
          { student_number: { contains: q, mode: 'insensitive' } },
          { user: { full_name: { contains: q, mode: 'insensitive' } } },
          { student_parents: { some: { parent: { user: { full_name: { contains: q, mode: 'insensitive' } } } } } }
        ] } : {})
      },
      orderBy: { student_number: 'asc' },
      select: studentSelect
    });

    const mapStudent = (s) => ({
      student_id: s.student_id,
      name: s.user?.full_name || s.student_number,
      student_number: s.student_number,
      guardians: (s.student_parents || []).map((relation) => ({
        name: relation.parent?.user?.full_name || null,
        relationship: relation.relationship,
        is_primary_contact: relation.is_primary_contact,
      }))
    });

    res.json({
      success: true,
      data: {
        classes: classes.map((c) => ({
          class_id: c.class_id,
          class_name: c.class_name,
          academic_year: c.academic_year,
          students: c.students.map(mapStudent)
        })),
        unassigned: unassigned.map(mapStudent)
      }
    });
  } catch (error) {
    logError('Get students by class error:', error);
    res.status(500).json({ error: 'Unable to fetch students by class.' });
  }
};

/**
 * GET /api/admissions/classes/:classId/students
 * Returns a single class with all of its enrolled students.
 */
exports.getClassStudents = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const classId = parseInt(req.params.classId, 10);
    if (Number.isNaN(classId)) {
      return res.status(400).json({ error: 'Invalid class id.' });
    }

    const schoolClass = await prisma.schoolClass.findUnique({
      where: { class_id: classId },
      include: {
        students: {
          orderBy: { student_number: 'asc' },
          select: {
            student_id: true,
            student_number: true,
            first_name: true,
            middle_name: true,
            last_name: true,
            grade_level: true,
            gender: true,
            user: {
              select: { full_name: true, first_name: true, middle_name: true, last_name: true, email: true, phone_number: true }
            }
          }
        }
      }
    });

    if (!schoolClass) {
      return res.status(404).json({ error: 'Class not found.' });
    }

    res.json({
      success: true,
      data: {
        class_id: schoolClass.class_id,
        class_name: schoolClass.class_name,
        academic_year: schoolClass.academic_year,
        grade_level: schoolClass.grade_level,
        students: schoolClass.students.map((s) => ({
          student_id: s.student_id,
          student_number: s.student_number,
          name: s.user?.full_name || s.student_number,
          first_name: s.first_name || s.user?.first_name || null,
          middle_name: s.middle_name || s.user?.middle_name || null,
          last_name: s.last_name || s.user?.last_name || null,
          email: s.user?.email || null,
          phone_number: s.user?.phone_number || null,
          grade_level: s.grade_level,
          gender: s.gender
        }))
      }
    });
  } catch (error) {
    logError('Get class students error:', error);
    res.status(500).json({ error: 'Unable to fetch class students.' });
  }
};

/**
 * PUT /api/admissions/students/:studentId
 * Update Registrar-owned enrollment fields (student number, gender, grade level, class).
 */
exports.updateStudent = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const studentId = parseInt(req.params.studentId, 10);
    if (Number.isNaN(studentId)) {
      return res.status(400).json({ error: 'Invalid student id.' });
    }

    // Personal identity fields (name, email, phone, gender, student number)
    // are managed exclusively by the System Administrator via /api/admin/users;
    // only the academic grade level is editable here.
    const { grade_level } = req.body || {};

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: { select: { user_id: true, email: true, phone_number: true, full_name: true } } }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const updated = await prisma.student.update({
      where: { student_id: studentId },
      data: {
        ...(grade_level !== undefined && {
          grade_level: grade_level === null || grade_level === '' ? null : parseInt(grade_level, 10)
        })
      },
      include: {
        user: { select: { full_name: true, first_name: true, middle_name: true, last_name: true, email: true, phone_number: true } }
      }
    });

    res.json({
      success: true,
      data: {
        student_id: updated.student_id,
        student_number: updated.student_number,
        name: updated.user?.full_name || updated.student_number,
        email: updated.user?.email || null,
        phone_number: updated.user?.phone_number || null,
        grade_level: updated.grade_level,
        gender: updated.gender
      }
    });
  } catch (error) {
    logError('Update student error:', error);
    res.status(500).json({ error: 'Unable to update student.' });
  }
};

exports.assignStudentEnrollment = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
    const studentId = parseInt(req.params.studentId, 10);
    const classId = Number(req.body.current_class_id);
    const reason = String(req.body.reason || 'Enrollment assigned by registrar').trim();
    let enrolled = null;
    await prisma.$transaction(async (tx) => {
      enrolled = await assignStudentToClass(tx, {
        studentId,
        classId,
        createdBy: req.user?.user_id,
        reason,
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'STUDENT_ENROLLED',
        targetType: 'STUDENT',
        targetId: String(studentId),
        details: { class_id: classId, reason },
      });
    }, { isolationLevel: 'Serializable', timeout: 30000 });

    if (isEmailConfigured() && enrolled?.school_class) {
      const studentRecord = await prisma.student.findUnique({
        where: { student_id: studentId },
        include: {
          user: { select: { email: true, full_name: true } },
          student_parents: {
            include: { parent: { include: { user: { select: { email: true, full_name: true } } } } },
          },
        },
      }).catch(() => null);
      if (studentRecord?.user?.email) {
        sendClassAssignedEmail(
          studentRecord.user.email,
          studentRecord.user.full_name,
          'STUDENT',
          enrolled.school_class,
        ).catch(err => logError('Student class assignment email failed', err));
      }
      for (const relation of studentRecord?.student_parents || []) {
        const parentUser = relation.parent?.user;
        if (parentUser?.email) {
          sendClassAssignedEmail(
            parentUser.email,
            parentUser.full_name,
            'PARENT',
            enrolled.school_class,
          ).catch(err => logError('Parent class assignment email failed', err));
        }
      }
    }

    res.json({ success: true, message: 'Student enrolled successfully.', assigned_class: enrolled?.school_class || null });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Assign student enrollment error:', error);
    res.status(500).json({ error: 'Unable to assign student enrollment.' });
  }
};

/**
 * DELETE /api/admissions/students/:studentId
 * Confirmed unenrollment: keep all history and never delete the student or parent.
 */
exports.deleteStudent = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const studentId = parseInt(req.params.studentId, 10);
    if (Number.isNaN(studentId)) {
      return res.status(400).json({ error: 'Invalid student id.' });
    }
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'A reason is required for unenrollment.' });
    }
    const confirmation = String(req.body?.confirmation || '').trim();
    if (confirmation !== 'UNENROLL') {
      return res.status(400).json({ error: 'Typed confirmation must be UNENROLL.' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { student_id: true, user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await prisma.$transaction(async (tx) => {
      await unassignStudent(tx, { studentId, reason, createdBy: req.user?.user_id });
      await tx.user.update({
        where: { user_id: student.user_id },
        data: { is_active: false },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'STUDENT_UNENROLLED',
        targetType: 'STUDENT',
        targetId: String(studentId),
        details: { reason },
      });
    }, { isolationLevel: 'Serializable', timeout: 30000 });

    const recipients = await prisma.studentParent.findMany({
      where: { student_id: studentId },
      include: { parent: { select: { user_id: true } } },
    });
    const studentRecipient = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true },
    });
    const userIds = [...new Set([
      ...(studentRecipient?.user_id ? [studentRecipient.user_id] : []),
      ...recipients.map((relation) => relation.parent?.user_id).filter(Boolean),
    ])];
    if (userIds.length) {
      await prisma.notification.createMany({
        data: userIds.map((userId) => ({
          user_id: userId,
          type: 'SYSTEM',
          title: 'Student unenrolled',
          content: `The student was unenrolled. Reason: ${reason}`,
          metadata: { kind: 'STUDENT_UNENROLLMENT', student_id: studentId },
          link_url: userId === studentRecipient?.user_id
            ? `/student/profile?highlight=${studentId}`
            : `/parent/notifications?highlight=${studentId}`,
        })),
      });
      emitNewNotifications(req.app.get('io'), userIds);
    }

    const io = req.app.get('io');
    if (io) io.to(`user_${student.user_id}`).disconnectSockets(true);
    res.json({ success: true, message: 'Student unenrolled successfully. History and parent links were preserved.' });
  } catch (error) {
    logError('Delete student error:', error);
    res.status(500).json({ error: 'Unable to delete student.' });
  }
};

exports.getStudentTransferClearance = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    const studentId = parseInt(req.params.studentId, 10);
    if (!Number.isInteger(studentId) || studentId <= 0) return res.status(400).json({ error: 'Invalid student ID.' });
    const result = await prisma.$transaction(async (tx) => clearanceForStudent(tx, studentId));
    res.json({
      success: true,
      data: {
        student: {
          student_id: result.student.student_id,
          student_number: result.student.student_number,
          name: result.student.user.full_name,
          current_class: result.student.current_class?.class_name || null,
        },
        blockers: result.blockers,
        canTransfer: result.blockers.length === 0,
      },
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Get transfer clearance error:', error);
    res.status(500).json({ error: 'Unable to check transfer clearance.' });
  }
};

exports.transferStudentOutOfSchool = async (req, res) => {
  try {
    if (!['PRINCIPAL', 'REGISTRAR'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Only the Principal or Registrar can transfer a student.' });
    }
    const studentId = parseInt(req.params.studentId, 10);
    const toSchool = String(req.body?.to_school || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const transferDate = req.body?.transfer_date;
    const overrideRequested = Boolean(req.body?.override_requested);
    const overrideReason = String(req.body?.override_reason || '').trim();
    if (!Number.isInteger(studentId) || studentId <= 0) return res.status(400).json({ error: 'Invalid student ID.' });
    if (toSchool.length < 2) return res.status(400).json({ error: 'Destination school is required.' });
    if (reason.length < 3) return res.status(400).json({ error: 'A transfer reason is required.' });
    if (!transferDate || Number.isNaN(new Date(transferDate).getTime())) return res.status(400).json({ error: 'A valid transfer date is required.' });

    const result = await prisma.$transaction(async (tx) => {
      const transfer = await transferOutOfSchool(tx, {
        studentId,
        toSchool,
        reason,
        transferDate,
        overrideRequested,
        overrideReason,
        actor: req.user,
        req,
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'STUDENT_TRANSFERRED_OUT',
        targetType: 'STUDENT_TRANSFER',
        targetId: String(transfer.transfer_id),
        details: {
          student_id: studentId,
          certificate_number: transfer.certificate_number,
          to_school: toSchool,
          override_requested: overrideRequested,
        },
      });
      return transfer;
    }, { isolationLevel: 'Serializable', timeout: 30000 });

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: { select: { user_id: true } }, student_parents: { include: { parent: { include: { user: { select: { user_id: true } } } } } } },
    });
    const recipients = new Set();
    if (student?.user?.user_id) recipients.add(student.user.user_id);
    for (const relation of student?.student_parents || []) {
      if (relation.parent?.user?.user_id) recipients.add(relation.parent.user.user_id);
    }
    if (recipients.size) {
      await prisma.notification.createMany({
        data: [...recipients].map((userId) => ({
          user_id: userId,
          type: 'SYSTEM',
          title: 'Student transfer completed',
          content: `Transfer certificate ${result.certificate_number} was issued for ${toSchool}.`,
          metadata: { kind: 'STUDENT_TRANSFER', transfer_id: result.transfer_id, certificate_number: result.certificate_number },
          link_url: userId === student?.user?.user_id
            ? `/student/profile?highlight=${result.transfer_id}`
            : `/parent/notifications?highlight=${result.transfer_id}`,
        })),
      });
      emitNewNotifications(req.app.get('io'), [...recipients]);
    }
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, blockers: error.blockers });
    logError('Transfer student out error:', error);
    res.status(500).json({ error: 'Unable to complete student transfer.' });
  }
};

exports.listStudentTransfers = async (req, res) => {
  try {
    if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    const transfers = await prisma.studentTransfer.findMany({
      where: studentId ? { student_id: studentId } : undefined,
      include: { student: { select: { student_id: true, student_number: true, user: { select: { full_name: true } } } } },
      orderBy: { transfer_date: 'desc' },
    });
    res.json({ success: true, data: transfers });
  } catch (error) {
    logError('List student transfers error:', error);
    res.status(500).json({ error: 'Unable to list student transfers.' });
  }
};

exports.downloadTransferCertificate = async (req, res) => {
  try {
    const transferId = parseInt(req.params.transferId, 10);
    const transfer = await prisma.studentTransfer.findUnique({
      where: { transfer_id: transferId },
      include: {
        student: {
          select: {
            user_id: true,
            student_parents: { include: { parent: { select: { user_id: true } } } },
          },
        },
      },
    });
    if (!transfer) return res.status(404).json({ error: 'Transfer certificate not found.' });

    const role = req.user?.role;
    const isAuthorizedStaff = ['REGISTRAR', 'PRINCIPAL'].includes(role);
    const isStudent = transfer.student.user_id === req.user?.user_id;
    const isParent = transfer.student.student_parents.some((relation) => relation.parent.user_id === req.user?.user_id);
    if (!isAuthorizedStaff && !isStudent && !isParent) return res.status(403).json({ error: 'Forbidden.' });
    if (!transfer.pdf_url) return res.status(404).json({ error: 'Certificate PDF is not available.' });

    const filePath = path.resolve(__dirname, '../..', transfer.pdf_url.replace(/^\/private-documents\//, 'private-documents/'));
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Certificate PDF file not found.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${transfer.certificate_number}.pdf"`);
    res.sendFile(filePath);
  } catch (error) {
    logError('Download transfer certificate error:', error);
    res.status(500).json({ error: 'Unable to download transfer certificate.' });
  }
};

exports.generateOfficialTranscript = async (req, res) => {
  try {
    if (req.user?.role !== 'REGISTRAR') return res.status(403).json({ error: 'Only the Registrar can issue transcripts.' });
    const studentId = Number(req.params.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) return res.status(400).json({ error: 'Invalid student ID.' });
    const transcript = await generateOfficialTranscript({ studentId, actorId: req.user.user_id });
    await writeAuditLog({
      req,
      action: 'TRANSCRIPT_ISSUED',
      targetType: 'Transcript',
      targetId: String(transcript.transcript_id),
      details: { student_id: studentId, serial_number: transcript.serial_number, missing_items: transcript.missing_items },
    });
    res.status(201).json({ success: true, data: transcript });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Generate official transcript error:', error);
    res.status(500).json({ error: 'Unable to generate transcript.' });
  }
};

exports.listOfficialTranscripts = async (req, res) => {
  try {
    const role = req.user?.role;
    const isStaff = ['REGISTRAR', 'PRINCIPAL'].includes(role);
    const studentId = req.query.studentId ? Number(req.query.studentId) : null;
    if (!isStaff && !studentId) return res.status(403).json({ error: 'Forbidden.' });
    const records = await prisma.transcript.findMany({
      where: studentId ? { student_id: studentId } : undefined,
      include: { student: { select: { student_id: true, student_number: true, user: { select: { full_name: true } } } } },
      orderBy: { generated_at: 'desc' },
    });
    res.json({ success: true, data: records });
  } catch (error) {
    logError('List official transcripts error:', error);
    res.status(500).json({ error: 'Unable to list transcripts.' });
  }
};

exports.revokeOfficialTranscript = async (req, res) => {
  try {
    if (req.user?.role !== 'REGISTRAR') return res.status(403).json({ error: 'Only the Registrar can revoke transcripts.' });
    const transcriptId = Number(req.params.transcriptId);
    const reason = String(req.body?.reason || '').trim();
    const transcript = await revokeTranscript(transcriptId, reason, req.user.user_id);
    await writeAuditLog({
      req,
      action: 'TRANSCRIPT_REVOKED',
      targetType: 'Transcript',
      targetId: String(transcriptId),
      details: { serial_number: transcript.serial_number, reason },
    });
    res.json({ success: true, data: transcript });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Revoke official transcript error:', error);
    res.status(500).json({ error: 'Unable to revoke transcript.' });
  }
};

exports.downloadOfficialTranscript = async (req, res) => {
  try {
    const transcriptId = Number(req.params.transcriptId);
    const transcript = await prisma.transcript.findUnique({
      where: { transcript_id: transcriptId },
      include: {
        student: {
          select: {
            user_id: true,
            student_parents: { include: { parent: { select: { user_id: true } } } },
          },
        },
      },
    });
    if (!transcript) return res.status(404).json({ error: 'Transcript not found.' });
    const role = req.user?.role;
    const authorizedStaff = ['REGISTRAR', 'PRINCIPAL'].includes(role);
    const authorizedStudent = transcript.student.user_id === req.user?.user_id;
    const authorizedParent = transcript.student.student_parents.some((relation) => relation.parent.user_id === req.user?.user_id);
    if (!authorizedStaff && !authorizedStudent && !authorizedParent) return res.status(403).json({ error: 'Forbidden.' });
    if (transcript.revoked_at) return res.status(409).json({ error: 'This transcript has been revoked.' });
    if (!transcript.pdf_url) return res.status(404).json({ error: 'Transcript PDF is not available.' });
    const filePath = path.resolve(__dirname, '../..', transcript.pdf_url.replace(/^\/private-documents\//, 'private-documents/'));
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Transcript PDF file not found.' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${transcript.serial_number || 'transcript'}.pdf"`);
    res.sendFile(filePath);
  } catch (error) {
    logError('Download official transcript error:', error);
    res.status(500).json({ error: 'Unable to download transcript.' });
  }
};

exports.verifyOfficialTranscript = async (req, res) => {
  try {
    const serial = String(req.params.serial || '').trim();
    const result = await verifyTranscriptBySerial(serial);
    if (!result) return res.status(404).json({ error: 'Transcript not found.' });
    res.json({ success: true, data: result });
  } catch (error) {
    logError('Verify official transcript error:', error);
    res.status(500).json({ error: 'Unable to verify transcript.' });
  }
};

exports.lookupReturningStudent = async (req, res) => {
  if (req.user?.role !== 'REGISTRAR') {
    return res.status(403).json({ error: 'Only a Registrar can look up a returning student.' });
  }
  try {
    const data = await lookupReturningStudent(req.query.student_number);
    return res.json({ success: true, data });
  } catch (error) {
    logError('Returning student lookup error:', error);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'Unable to look up the returning student.',
      ...(error.details ? { details: error.details } : {}),
    });
  }
};

exports.createReturningRequest = async (req, res) => {
  if (req.user?.role !== 'REGISTRAR') {
    return res.status(403).json({ error: 'Only a Registrar can submit a returning-student request.' });
  }
  try {
    const request = await submitPromotionRequest({
      req,
      studentId: req.body.student_id,
      requestType: req.body.request_type,
      targetStream: req.body.target_stream,
      actorId: req.user.user_id,
    });
    return res.status(201).json({ success: true, data: request });
  } catch (error) {
    logError('Returning student request submission error:', error);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'Unable to submit the returning-student request.',
      ...(error.details ? { details: error.details } : {}),
    });
  }
};

exports.listReturningRequests = async (req, res) => {
  if (!isAdmissionAdmin(req)) return res.status(403).json({ error: 'Forbidden.' });
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    const where = {
      ...(status && status !== 'ALL' ? { status } : {}),
      ...(req.query.request_type ? { request_type: String(req.query.request_type).toUpperCase() } : {}),
    };
    const search = String(req.query.search || '').trim();
    if (search) {
      where.student = {
        OR: [
          { student_number: { contains: search, mode: 'insensitive' } },
          { user: { full_name: { contains: search, mode: 'insensitive' } } },
        ],
      };
    }
    const requests = await prisma.studentPromotionRequest.findMany({
      where,
      include: {
        student: {
          include: {
            user: { select: { full_name: true, email: true, is_active: true } },
            current_class: { select: { class_name: true, academic_year: true, grade_level: true, stream: true } },
          },
        },
        requester: { select: { full_name: true } },
        reviewer: { select: { full_name: true } },
      },
      orderBy: { submitted_at: 'desc' },
      take: 100,
    });
    return res.json({
      success: true,
      data: requests.map((request) => ({
        promotion_request_id: request.promotion_request_id,
        request_type: request.request_type,
        status: request.status,
        source_grade: request.source_grade,
        target_grade: request.target_grade,
        source_academic_year: request.source_academic_year,
        target_academic_year: request.target_academic_year,
        target_stream: request.target_stream,
        second_repeat_flag: request.second_repeat_flag,
        submitted_at: request.submitted_at,
        decision_reason: request.decision_reason,
        submitted_snapshot: sanitizePromotionSnapshot(request.submitted_snapshot, true),
        decision_snapshot: sanitizePromotionSnapshot(request.decision_snapshot),
        student: {
          student_id: request.student_id,
          student_number: request.student.student_number,
          full_name: request.student.user?.full_name,
          email: request.student.user?.email,
          is_active: request.student.user?.is_active,
          class_name: request.student.current_class?.class_name,
          current_academic_year: request.student.current_class?.academic_year,
          current_grade: request.student.current_class?.grade_level,
          current_stream: request.student.current_class?.stream,
        },
        requested_by: request.requester?.full_name,
        reviewed_by: request.reviewer?.full_name,
      })),
    });
  } catch (error) {
    logError('List returning-student requests error:', error);
    return res.status(500).json({ error: 'Unable to load returning-student requests.' });
  }
};

exports.reviewReturningRequest = async (req, res) => {
  if (req.user?.role !== 'PRINCIPAL') {
    return res.status(403).json({ error: 'Only the Principal can approve or reject returning-student requests.' });
  }
  try {
    const result = await reviewPromotionRequest({
      req,
      requestId: req.params.id,
      action: req.path.endsWith('/approve') ? 'APPROVE' : 'REJECT',
      reason: req.body.reason,
      actorId: req.user.user_id,
    });
    return res.json({ success: true, data: result });
  } catch (error) {
    logError('Returning-student request review error:', error);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'Unable to review the returning-student request.',
      ...(error.details ? { details: error.details } : {}),
    });
  }
};
