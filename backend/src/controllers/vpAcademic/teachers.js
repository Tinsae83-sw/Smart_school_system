const { bcrypt, prisma, generateEmployeeId, logError, ALLOWED_GENDERS, generateStrongPassword, parsePositiveInt, parseNonNegativeInt, normalizeTrimmedString, normalizeNamePart, validateSplitName, buildFullName, validateStaffBase, getVPAcademicId } = require('./shared');
const { canStaffEndpointMutate } = require('../../utils/roleProtection');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../../utils/accountIdentity');
const { domainCanReceiveMail, DOMAIN_REJECT_MESSAGE } = require('../../utils/emailDomainCheck');
const { requireActiveDepartment } = require('../../services/staffIntegrity');
const { sendAndRecordCredentials, encryptTemporaryPassword } = require('../../services/credentialDeliveryService');


// ==================== TEACHER MANAGEMENT ====================

/**
 * Register New Teacher
 * POST /api/vp-academic/teachers/register
 */
async function registerTeacher(req, res) {
  try {
    const {
      full_name,
      first_name,
      middle_name,
      last_name,
      email,
      phone_number,
      password,
      department,
      degree_level,
      gender,
      age,
      experience_years,
      grade_levels,
      subjects
    } = req.body;

    const baseErrors = validateStaffBase({ full_name, first_name, middle_name, last_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (phone_number && !cleanPhone) {
      return res.status(400).json({ error: 'Phone number must use the format +251[79]XXXXXXXX.' });
    }

    const cleanName = buildFullName({ first_name, middle_name, last_name });
    const cleanEmail = normalizeEmail(email);
    if (!(await domainCanReceiveMail(cleanEmail))) {
      return res.status(400).json({
        error: `Email: ${DOMAIN_REJECT_MESSAGE}`,
        fieldErrors: { email: DOMAIN_REJECT_MESSAGE },
      });
    }
    let cleanDept;
    try {
      cleanDept = (await requireActiveDepartment(prisma, normalizeTrimmedString(department))).name;
    } catch (error) {
      return res.status(error.status || 400).json({ error: error.message });
    }

    const validDegrees = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    const cleanDegree = normalizeTrimmedString(degree_level).toUpperCase() || null;
    if (cleanDegree && !validDegrees.includes(cleanDegree)) {
      return res.status(400).json({ error: `Invalid degree_level. Allowed: ${validDegrees.join(', ')}.` });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    let parsedAge = null;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const a = parsePositiveInt(age);
      if (!a || a <= 20 || a > 100) {
        return res.status(400).json({ error: 'Teacher age must be greater than 20 (between 21 and 100).' });
      }
      parsedAge = a;
    }

    let parsedExp = 0;
    if (experience_years !== undefined && experience_years !== null && experience_years !== '') {
      const e = parseNonNegativeInt(experience_years);
      if (e === null || e > 60) {
        return res.status(400).json({ error: 'Experience years must be between 0 and 60.' });
      }
      parsedExp = e;
    }

    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);
    const generatedEmployeeId = await generateEmployeeId('TEACHER', new Date());

    const { user, teacher } = await prisma.$transaction(async (tx) => {
      const departmentRecord = await requireActiveDepartment(tx, cleanDept);
      const identityConflict = await findAccountIdentityConflict(tx, {
        email: cleanEmail,
        phone_number: cleanPhone,
      });
      if (identityConflict) {
        const error = new Error(identityConflict.message);
        error.status = 409;
        error.field = identityConflict.field;
        throw error;
      }
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          temporary_password_encrypted: encryptTemporaryPassword(plainPassword),
          role: 'TEACHER',
          is_active: true,
          must_change_password: true
        }
      });

      const createdTeacher = await tx.teacher.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: generatedEmployeeId,
          department: departmentRecord.name,
          degree_level: cleanDegree,
          gender: cleanGender,
          age: parsedAge,
          experience_years: parsedExp,
          grade_levels: Array.isArray(grade_levels) ? grade_levels.map(Number).filter(n => n >= 1 && n <= 12) : [],
          subjects: Array.isArray(subjects) ? subjects.map(String).filter(Boolean) : [],
          hire_date: new Date()
        }
      });

      return { user: createdUser, teacher: createdTeacher };
    }, { isolationLevel: 'Serializable' });

    const delivery = await sendAndRecordCredentials({
      userId: user.user_id,
      role: 'TEACHER',
      email: user.email,
      fullName: user.full_name,
      password: plainPassword,
      employeeId: teacher.employee_id,
      attemptedBy: req.user?.user_id || null,
    });
    const emailSent = delivery.status === 'SENT';
    const emailError = emailSent ? null : delivery.reason;

    return res.status(201).json({
      message: 'Teacher registered successfully',
      employee_id: teacher.employee_id,
      email_sent: emailSent,
      email_error: emailError,
      teacher: {
        ...teacher,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          phone_number: user.phone_number,
          is_active: user.is_active
        }
      }
    });
  } catch (error) {
    logError('Register teacher error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Register Teaching Assistant
 * POST /api/vp-academic/teachers/register-ta
 */
async function registerTeachingAssistant(req, res) {
  try {
    const {
      full_name,
      first_name,
      middle_name,
      last_name,
      email,
      phone_number,
      password,
      department,
      employee_id
    } = req.body;

    const cleanEmail = normalizeEmail(email);
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name }) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password) {
      return res.status(400).json({ error: 'first_name, middle_name, last_name, email, and password are required' });
    }
    if (phone_number && !cleanPhone) {
      return res.status(400).json({ error: 'Phone number must use the format +251[79]XXXXXXXX.' });
    }
    let departmentRecord;
    try {
      departmentRecord = await requireActiveDepartment(prisma, normalizeTrimmedString(department));
    } catch (error) {
      return res.status(error.status || 400).json({ error: error.message });
    }

    const password_hash = await bcrypt.hash(String(password), 10);
    const { teacher } = await prisma.$transaction(async (tx) => {
      const activeDepartment = await requireActiveDepartment(tx, departmentRecord.name);
      const identityConflict = await findAccountIdentityConflict(tx, {
        email: cleanEmail,
        phone_number: cleanPhone,
      });
      if (identityConflict) {
        const error = new Error(identityConflict.message);
        error.status = 409;
        error.field = identityConflict.field;
        throw error;
      }
      const createdUser = await tx.user.create({
        data: {
          full_name: buildFullName({ first_name, middle_name, last_name }),
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role: 'TEACHER',
          is_active: true,
          must_change_password: true,
        },
      });
      const createdTeacher = await tx.teacher.create({
        data: {
          user_id: createdUser.user_id,
          employee_id,
          department: activeDepartment.name,
          degree_level: 'DIPLOMA',
          hire_date: new Date(),
        },
      });
      return { user: createdUser, teacher: createdTeacher };
    }, { isolationLevel: 'Serializable' });

    return res.json({
      message: 'Teaching Assistant registered successfully',
      teacher
    });
  } catch (error) {
    logError('Register TA error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View All Teachers
 * GET /api/vp-academic/teachers
 */
async function getAllTeachers(req, res) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    const teachers = await prisma.teacher.findMany({
      skip,
      take: limit,
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            first_name: true,
            middle_name: true,
            last_name: true,
            email: true,
            phone_number: true,
            is_active: true
          }
        },
        homeroom_classes: {
          select: {
            class_id: true,
            class_name: true,
            academic_year: true
          }
        },
        class_subjects: {
          select: {
            class_subject_id: true,
            class_id: true,
            subject_id: true,
            credit_hour: true,
            subject: {
              select: {
                subject_id: true,
                subject_name: true,
                subject_code: true
              }
            },
            school_class: {
              select: {
                class_id: true,
                class_name: true
              }
            }
          }
        }
      }
    });

    const total = await prisma.teacher.count();

    return res.json({
      teachers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logError('Get all teachers error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Edit Teacher Details
 * PUT /api/vp-academic/teachers/:id
 */
async function editTeacher(req, res) {
  try {
    const teacherId = parsePositiveInt(req.params.id);
    if (!teacherId) {
      return res.status(400).json({ error: 'Invalid teacher ID.' });
    }
    // Personal identity fields (name, email, phone, gender) are managed
    // exclusively by the System Administrator via /api/admin/users; only
    // role-specific staff fields are editable here.
    const {
      department,
      degree_level,
      age,
      experience_years,
      grade_levels,
      subjects
    } = req.body;

    const existingTeacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: true }
    });
    if (!existingTeacher) {
      return res.status(404).json({ error: 'Teacher not found.' });
    }
    let departmentRecord;
    try {
      departmentRecord = await requireActiveDepartment(
        prisma,
        department === undefined ? existingTeacher.department : normalizeTrimmedString(department),
      );
    } catch (error) {
      return res.status(error.status || 400).json({ error: error.message });
    }

    let parsedAge;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const a = parsePositiveInt(age);
      if (!a || a <= 20 || a > 100) {
        return res.status(400).json({ error: 'Teacher age must be greater than 20 (between 21 and 100).' });
      }
      parsedAge = a;
    }

    let parsedExp;
    if (experience_years !== undefined && experience_years !== null && experience_years !== '') {
      const e = parseNonNegativeInt(experience_years);
      if (e === null || e > 60) {
        return res.status(400).json({ error: 'Experience years must be between 0 and 60.' });
      }
      parsedExp = e;
    }

    const teacher = await prisma.$transaction(async (tx) => {
      const activeDepartment = await requireActiveDepartment(tx, departmentRecord.name);
      return tx.teacher.update({
        where: { teacher_id: teacherId },
        data: {
          department: department === undefined ? existingTeacher.department : activeDepartment.name,
          ...(degree_level !== undefined && { degree_level: normalizeTrimmedString(degree_level).toUpperCase() || null }),
          ...(parsedAge !== undefined && { age: parsedAge }),
          ...(parsedExp !== undefined && { experience_years: parsedExp }),
          ...(Array.isArray(grade_levels) && { grade_levels: grade_levels.map(Number).filter(n => n >= 1 && n <= 12) }),
          ...(Array.isArray(subjects) && { subjects: subjects.map(String).filter(Boolean) }),
        },
        include: { user: { select: { user_id: true, full_name: true, email: true, phone_number: true, is_active: true } } },
      });
    }, { isolationLevel: 'Serializable' });

    return res.json(teacher);
  } catch (error) {
    logError('Edit teacher error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Teacher to Department
 * PUT /api/vp-academic/teachers/:id/department
 */
async function assignTeacherToDepartment(req, res) {
  try {
    const { id } = req.params;
    const { department } = req.body;
    const departmentRecord = await requireActiveDepartment(prisma, department);
    const teacher = await prisma.$transaction(async (tx) => {
      const activeDepartment = await requireActiveDepartment(tx, departmentRecord.name);
      return tx.teacher.update({
        where: { teacher_id: parseInt(id) },
        data: { department: activeDepartment.name },
      });
    }, { isolationLevel: 'Serializable' });

    return res.json(teacher);
  } catch (error) {
    logError('Assign teacher to department error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Teacher to Classes (Homeroom)
 * PUT /api/vp-academic/teachers/:id/homeroom
 */
async function assignTeacherToHomeroom(req, res) {
  try {
    const teacherId = parsePositiveInt(req.params.id);
    const classId = parsePositiveInt(req.body.class_id);
    if (!teacherId || !classId) {
      return res.status(400).json({ error: 'Valid teacher id and class_id are required' });
    }

    const schoolClass = await prisma.schoolClass.update({
      where: { class_id: classId },
      data: { homeroom_teacher_id: teacherId }
    });

    return res.json(schoolClass);
  } catch (error) {
    logError('Assign homeroom error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Teacher to Subjects
 * PUT /api/vp-academic/teachers/:id/subjects
 */
async function assignTeacherToSubjects(req, res) {
  try {
    const { id } = req.params;
    const { class_subject_ids } = req.body;

    const updates = class_subject_ids.map(class_subject_id =>
      prisma.classSubject.update({
        where: { class_subject_id },
        data: { teacher_id: parseInt(id) }
      })
    );

    await prisma.$transaction(updates);

    return res.json({ message: 'Teacher assigned to subjects successfully' });
  } catch (error) {
    logError('Assign teacher to subjects error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Remove/Transfer Teacher
 * DELETE /api/vp-academic/teachers/:id
 */
async function removeTeacher(req, res) {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const targetId = parseInt(id, 10);
    const targetUser = await prisma.user.findUnique({
      where: { user_id: targetId },
      select: { user_id: true, role: true }
    });
    if (!canStaffEndpointMutate(targetUser, ['TEACHER'])) {
      return res.status(403).json({ error: 'Only teacher accounts can be removed here.' });
    }

    await prisma.user.update({
      where: { user_id: targetId },
      data: { is_active: false }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Teacher removed: ${reason}`,
        details: { teacher_id: id, reason }
      }
    });

    return res.json({ message: 'Teacher removed successfully' });
  } catch (error) {
    logError('Remove teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Teacher Workload
 * GET /api/vp-academic/teachers/:id/workload
 */
async function getTeacherWorkload(req, res) {
  try {
    const { id } = req.params;

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: parseInt(id) },
      include: {
        school_class: true,
        subject: true
      }
    });

    const schedules = await prisma.classSchedule.findMany({
      where: { teacher_id: parseInt(id) }
    });

    return res.json({
      class_subjects: classSubjects,
      total_periods: schedules.length,
      weekly_periods: schedules.length
    });
  } catch (error) {
    logError('Get teacher workload error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Teacher Performance
 * GET /api/vp-academic/teachers/:id/performance
 */
async function getTeacherPerformance(req, res) {
  try {
    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ error: 'Invalid teacher ID' });
    }

    const teacherId = parseInt(id);

    // Check if teacher exists
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId },
      include: { user: true }
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId }
    });

    const classSubjectIds = classSubjects.map(cs => cs.class_subject_id);

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          assignment: {
            class_subject_id: { in: classSubjectIds }
          }
        }
      }
    });

    const averageScore = grades.length > 0
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length
      : 0;

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: { recorded_by: teacherId }
    });

    const peerEvaluations = await prisma.peerEvaluation.findMany({
      where: { evaluatee_id: teacherId },
      include: {
        evaluator: {
          include: {
            user: true
          }
        }
      }
    });

    return res.json({
      teacher_id: teacherId,
      teacher_name: teacher.user?.full_name || 'Unknown',
      average_grade: parseFloat(averageScore.toFixed(2)),
      total_grades_recorded: grades.length,
      attendance_records_count: attendanceRecords.length,
      peer_evaluations: peerEvaluations,
      overall_peer_score: peerEvaluations.length > 0
        ? parseFloat((peerEvaluations.reduce((sum, e) => sum + Number(e.overall_score), 0) / peerEvaluations.length).toFixed(2))
        : 0
    });
  } catch (error) {
    logError('Get teacher performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get All Teachers Performance
 * GET /api/vp-academic/teachers/performance
 */
async function getAllTeachersPerformance(req, res) {
  try {
    const teachers = await prisma.teacher.findMany({
      include: {
        user: true,
        class_subjects: {
          include: {
            subject: true
          }
        }
      }
    });

    const performanceData = await Promise.all(
      teachers.map(async (teacher) => {
        const classSubjectIds = teacher.class_subjects.map(cs => cs.class_subject_id);

        const grades = await prisma.grade.findMany({
          where: {
            submission: {
              assignment: {
                class_subject_id: { in: classSubjectIds }
              }
            }
          }
        });

        const averageScore = grades.length > 0
          ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length
          : 0;

        const passCount = grades.filter(g => Number(g.score) >= 60).length;
        const passRate = grades.length > 0 ? (passCount / grades.length) * 100 : 0;

        const totalStudents = grades.length;

        return {
          teacher_id: teacher.teacher_id,
          teacher_name: teacher.user?.full_name || 'Unknown',
          department: teacher.department || 'Unassigned',
          average_student_grade: parseFloat(averageScore.toFixed(2)),
          pass_rate: parseFloat(passRate.toFixed(2)),
          total_students: totalStudents,
          subjects_taught: teacher.class_subjects.length
        };
      })
    );

    return res.json(performanceData);
  } catch (error) {
    logError('Get all teachers performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  registerTeacher,
  registerTeachingAssistant,
  getAllTeachers,
  editTeacher,
  assignTeacherToDepartment,
  assignTeacherToHomeroom,
  assignTeacherToSubjects,
  removeTeacher,
  getTeacherWorkload,
  getTeacherPerformance,
  getAllTeachersPerformance,
};
