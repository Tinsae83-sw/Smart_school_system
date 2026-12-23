const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');
const { validateSplitName, normalizeNamePart, buildFullName, validateEmail, validatePhone, validatePassword } = require('../../middleware/validators');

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
    if (!validateEmail(email) || !validatePassword(password).isValid) {
      return res.status(400).json({ error: 'A valid email and strong password are required.' });
    }
    if (phone_number && !validatePhone(phone_number)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Generate employee ID
    const employee_id = `TA${Date.now().toString().slice(-6)}`;

    // Create user and teacher
    const bcrypt = require('bcrypt');
    const password_hash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        full_name: buildFullName({ first_name, middle_name, last_name }),
        first_name: normalizeNamePart(first_name),
        middle_name: normalizeNamePart(middle_name),
        last_name: normalizeNamePart(last_name),
        email: String(email).trim().toLowerCase(),
        phone_number: phone_number || null,
        password_hash,
        role: 'TEACHER',
        teacher: {
          create: {
            employee_id,
            department: deptHead.department,
            subjects,
            grade_levels,
            degree_level: 'DIPLOMA',
            hire_date: new Date()
          }
        }
      },
      include: { teacher: true }
    });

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
    res.status(500).json({ error: 'Failed to add teaching assistant' });
  }
}

/**
 * Assign Teacher to Course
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

    const parsedCreditHour = parseInt(credit_hour);

    // Upsert assignment atomically to avoid unique-constraint races on (class_id, subject_id)
    const assignment = await prisma.classSubject.upsert({
      where: {
        class_id_subject_id: {
          class_id: classId,
          subject_id: subjectId
        }
      },
      update: {
        teacher_id: teacherId,
        ...(parsedCreditHour > 0 ? { credit_hour: parsedCreditHour } : {})
      },
      create: {
        class_id: classId,
        subject_id: subjectId,
        teacher_id: teacherId,
        credit_hour: parsedCreditHour > 0 ? parsedCreditHour : 3
      },
      include: {
        teacher: { include: { user: true } },
        subject: true,
        school_class: true
      }
    });

    res.json({ message: 'Teacher assigned to course', assignment });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'This class is already assigned to a course offering' });
    }
    logError('Error assigning teacher to course:', error);
    res.status(500).json({ error: 'Failed to assign teacher to course' });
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
  getTeacherPerformance,
};
