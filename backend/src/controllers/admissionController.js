const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { sendCredentialsEmail, sendAdmissionApprovedEmail, isEmailConfigured } = require('../config/mailer');
const { logError } = require('../utils/safeLog');
const { emitNewNotifications } = require('../utils/notificationEvents');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone, validateEmail } = require('../middleware/validators');

const ADMISSION_ROLES = ['PRINCIPAL', 'REGISTRAR'];
const APPROVER_ROLES = ['PRINCIPAL'];
const DOCUMENT_ROLES = ['PRINCIPAL', 'VP_ADMINISTRATION', 'REGISTRAR'];
const ADMISSION_TYPES = ['NEW_ADMISSION', 'TRANSFER'];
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

    await prisma.notification.createMany({
      data: recipients.map(({ user_id }) => ({
        user_id,
        type: 'SYSTEM',
        title,
        content,
        metadata: { kind: 'ADMISSION', application_id: applicationId },
      })),
    });
    emitNewNotifications(req.app.get('io'), recipients.map(({ user_id }) => user_id));
  } catch (error) {
    logError('Admission notification delivery failed:', error);
  }
}

function isAdmissionAdmin(req) {
  return ADMISSION_ROLES.includes(req.user?.role);
}

function canVerifyDocuments(req) {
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

async function uniqueStudentNumber() {
  const year = new Date().getFullYear();
  for (let i = 0; i < 20; i++) {
    const serial = String(Math.floor(Math.random() * 90000) + 10000);
    const candidate = `STU-${year}-${serial}`;
    const exists = await prisma.student.findUnique({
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
  const email = guardian.email ? String(guardian.email).trim().toLowerCase() : null;
  const phone = guardian.phone_number ? String(guardian.phone_number).trim() : null;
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
  if (phone && !validatePhone(phone)) return { error: 'Guardian phone number must match +251[79]XXXXXXXX.' };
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
    if (user.role !== 'PARENT') {
      return { error: `An account already exists for ${email || phone} with a different role.` };
    }
    const parent = await tx.parent.findUnique({ where: { user_id: user.user_id } });
    if (parent) return { parent, created: false, name: user.full_name };
    const created = await tx.parent.create({
      data: { user_id: user.user_id, relationship: guardian.relationship || 'Guardian' }
    });
    return { parent: created, created: false, name: user.full_name };
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  // User.email is required/unique; guardians without email get a placeholder
  // address that can be claimed later via profile update.
  const placeholderEmail = email || `guardian-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@pending.smartschool.local`;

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

    const { student, academic, guardians, declaration_accepted } = req.body || {};

    if (!student || !academic || !Array.isArray(guardians) || guardians.length === 0) {
      return res.status(400).json({ error: 'student, academic, and at least one guardian are required.' });
    }
    if (student.full_name !== undefined || !validateSplitName(student) || !student.gender || !student.date_of_birth) {
      return res.status(400).json({ error: 'first_name, middle_name, last_name, gender, and date_of_birth are required and must be valid.' });
    }
    if (!student.student_email) {
      return res.status(400).json({ error: 'Student email is required.' });
    }
    const studentEmail = String(student.student_email).trim().toLowerCase();
    if (!validateEmail(studentEmail)) {
      return res.status(400).json({ error: 'A valid student email is required.' });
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
      return res.status(400).json({ error: 'Each guardian email must be valid.' });
    }
    for (const [label, rawPhone] of [['Student phone', student.student_phone], ['Emergency contact phone', student.emergency_contact_phone]]) {
      if (rawPhone && !validatePhone(String(rawPhone).trim())) {
        return res.status(400).json({ error: `${label} must match +251[79]XXXXXXXX.` });
      }
    }
    const [studentEmailOwner, ...guardianEmailChecks] = await Promise.all([
      prisma.user.findUnique({ where: { email: studentEmail }, select: { user_id: true } }),
      ...guardianEmails.map(email =>
        prisma.user.findUnique({ where: { email }, select: { user_id: true } })
      )
    ]);
    if (studentEmailOwner || guardianEmailChecks.some(Boolean)) {
      return res.status(409).json({ error: 'Student or guardian email is already registered.' });
    }
    if (!ADMISSION_TYPES.includes(academic.admission_type)) {
      return res.status(400).json({ error: 'Invalid admission_type.' });
    }
    if (declaration_accepted !== true) {
      return res.status(400).json({ error: 'The declaration must be accepted.' });
    }

    // Resolve target class: either explicit current_class_id, or grade+stream auto-assignment
    let schoolClass = null;
    if (academic.current_class_id) {
      schoolClass = await prisma.schoolClass.findUnique({
        where: { class_id: Number(academic.current_class_id) }
      });
      if (!schoolClass) {
        return res.status(400).json({ error: 'The selected class does not exist.' });
      }
    } else if (academic.grade_level && academic.stream) {
      const gradeLevel = parseInt(academic.grade_level, 10);
      if (![9, 10, 11, 12].includes(gradeLevel)) {
        return res.status(400).json({ error: 'grade_level must be 9, 10, 11, or 12.' });
      }
      if (!['NATURAL_SCIENCE', 'SOCIAL_SCIENCE'].includes(academic.stream)) {
        return res.status(400).json({ error: 'stream must be NATURAL_SCIENCE or SOCIAL_SCIENCE.' });
      }

      // Use the current academic year; fall back to the most recently named year in classes
      const currentYear = await prisma.academicYear.findFirst({ where: { is_current: true } });
      const academicYearName = currentYear?.year_name;

      const allClasses = await prisma.schoolClass.findMany({
        include: { _count: { select: { students: true } } },
        orderBy: { class_id: 'asc' }
      });

      // Some classes store the grade only in the class name (for example "Grade 9A")
      // and leave grade_level/stream empty. Accept those too.
      const gradeClasses = allClasses.filter(c => {
        const nameGrade = Number((String(c.class_name || '').match(/grade\s*(\d+)/i) || [])[1]) || null;
        const classGrade = c.grade_level != null ? Number(c.grade_level) : nameGrade;
        return classGrade === gradeLevel;
      });

      // Prefer classes of the requested stream. If this grade has no class labeled
      // with that stream, use any class of the grade (its stream may be empty).
      const streamClasses = gradeClasses.filter(c => c.stream === academic.stream);
      const candidates = streamClasses.length > 0 ? streamClasses : gradeClasses;

      // Prefer classes in the current academic year, then any year
      const ordered = [...candidates].sort((a, b) => {
        const aCur = academicYearName && a.academic_year === academicYearName ? 0 : 1;
        const bCur = academicYearName && b.academic_year === academicYearName ? 0 : 1;
        return aCur - bCur || a.class_id - b.class_id;
      });

      schoolClass = ordered.find(c => c._count.students < (c.capacity || 40)) || null;
      if (!schoolClass) {
        return res.status(409).json({
          error: `No available ${academic.stream === 'NATURAL_SCIENCE' ? 'Natural Science' : 'Social Science'} class for Grade ${gradeLevel} (all classes are full or none exist for the current academic year).`
        });
      }
    } else {
      return res.status(400).json({ error: 'Provide either current_class_id or both grade_level and stream.' });
    }
    if (declaration_accepted !== true) {
      return res.status(400).json({ error: 'The declaration must be accepted.' });
    }
    if (!guardians.every(g => g && g.first_name && g.middle_name && g.last_name && g.relationship)) {
      return res.status(400).json({ error: 'Each guardian requires first_name, middle_name, last_name, and relationship.' });
    }
    if (academic.admission_type === 'TRANSFER' && !academic.previous_school_name) {
      return res.status(400).json({ error: 'Transfer students require a previous school name.' });
    }
    const previousYear = await previousAcademicYear();

    const dob = new Date(student.date_of_birth);
    if (isNaN(dob.getTime())) {
      return res.status(400).json({ error: 'Invalid date_of_birth.' });
    }
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setFullYear(cutoff.getFullYear() - 14);
    if (dob.getTime() > cutoff.getTime()) {
      return res.status(400).json({ error: 'Student must be at least 14 years old on the registration date.' });
    }

    // Enforce schema column lengths (VarChar limits) with clear errors
    const studentFieldLimits = {
      student_phone: 20, emergency_contact_phone: 20, student_email: 150,
      first_name: 100, middle_name: 100, last_name: 100,
      place_of_birth: 100, nationality: 50, religion: 50,
      emergency_contact_name: 100, photo_url: 500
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

    const emailBase = String(student.student_email).trim().toLowerCase();

    const result = await prisma.$transaction(async (tx) => {
      const studentNumber = await uniqueStudentNumber();
      const applicationNumber = await uniqueApplicationNumber();

      const user = await tx.user.create({
        data: {
          full_name: fullName,
          first_name: normalizeNamePart(student.first_name),
          middle_name: normalizeNamePart(student.middle_name),
          last_name: normalizeNamePart(student.last_name),
          email: String(emailBase).toLowerCase().trim(),
          phone_number: student.student_phone || null,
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
          student_number: studentNumber,
          enrollment_date: new Date(),
          current_class_id: schoolClass.class_id,
          date_of_birth: dob,
          gender,
          nationality: student.nationality || null,
          religion: student.religion || null,
          home_address: student.home_address || null,
          emergency_contact_name: student.emergency_contact_name || null,
          emergency_contact_phone: student.emergency_contact_phone || null,
          first_name: normalizeNamePart(student.first_name),
          middle_name: normalizeNamePart(student.middle_name),
          last_name: normalizeNamePart(student.last_name),
          place_of_birth: student.place_of_birth || null,
          photo_url: student.photo_url || null,
          student_phone: student.student_phone || null,
          student_email: student.student_email || null
        }
      });

      const parentResults = [];
      for (const [index, guardian] of guardians.entries()) {
        const found = await findOrCreateParent(guardian, tx);
        if (found.error) throw Object.assign(new Error(found.error), { statusCode: 400 });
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
          declaration_accepted: true
        }
      });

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
    }, { timeout: 15000 });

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
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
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
          student_number: a.student.student_number,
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

    res.json({ success: true, data: application });
  } catch (error) {
    logError('Get application error:', error);
    res.status(500).json({ error: 'Unable to fetch the application.' });
  }
};

/**
 * POST /api/admissions/applications/:id/documents
 * Multipart upload: file + document_type (+ optional academic_year, previous_school_name)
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
    if (!req.file) {
      return res.status(400).json({ error: 'A photo file is required.' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const mimeOk = ['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype);
    const extOk = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
    if (!mimeOk || !extOk) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Only JPG, JPEG, PNG, and WEBP images are allowed.' });
    }
    if (req.file.size >= MAX_PHOTO_FILE_SIZE) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Photo must be smaller than 5 MB.' });
    }

    const photoUrl = `/uploads/photos/${req.file.filename}`;
    await prisma.student.update({
      where: { student_id: application.student.student_id },
      data: { photo_url: photoUrl }
    });

    res.json({ success: true, data: { photo_url: photoUrl } });
  } catch (error) {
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
    if (!canVerifyDocuments(req)) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const documentId = parseInt(req.params.documentId, 10);
    const { comment } = req.body || {};

    if ((status === 'REJECTED' || status === 'CORRECTION_REQUIRED') && !comment) {
      return res.status(400).json({ error: 'A comment/reason is required.' });
    }

    const document = await prisma.studentDocument.update({
      where: { document_id: documentId },
      data: {
        verification_status: status,
        verification_comment: comment || null,
        verified_by: req.user.user_id,
        verified_at: new Date()
      }
    });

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

    const previousYear = application.previous_academic_year || await previousAcademicYear();
    if (application.previous_academic_year && application.previous_academic_year !== previousYear) {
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
            must_change_password: true,
            temporary_password_expires_at: expiresAt
          }
        });
        parentCredentials.push({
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
    }, { timeout: 15000 });

    const credentialDelivery = [];
    if (!isEmailConfigured()) {
      credentialDelivery.push({
        role: 'STUDENT',
        email: application.student.user.email,
        status: 'FAILED',
        reason: 'Email service is not configured.'
      });
      for (const credential of parentCredentials) {
        credentialDelivery.push({
          role: 'PARENT',
          email: credential.email,
          status: 'FAILED',
          reason: 'Email service is not configured.'
        });
      }
    } else {
      try {
        await sendCredentialsEmail(
          application.student.user.email,
          application.student.user.full_name,
          studentPassword,
          'STUDENT'
        );
        credentialDelivery.push({
          role: 'STUDENT',
          email: application.student.user.email,
          status: 'SENT'
        });
      } catch (err) {
        logError('Student credential email failed', err);
        credentialDelivery.push({
          role: 'STUDENT',
          email: application.student.user.email,
          status: 'FAILED',
          reason: 'Credential email could not be delivered.'
        });
      }
      for (const credential of parentCredentials) {
        try {
          await sendCredentialsEmail(
            credential.email,
            credential.full_name,
            credential.password,
            'PARENT'
          );
          credentialDelivery.push({
            role: 'PARENT',
            email: credential.email,
            status: 'SENT'
          });
        } catch (err) {
          logError('Parent credential email failed', err);
          credentialDelivery.push({
            role: 'PARENT',
            email: credential.email,
            status: 'FAILED',
            reason: 'Credential email could not be delivered.'
          });
        }
      }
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

    if (recipient === 'ALL' || recipient === 'STUDENT') {
      const password = generateTempPassword();
      const passwordHash = await bcrypt.hash(password, 10);
      await prisma.user.update({
        where: { user_id: application.student.user_id },
        data: {
          password_hash: passwordHash,
          must_change_password: true,
          temporary_password_expires_at: expiresAt
        }
      });
      try {
        await sendCredentialsEmail(
          application.student.user.email,
          application.student.user.full_name,
          password,
          'STUDENT'
        );
        deliveries.push({ role: 'STUDENT', email: application.student.user.email, status: 'SENT' });
      } catch (error) {
        logError('Student credential resend failed', error);
        deliveries.push({
          role: 'STUDENT',
          email: application.student.user.email,
          status: 'FAILED',
          reason: 'Credential email could not be delivered.'
        });
      }
    }

    if (recipient === 'ALL' || recipient === 'PARENT') {
      for (const relation of application.student.student_parents) {
        const parentUser = relation.parent.user;
        const password = generateTempPassword();
        const passwordHash = await bcrypt.hash(password, 10);
        await prisma.user.update({
          where: { user_id: parentUser.user_id },
          data: {
            password_hash: passwordHash,
            must_change_password: true,
            temporary_password_expires_at: expiresAt
          }
        });
        try {
          await sendCredentialsEmail(parentUser.email, parentUser.full_name, password, 'PARENT');
          deliveries.push({ role: 'PARENT', email: parentUser.email, status: 'SENT' });
        } catch (error) {
          logError('Parent credential resend failed', error);
          deliveries.push({
            role: 'PARENT',
            email: parentUser.email,
            status: 'FAILED',
            reason: 'Credential email could not be delivered.'
          });
        }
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
            user: { select: { email: true, full_name: true } },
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
      const missing = missingRequiredDocuments(application, application.documents);
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Cannot approve: required documents are not verified: ${missing.join(', ')}.`
        });
      }

      await prisma.$transaction(async (tx) => {
        await tx.admissionApplication.update({
          where: { application_id: applicationId },
          data: {
            status: 'ACTIVE',
            reviewed_by: reviewerId,
            reviewed_at: new Date(),
            rejection_reason: null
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
      }, { timeout: 15000 });

      if (isEmailConfigured()) {
        if (application.student.user?.email) {
          sendAdmissionApprovedEmail(
            application.student.user.email,
            application.student.user.full_name,
            'STUDENT'
          ).catch(err => logError('Student approval email failed', err));
        }
        for (const relation of application.student.student_parents || []) {
          const parentUser = relation.parent?.user;
          if (parentUser?.email) {
            sendAdmissionApprovedEmail(
              parentUser.email,
              parentUser.full_name,
              'PARENT'
            ).catch(err => logError('Parent approval email failed', err));
          }
        }
      }

      await notifyAdmissionRoles(
        req,
        ['REGISTRAR'],
        'Admission application approved',
        `${application.student.user.full_name}'s application was approved.`,
        applicationId
      );
      return res.json({ success: true, message: 'Application approved and student account activated.' });
    }

    if (action === 'reject') {
      if (!reason) {
        return res.status(400).json({ error: 'A rejection reason is required.' });
      }
      await prisma.admissionApplication.update({
        where: { application_id: applicationId },
        data: {
          status: 'REJECTED',
          reviewed_by: reviewerId,
          reviewed_at: new Date(),
          rejection_reason: String(reason)
        }
      });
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

    const studentSelect = {
      student_id: true,
      student_number: true,
      user: { select: { full_name: true } }
    };

    const classes = await prisma.schoolClass.findMany({
      orderBy: [{ academic_year: 'desc' }, { class_name: 'asc' }],
      include: {
        students: {
          orderBy: { student_number: 'asc' },
          select: studentSelect
        }
      }
    });

    const unassigned = await prisma.student.findMany({
      where: { current_class_id: null },
      orderBy: { student_number: 'asc' },
      select: studentSelect
    });

    const mapStudent = (s) => ({
      student_id: s.student_id,
      name: s.user?.full_name || s.student_number,
      student_number: s.student_number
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
 * Update a student's profile fields (name, contact, gender, grade level, student number).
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

    const { full_name, first_name, middle_name, last_name, email, phone_number, gender, grade_level, student_number } = req.body || {};
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: { select: { user_id: true, email: true, phone_number: true } } }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    if (email && email !== student.user.email) {
      const emailTaken = await prisma.user.findFirst({
        where: { email, NOT: { user_id: student.user_id } },
        select: { user_id: true }
      });
      if (emailTaken) {
        return res.status(409).json({ error: 'Email is already in use by another account.' });
      }
    }
    if (email !== undefined && email !== null && email !== '' && !validateEmail(String(email).trim())) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }

    if (student_number && student_number !== student.student_number) {
      const numberTaken = await prisma.student.findFirst({
        where: { student_number, NOT: { student_id: studentId } },
        select: { student_id: true }
      });
      if (numberTaken) {
        return res.status(409).json({ error: 'Student number is already in use.' });
      }
    }

    const cleanPhone = phone_number !== undefined ? (String(phone_number).trim() || null) : student.user.phone_number;
    if (phone_number !== undefined && cleanPhone !== student.user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { user_id: student.user_id },
        data: {
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          full_name: buildFullName({ first_name, middle_name, last_name }),
          ...(email !== undefined && email !== null && email !== '' && { email: String(email).trim().toLowerCase() }),
          phone_number: cleanPhone
        }
      });
      return tx.student.update({
        where: { student_id: studentId },
        data: {
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          ...(student_number !== undefined && { student_number }),
          ...(gender !== undefined && { gender: gender || null }),
          ...(grade_level !== undefined && {
            grade_level: grade_level === null || grade_level === '' ? null : parseInt(grade_level, 10)
          })
        },
        include: {
          user: { select: { full_name: true, first_name: true, middle_name: true, last_name: true, email: true, phone_number: true } }
        }
      });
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

/**
 * DELETE /api/admissions/students/:studentId
 * Delete a student record and their linked user account.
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

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { student_id: true, user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await prisma.$transaction([
      prisma.student.delete({ where: { student_id: studentId } }),
      prisma.user.delete({ where: { user_id: student.user_id } })
    ]);

    res.json({ success: true, message: 'Student deleted successfully.' });
  } catch (error) {
    logError('Delete student error:', error);
    res.status(500).json({ error: 'Unable to delete student.' });
  }
};
