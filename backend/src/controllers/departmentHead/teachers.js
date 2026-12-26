const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');
const { validateSplitName, normalizeNamePart, buildFullName, validateEmail, validatePassword } = require('../../middleware/validators');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../../utils/accountIdentity');
const { requireActiveDepartment } = require('../../services/staffIntegrity');

// ==================== TEACHER MANAGEMENT ====================

/**
 * Get All Teachers in Department
 * GET /api/department-head/teachers
 */
async function getDepartmentTeachers(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    
    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    if (!deptHead.department) {
      return res.status(400).json({ error: 'Department Head has no department assigned' });
    }

    console.log(`Department Head ${user_id} is in department: ${deptHead.department}`);

    const teachers = await prisma.teacher.findMany({
      where: { department: deptHead.department },
      include: {
        user: {
          select: {
            full_name: true,
            email: true,
            phone_number: true,
            is_active: true
          }
        }
      }
    });

    const teacherIds = teachers.map(t => t.teacher_id);

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: { in: teacherIds } },
      include: {
        subject: {
          select: {
            subject_name: true
          }
        },
        school_class: {
          select: {
            class_name: true
          }
        }
      }
    });

    const classSubjectsByTeacher = {};
    classSubjects.forEach(cs => {
      if (!classSubjectsByTeacher[cs.teacher_id]) {
        classSubjectsByTeacher[cs.teacher_id] = [];
      }
      classSubjectsByTeacher[cs.teacher_id].push(cs);
    });

    console.log(`Found ${teachers.length} teachers in department ${deptHead.department}`);

    const teachersWithWorkload = teachers.map(teacher => {
      const teacherClassSubjects = classSubjectsByTeacher[teacher.teacher_id] || [];
      return {
        teacher_id: teacher.teacher_id,
        full_name: teacher.user.full_name,
        email: teacher.user.email,
        phone_number: teacher.user.phone_number,
        department: teacher.department,
        subjects: teacher.subjects,
        grade_levels: teacher.grade_levels,
        degree_level: teacher.degree_level,
        experience_years: teacher.experience_years,
        hire_date: teacher.hire_date,
        workload: teacherClassSubjects.length,
        classes: teacherClassSubjects.map(cs => ({
          class_name: cs.school_class.class_name,
          subject: cs.subject.subject_name
        })),
        status: teacher.user.is_active ? 'Active' : 'Inactive'
      };
    });

    res.json({
      department: deptHead.department,
      teachers: teachersWithWorkload
    });
  } catch (error) {
    logError('Error getting department teachers:', error);
    res.status(500).json({ error: 'Failed to get department teachers' });
  }
}

/**
 * Add Teaching Assistant
 * POST /api/department-head/teachers/ta
 */
async function addTeachingAssistant(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { full_name, first_name, middle_name, last_name, email, phone_number, password, subjects, grade_levels } = req.body;
    if (full_name !== undefined) {
      return res.status(400).json({ error: 'Use first_name, middle_name, and last_name; full_name is read-only.' });
    }
    if (!validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanEmail = normalizeEmail(email);
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (!validateEmail(cleanEmail) || !validatePassword(password).isValid) {
      return res.status(400).json({ error: 'A valid email and strong password are required.' });
    }
    if (phone_number && !cleanPhone) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }
    let departmentRecord;
    try {
      departmentRecord = await requireActiveDepartment(prisma, deptHead.department);
    } catch (error) {
      return res.status(error.status || 400).json({ error: error.message });
    }

    // Generate employee ID
    const employee_id = `TA${Date.now().toString().slice(-6)}`;

    // Create user and teacher
    const bcrypt = require('bcrypt');
    const password_hash = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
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
      return tx.user.create({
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
          teacher: {
            create: {
              employee_id,
              department: activeDepartment.name,
              subjects,
              grade_levels,
              degree_level: 'DIPLOMA',
              hire_date: new Date()
            }
          }
        },
        include: { teacher: true }
      });
    }, { isolationLevel: 'Serializable' });

    res.status(201).json({
      message: 'Teaching Assistant added successfully',
      teacher: {
        teacher_id: user.teacher.teacher_id,
        full_name: user.full_name,
        email: user.email,
        employee_id: user.teacher.employee_id
      }
    });
  } catch (error) {
    logError('Error adding teaching assistant:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email, phone number, or employee ID is already registered.' });
    }
    res.status(500).json({ error: 'Failed to add teaching assistant' });
  }
}

/**
 * Assign Teacher to Course — submits a pending request for VP Academic approval (UC-106).
 * POST /api/department-head/teachers/assign
 */
