const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { sendCredentialsEmail, isEmailConfigured } = require('../config/mailer');
const {
  validateEmail,
  validatePassword,
  validatePhone,
  validateStudentNumber,
  validateRelationship
} = require('../middleware/validators');

/**
 * PUBLIC CONTROLLER
 * Handles public-facing data for landing page and general school information
 */

/**
 * Get School Information for Landing Page
 * GET /api/public/school-info
 */
exports.getSchoolInfo = async (req, res) => {
  try {
    // Get school profile from database
    const schoolProfile = await prisma.schoolProfile.findFirst();

    // Get basic school statistics
    const totalStudents = await prisma.student.count();
    const totalTeachers = await prisma.teacher.count();
    const totalClasses = await prisma.schoolClass.count();
    const totalDepartments = await prisma.department.count();

    // Get departments
    const departments = await prisma.department.findMany({
      where: { is_active: true },
      select: {
        department_id: true,
        name: true,
        code: true,
        description: true
      }
    });

    // Get grade levels (unique grade levels from students)
    const students = await prisma.student.findMany({
      select: { grade_level: true },
      distinct: ['grade_level']
    });

    const gradeLevels = students
      .map(s => s.grade_level)
      .filter(g => g !== null)
      .sort((a, b) => a - b);

    res.json({
      success: true,
      data: {
        school_name: schoolProfile?.school_name || 'Yekatit 25/67 Secondary School',
        school_name_amharic: 'የካቲት 25/67 ትምህርት ቤት',
        tagline: schoolProfile?.motto || 'Building Knowledge. Inspiring Character. Shaping the Future.',
        mission: schoolProfile?.vision_statement || 'To provide quality education through effective teaching, modern learning approaches, strong ethical values, and meaningful collaboration between students, teachers, parents, and the wider community.',
        vision: schoolProfile?.vision_statement,
        grades_offered: schoolProfile?.grades_offered,
        school_type: schoolProfile?.school_type,
        established_date: schoolProfile?.established_date,
        principal_name: schoolProfile?.principal_name,
        student_capacity: schoolProfile?.student_capacity,
        current_term: schoolProfile?.current_term,
        statistics: {
          total_students: totalStudents,
          total_teachers: totalTeachers,
          total_classes: totalClasses,
          total_departments: totalDepartments
        },
        departments,
        grade_levels: gradeLevels
      }
    });
  } catch (error) {
    console.error('Error fetching school info:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch school information'
    });
  }
};

/**
 * Get Academic Programs for Landing Page
 * GET /api/public/academic-programs
 */
exports.getAcademicPrograms = async (req, res) => {
  try {
    // Get school profile to check grades offered
    const schoolProfile = await prisma.schoolProfile.findFirst();
    
    // Parse grades_offered - it might be a string like "9-12" or an array
    let gradesOffered = [9, 10, 11, 12];
    if (schoolProfile?.grades_offered) {
      if (Array.isArray(schoolProfile.grades_offered)) {
        gradesOffered = schoolProfile.grades_offered;
      } else if (typeof schoolProfile.grades_offered === 'string') {
        // Parse string like "9-12" into [9, 10, 11, 12]
        const match = schoolProfile.grades_offered.match(/(\d+)-(\d+)/);
        if (match) {
          const start = parseInt(match[1]);
          const end = parseInt(match[2]);
          gradesOffered = [];
          for (let i = start; i <= end; i++) {
            gradesOffered.push(i);
          }
        }
      }
    }

    // Get subjects by grade level
    const subjects = await prisma.subject.findMany({
      where: {
        grade_levels: {
          isEmpty: false
        }
      },
      select: {
        subject_id: true,
        subject_name: true,
        subject_code: true,
        credit_hour: true,
        department: true,
        grade_levels: true
      }
    });

    // Group subjects by grade level
    const programsByGrade = {};
    subjects.forEach(subject => {
      subject.grade_levels.forEach(grade => {
        if (!programsByGrade[grade]) {
          programsByGrade[grade] = {
            grade: `Grade ${grade}`,
            subjects: []
          };
        }
        programsByGrade[grade].subjects.push({
          subject_id: subject.subject_id,
          subject_name: subject.subject_name,
          subject_code: subject.subject_code,
          credit_hour: subject.credit_hour,
          department: subject.department
        });
      });
    });

    // Use grades from school profile or default to 9-12
    const grades = gradesOffered.length > 0 ? gradesOffered : [9, 10, 11, 12];
    const result = grades.map(grade => {
      const program = programsByGrade[grade] || { grade: `Grade ${grade}`, subjects: [] };
      
      // Add descriptions based on grade level
      const descriptions = {
        9: 'Strong foundation for secondary education, with emphasis on core academic subjects and study skills.',
        10: 'Development of deeper subject knowledge, critical thinking, and preparation for national academic requirements.',
        11: 'Advanced academic preparation and development of skills required for higher education and future careers.',
        12: 'Focused preparation for higher education, examinations, and transition into university or professional pathways.'
      };

      return {
        ...program,
        description: descriptions[grade] || ''
      };
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching academic programs:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch academic programs'
    });
  }
};