async function assignTeacherToCourse(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { teacher_id, class_id, subject_id, credit_hour } = req.body;

    const classId = parseInt(class_id);
    const subjectId = parseInt(subject_id);
    const teacherId = parseInt(teacher_id);

    if ([classId, subjectId, teacherId].some(isNaN)) {
      return res.status(400).json({ error: 'Valid teacher_id, class_id and subject_id are required' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if teacher is in department
    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: teacherId }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(400).json({ error: 'Teacher not found in your department' });
    }

    const [schoolClass, subject] = await Promise.all([
      prisma.schoolClass.findUnique({ where: { class_id: classId } }),
      prisma.subject.findUnique({ where: { subject_id: subjectId } }),
    ]);

    if (!schoolClass) {
      return res.status(404).json({ error: 'Class not found' });
    }
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' });
    }
    if (schoolClass.is_active === false) {
      return res.status(400).json({ error: 'This class is deactivated and cannot receive new course assignments' });
    }

    const academicYear = schoolClass.academic_year;

    // Prevent duplicate pending requests and duplicate approved offerings.
    const [pendingRequest, existingOffering] = await Promise.all([
      prisma.courseAssignmentRequest.findFirst({
        where: { class_id: classId, subject_id: subjectId, status: 'PENDING' },
      }),
      prisma.classSubject.findUnique({
        where: { class_id_subject_id: { class_id: classId, subject_id: subjectId } },
      }),
    ]);

    if (pendingRequest) {
      return res.status(409).json({ error: 'An assignment request for this class and subject is already pending VP Academic approval' });
    }
    if (existingOffering) {
      if (existingOffering.teacher_id === teacherId) {
        return res.status(409).json({ error: 'This teacher is already assigned to this class and subject' });
      }
      return res.status(409).json({ error: 'This class already has a teacher assigned to this subject' });
    }

    // Soft qualification compatibility check (teacher profile subjects/grade levels).
    const warnings = [];
    const teacherSubjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    if (teacherSubjects.length > 0 &&
        !teacherSubjects.some((s) => String(s).trim().toLowerCase() === String(subject.subject_name).trim().toLowerCase())) {
      warnings.push(`Teacher profile does not list "${subject.subject_name}" among their subjects`);
    }
    const teacherGrades = Array.isArray(teacher.grade_levels) ? teacher.grade_levels : [];
    if (teacherGrades.length > 0 && schoolClass.grade_level &&
        !teacherGrades.includes(Number(schoolClass.grade_level))) {
      warnings.push(`Teacher profile does not list grade level ${schoolClass.grade_level}`);
    }

    const parsedCreditHour = Number(credit_hour);
    const request = await prisma.courseAssignmentRequest.create({
      data: {
        teacher_id: teacherId,
        class_id: classId,
        subject_id: subjectId,
        academic_year: academicYear,
        credit_hour: Number.isFinite(parsedCreditHour) && parsedCreditHour > 0 ? Math.round(parsedCreditHour) : 3,
        status: 'PENDING',
        qualification_warning: warnings.length ? warnings.join('; ').slice(0, 500) : null,
        requested_by: user_id,
        requested_by_role: 'DEPARTMENT_HEAD',
      },
      include: {
        teacher: { include: { user: { select: { full_name: true } } } },
        subject: true,
        school_class: true,
      },
    });

    res.status(201).json({
      message: 'Assignment request submitted. It will take effect after VP Academic approval.',
      status: 'PENDING_APPROVAL',
      request,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'An identical assignment request already exists' });
    }
    logError('Error requesting course assignment:', error);
    res.status(500).json({ error: 'Failed to submit course assignment request' });
  }
}

/**
 * List course assignment requests for the department head's department (UC-106).
 * GET /api/department-head/course-assignments?status=
 */
async function getCourseAssignmentRequests(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id },
    });

    if (!deptHead || !deptHead.department) {
      return res.status(400).json({ error: 'Department Head has no department assigned' });
    }

    const status = String(req.query.status || '').toUpperCase();
    const where = {
      teacher: { department: deptHead.department },
      ...(['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? { status } : {}),
    };

    const requests = await prisma.courseAssignmentRequest.findMany({
      where,
      include: {
        teacher: {
          select: {
            teacher_id: true,
            department: true,
            user: { select: { user_id: true, full_name: true } },
          },
        },
        subject: { select: { subject_id: true, subject_name: true, subject_code: true } },
        school_class: {
          select: { class_id: true, class_name: true, academic_year: true, grade_level: true },
        },
        class_subject: { select: { class_subject_id: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });

    res.json({ department: deptHead.department, requests });
  } catch (error) {
    logError('Error listing course assignment requests:', error);
    res.status(500).json({ error: 'Failed to load course assignment requests' });
  }
}

/**
 * Get Teacher Performance Overview
 * GET /api/department-head/teachers/:id/performance
 */
async function getTeacherPerformance(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: parseInt(id) },
      include: { user: true }
    });

    if (!teacher || teacher.department !== deptHead.department) {
      return res.status(404).json({ error: 'Teacher not found in your department' });
    }

    // Get grades for this teacher
    const grades = await prisma.grade.findMany({
      where: {
        teacher: { teacher_id: parseInt(id) }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true, school_class: true }
                }
              }
            }
          }
        }
      }
    });

    const avgScore = grades.length > 0 
      ? grades.reduce((sum, g) => sum + Number(g.score), 0) / grades.length 
      : 0;

    // Get attendance records marked by this teacher
    const attendanceRecords = await prisma.attendanceRecord.count({
      where: { recorded_by: parseInt(id) }
    });

    res.json({
      teacher_id: teacher.teacher_id,
      full_name: teacher.user.full_name,
      average_score: Math.round(avgScore),
      total_grades: grades.length,
      attendance_records_marked: attendanceRecords,
      performance_score: Math.round((avgScore / 100) * 100)
    });
  } catch (error) {
    logError('Error getting teacher performance:', error);
    res.status(500).json({ error: 'Failed to get teacher performance' });
  }
}

module.exports = {
  getDepartmentTeachers,
  addTeachingAssistant,
  assignTeacherToCourse,
  getCourseAssignmentRequests,
  getTeacherPerformance,
};