/**
 * Get Contact Information for Landing Page
 * GET /api/public/contact-info
 */
exports.getContactInfo = async (req, res) => {
  try {
    // Get school profile from database
    const schoolProfile = await prisma.schoolProfile.findFirst();

    res.json({
      success: true,
      data: {
        school_name: schoolProfile?.school_name || 'Yekatit 25/67 Secondary School',
        address: schoolProfile?.address || '[Official School Address]',
        phone: schoolProfile?.phone_number || '[Official Phone Number]',
        email: schoolProfile?.email || 'info@yekatit25-67.edu',
        tagline: schoolProfile?.motto || 'Building Knowledge. Inspiring Character. Shaping the Future.',
        school_code: schoolProfile?.school_code,
        woreda: schoolProfile?.woreda,
        zone: schoolProfile?.zone,
        region: schoolProfile?.region
      }
    });
  } catch (error) {
    console.error('Error fetching contact info:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch contact information'
    });
  }
};

/**
 * Get School Classes for the public registration form
 * GET /api/public/classes
 */
exports.getPublicClasses = async (req, res) => {
  try {
    const classes = await prisma.schoolClass.findMany({
      select: {
        class_id: true,
        class_name: true,
        academic_year: true
      },
      orderBy: { class_name: 'asc' }
    });

    res.json({
      success: true,
      data: classes
    });
  } catch (error) {
    console.error('Error fetching public classes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch classes'
    });
  }
};

/**
 * Get Department names for the public registration form
 * GET /api/public/departments
 */
exports.getPublicDepartments = async (req, res) => {
  try {
    const departments = await prisma.department.findMany({
      select: { name: true },
      orderBy: { name: 'asc' }
    });

    res.json({
      success: true,
      data: departments.map(d => d.name)
    });
  } catch (error) {
    console.error('Error fetching public departments:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch departments'
    });
  }
};

/**
 * Register a new Student or Parent account without authentication
 * POST /api/public/register
 */
exports.registerPublicUser = async (req, res) => {
  try {
    const {
      full_name,
      email,
      phone_number,
      password,
      role,
      student_number,
      enrollment_date,
      current_class_id,
      date_of_birth,
      gender,
      relationship,
      address,
      preferred_language
    } = req.body;

    const normalizedRole = typeof role === 'string' ? role.toUpperCase() : '';

    if (!full_name || !email || !password || !normalizedRole) {
      return res.status(400).json({ error: 'full_name, email, password, and role are required.' });
    }

    const SENIOR_STAFF_ROLES = ['VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD'];
    const isSeniorStaff = SENIOR_STAFF_ROLES.includes(normalizedRole);

    if (!['STUDENT', 'PARENT', 'TEACHER', ...SENIOR_STAFF_ROLES].includes(normalizedRole)) {
      return res.status(400).json({ error: 'Public registration is only available for students, parents, teachers, and senior staff.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    if (phone_number && !validatePhone(phone_number)) {
      return res.status(400).json({ error: 'Phone number must be in the format +2519XXXXXXXX.' });
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.isValid) {
      return res.status(400).json({ error: passwordCheck.errors.join(' ') });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { user_id: true }
    });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const roleData = normalizedRole === 'STUDENT'
      ? await buildStudentData(req.body)
      : normalizedRole === 'TEACHER'
        ? await buildTeacherData(req.body)
        : isSeniorStaff
          ? await buildSeniorStaffData(req.body, normalizedRole)
          : await buildParentData(req.body);

    if (roleData.error) {
      return res.status(400).json({ error: roleData.error });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          full_name: String(full_name).trim(),
          email: normalizedEmail,
          phone_number: phone_number || null,
          password_hash,
          role: normalizedRole
        }
      });

      if (normalizedRole === 'STUDENT') {
        await tx.student.create({
          data: {
            user_id: created.user_id,
            student_number: roleData.student_number,
            enrollment_date: roleData.enrollment_date,
            current_class_id: roleData.current_class_id,
            date_of_birth: roleData.date_of_birth,
            gender: roleData.gender
          }
        });
      } else if (normalizedRole === 'TEACHER') {
        await tx.teacher.create({
          data: {
            user_id: created.user_id,
            employee_id: roleData.employee_id,
            department: roleData.department,
            degree_level: roleData.degree_level,
            gender: roleData.gender,
            age: roleData.age,
            hire_date: new Date()
          }
        });
      } else if (isSeniorStaff) {
        const staffData = {
          user: { connect: { user_id: created.user_id } },
          employee_id: roleData.employee_id,
          appointment_date: new Date()
        };
        if (normalizedRole === 'VP_ACADEMIC') {
          await tx.vPAcademic.create({ data: staffData });
        } else if (normalizedRole === 'VP_ADMINISTRATION') {
          await tx.vPAdministration.create({ data: staffData });
        } else {
          await tx.departmentHead.create({
            data: { ...staffData, department: roleData.department }
          });
        }
      } else {
        await tx.parent.create({
          data: {
            user_id: created.user_id,
            relationship: roleData.relationship,
            address: roleData.address,
            preferred_language: roleData.preferred_language
          }
        });
      }

      return created;
    });

    const credentialRoles = ['TEACHER', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD'];
    if (credentialRoles.includes(normalizedRole) && isEmailConfigured()) {
      sendCredentialsEmail(user.email, user.full_name, password, normalizedRole)
        .catch(err => console.error('Failed to send teacher credentials email:', err));
    }

    res.status(201).json({
      success: true,
      message: 'Registration successful. You can now sign in.',
      data: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(', ')
        : error.meta?.target;
      const message = target && target.includes('student_number')
        ? 'That student number is already in use.'
        : 'An account with those details already exists.';
      return res.status(409).json({ error: message });
    }
    console.error('Public registration error:', error);
    res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
  }
};

async function buildStudentData(body) {
  const studentNumber = typeof body.student_number === 'string' ? body.student_number.trim() : '';
  if (!validateStudentNumber(studentNumber)) {
    return { error: 'Student number must be in the format STU-YYYY-NNNN.' };
  }

  const enrollmentDate = body.enrollment_date ? new Date(body.enrollment_date) : new Date();
  if (isNaN(enrollmentDate.getTime())) {
    return { error: 'Enter a valid enrollment date.' };
  }

  let currentClassId = null;
  if (body.current_class_id !== undefined && body.current_class_id !== null && body.current_class_id !== '') {
    currentClassId = Number(body.current_class_id);
    if (!Number.isInteger(currentClassId)) {
      return { error: 'Select a valid class.' };
    }
    const classExists = await prisma.schoolClass.findUnique({
      where: { class_id: currentClassId },
      select: { class_id: true }
    });
    if (!classExists) {
      return { error: 'The selected class no longer exists.' };
    }
  }

  const dateOfBirth = body.date_of_birth ? new Date(body.date_of_birth) : null;
  if (dateOfBirth && isNaN(dateOfBirth.getTime())) {
    return { error: 'Enter a valid date of birth.' };
  }

  const gender = body.gender ? String(body.gender).toUpperCase() : null;
  if (gender && !['MALE', 'FEMALE'].includes(gender)) {
    return { error: 'Select a valid gender.' };
  }

  return {
    student_number: studentNumber,
    enrollment_date: enrollmentDate,
    current_class_id: currentClassId,
    date_of_birth: dateOfBirth,
    gender
  };
}

async function buildTeacherData(body) {
  const employeeId = typeof body.employee_id === 'string' ? body.employee_id.trim() : '';
  if (!employeeId) {
    return { error: 'Employee ID is required for teacher registration.' };
  }
  if (employeeId.length > 20) {
    return { error: 'Employee ID must be 20 characters or fewer.' };
  }

  const existingTeacher = await prisma.teacher.findUnique({
    where: { employee_id: employeeId },
    select: { teacher_id: true }
  });
  if (existingTeacher) {
    return { error: 'That employee ID is already in use.' };
  }

  const department = body.department ? String(body.department).trim() : null;

  const allowedDegrees = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
  const degreeLevel = body.qualification
    ? String(body.qualification).toUpperCase()
    : null;
  if (degreeLevel && !allowedDegrees.includes(degreeLevel)) {
    return { error: 'Select a valid qualification.' };
  }

  const gender = body.gender ? String(body.gender).toUpperCase() : null;
  if (gender && !['MALE', 'FEMALE', 'OTHER'].includes(gender)) {
    return { error: 'Select a valid gender.' };
  }

  const age = body.age ? Number(body.age) : null;
  if (age !== null && (!Number.isInteger(age) || age < 18 || age > 100)) {
    return { error: 'Enter a valid age.' };
  }

  return {
    employee_id: employeeId,
    department: department || null,
    degree_level: degreeLevel,
    gender,
    age
  };
}

async function buildSeniorStaffData(body, role) {
  const employeeId = typeof body.employee_id === 'string' ? body.employee_id.trim() : '';
  if (!employeeId) {
    return { error: 'Employee ID is required for staff registration.' };
  }
  if (employeeId.length > 20) {
    return { error: 'Employee ID must be 20 characters or fewer.' };
  }

  const model = role === 'VP_ACADEMIC'
    ? prisma.vPAcademic
    : role === 'VP_ADMINISTRATION'
      ? prisma.vPAdministration
      : prisma.departmentHead;

  const existing = await model.findUnique({
    where: { employee_id: employeeId },
    select: { user_id: true }
  });
  if (existing) {
    return { error: 'That employee ID is already in use.' };
  }

  return {
    employee_id: employeeId,
    department: role === 'DEPARTMENT_HEAD' && body.department
      ? String(body.department).trim()
      : null
  };
}

async function buildParentData(body) {
  if (!validateRelationship(body.relationship)) {
    return { error: 'Select a valid relationship.' };
  }

  const allowedLanguages = ['English', 'Amharic'];
  const preferredLanguage = allowedLanguages.includes(body.preferred_language)
    ? body.preferred_language
    : 'English';

  return {
    relationship: body.relationship,
    address: body.address ? String(body.address).trim() : null,
    preferred_language: preferredLanguage
  };
}
