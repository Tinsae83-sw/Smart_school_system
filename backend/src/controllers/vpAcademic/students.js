const { bcrypt, prisma, logError, ALLOWED_GENDERS, generateStrongPassword, parsePositiveInt, parseValidDate, normalizeTrimmedString, normalizeNamePart, validateSplitName, buildFullName, validatePhone, validateEmail, getVPAcademicId } = require('./shared');


// ==================== STUDENT MANAGEMENT ====================

/**
 * Register New Student
 * POST /api/vp-academic/students/register
 */
async function registerStudent(req, res) {
  try {
    const {
      // Personal Information
      first_name,
      middle_name,
      last_name,
      date_of_birth,
      gender,
      nationality,
      religion,
      home_address,
      
      // Contact Information
      email,
      phone_number,
      emergency_contact_name,
      emergency_contact_phone,
      
      // Academic Information
      grade_level,
      department_id,
      admission_date,
      
      // Guardian/Parent Information
      guardian_name,
      guardian_first_name,
      guardian_middle_name,
      guardian_last_name,
      relationship,
      guardian_phone,
      guardian_email,
      guardian_password,
      
      // System Settings
      username,
      password,
      send_credentials,
      terms_agreed,
      
      // Legacy fields for compatibility
      full_name,
      student_number,
      current_class_id
    } = req.body;

    // Validate terms agreement
    if (!terms_agreed) {
      return res.status(400).json({ error: 'Terms and conditions must be agreed to' });
    }

    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    if (guardian_name !== undefined || (guardian_email && !validateSplitName({
      first_name: guardian_first_name,
      middle_name: guardian_middle_name,
      last_name: guardian_last_name
    }))) {
      return res.status(400).json({ error: 'Guardian first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanFirstName = normalizeNamePart(first_name);
    const cleanMiddleName = normalizeNamePart(middle_name);
    const cleanLastName = normalizeNamePart(last_name);
    const cleanEmail = normalizeTrimmedString(email)?.toLowerCase();
    const cleanGender = gender ? normalizeTrimmedString(gender).toUpperCase() : null;

    if (!cleanEmail || !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Valid student email address is required' });
    }
    const existingStudentEmail = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingStudentEmail) {
      return res.status(400).json({ error: 'A user with this email already exists' });
    }
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Gender must be MALE or FEMALE' });
    }
    for (const [label, phone] of [['Student phone', phone_number], ['Emergency contact phone', emergency_contact_phone], ['Guardian phone', guardian_phone]]) {
      if (phone && !validatePhone(normalizeTrimmedString(phone))) {
        return res.status(400).json({ error: `${label} must use the format +251[79]XXXXXXXX.` });
      }
    }
    if (guardian_email && !validateEmail(normalizeTrimmedString(guardian_email))) {
      return res.status(400).json({ error: 'Guardian email format is invalid' });
    }
    if (grade_level !== undefined && grade_level !== null && grade_level !== '') {
      const parsedGrade = parsePositiveInt(grade_level);
      if (!parsedGrade || parsedGrade < 1 || parsedGrade > 12) {
        return res.status(400).json({ error: 'Grade level must be between 1 and 12' });
      }
    }

    // Validate age (minimum 12 years)
    if (date_of_birth) {
      const birthDate = parseValidDate(date_of_birth);
      if (!birthDate) {
        return res.status(400).json({ error: 'Valid date of birth is required' });
      }
      const minAgeDate = new Date();
      minAgeDate.setFullYear(minAgeDate.getFullYear() - 12);
      if (birthDate > minAgeDate) {
        return res.status(400).json({ error: 'Student must be at least 12 years old' });
      }
    }

    // Auto-assign student to class based on grade level (max 40 per section)
    let assignedClassId = null;
    if (grade_level) {
      // Find all classes for this grade level
      const gradeClasses = await prisma.schoolClass.findMany({
        where: {
          class_name: {
            contains: grade_level.toString()
          }
        },
        include: {
          _count: {
            select: { students: true }
          }
        }
      });

      // Find a class with less than 40 students
      const availableClass = gradeClasses.find(cls => cls._count.students < 40);

      if (availableClass) {
        assignedClassId = availableClass.class_id;
      } else {
        // Create a new section for this grade
        const nextSectionLetter = String.fromCharCode(65 + gradeClasses.length); // A, B, C...
        const newClassName = `Grade ${grade_level}${nextSectionLetter}`;
        
        // Find a teacher for this grade
        const teacher = await prisma.teacher.findFirst({
          where: {
            grade_levels: {
              has: parseInt(grade_level)
            }
          },
          include: {
            user: true
          }
        });

        const newClass = await prisma.schoolClass.create({
          data: {
            class_name: newClassName,
            academic_year: new Date().getFullYear().toString(),
            homeroom_teacher_id: teacher?.teacher_id || null
          }
        });

        assignedClassId = newClass.class_id;
      }
    }

    // Generate username if not provided
    const generatedUsername = username || `${cleanFirstName.toLowerCase()}.${cleanLastName.toLowerCase()}`;
    
    // Generate password if not provided
    const defaultPassword = password || 'Student123!';
    const password_hash = await bcrypt.hash(defaultPassword, 10);

    // Combine name parts for full_name
    const fullName = buildFullName({ first_name: cleanFirstName, middle_name: cleanMiddleName, last_name: cleanLastName });

    const { user, student } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: fullName,
          first_name: cleanFirstName,
          middle_name: cleanMiddleName,
          last_name: cleanLastName,
          email: cleanEmail,
          phone_number: normalizeTrimmedString(phone_number) || null,
          password_hash,
          role: 'STUDENT',
          is_active: true
        }
      });
      const createdStudent = await tx.student.create({
        data: {
          user_id: createdUser.user_id,
          first_name: cleanFirstName,
          middle_name: cleanMiddleName,
          last_name: cleanLastName,
          student_number: normalizeTrimmedString(student_number) || `STU${Date.now()}`,
          enrollment_date: admission_date ? new Date(admission_date) : new Date(),
          current_class_id: assignedClassId,
          department_id: department_id ? parsePositiveInt(department_id) : null,
          grade_level: grade_level ? parsePositiveInt(grade_level) : null,
          date_of_birth: date_of_birth ? parseValidDate(date_of_birth) : null,
          gender: cleanGender,
          nationality: normalizeTrimmedString(nationality) || null,
          religion: normalizeTrimmedString(religion) || null,
          home_address: normalizeTrimmedString(home_address) || null,
          emergency_contact_name: normalizeTrimmedString(emergency_contact_name) || null,
          emergency_contact_phone: normalizeTrimmedString(emergency_contact_phone) || null
        }
      });
      return { user: createdUser, student: createdStudent };
    });

    // Create parent/guardian record if provided
    if (guardian_email) {
      // Check if parent already exists by email
      const existingParentUser = await prisma.user.findFirst({
        where: {
          email: normalizeTrimmedString(guardian_email).toLowerCase(),
          role: 'PARENT'
        }
      });

      let parent;

      if (existingParentUser) {
        // Parent exists, get their parent record
        parent = await prisma.parent.findFirst({
          where: { user_id: existingParentUser.user_id }
        });

        // Update parent information if needed
        if (parent) {
          await prisma.parent.update({
            where: { parent_id: parent.parent_id },
            data: {
              relationship,
              address: home_address
            }
          });
        }
      } else {
        // Create new parent user account
        const parentPassword = guardian_password || 'Parent123!';
        const parentPasswordHash = await bcrypt.hash(parentPassword, 10);

        const parentUser = await prisma.user.create({
          data: {
            full_name: buildFullName({ first_name: guardian_first_name, middle_name: guardian_middle_name, last_name: guardian_last_name }),
            first_name: normalizeNamePart(guardian_first_name),
            middle_name: normalizeNamePart(guardian_middle_name),
            last_name: normalizeNamePart(guardian_last_name),
            email: normalizeTrimmedString(guardian_email).toLowerCase(),
            phone_number: guardian_phone,
            password_hash: parentPasswordHash,
            role: 'PARENT',
            is_active: true
          }
        });

        // Create parent record
        parent = await prisma.parent.create({
          data: {
            user_id: parentUser.user_id,
            relationship,
            address: home_address
          }
        });
      }

      // Link parent to student using StudentParent junction table
      // Check if relationship already exists
      const existingRelationship = await prisma.studentParent.findFirst({
        where: {
          student_id: student.student_id,
          parent_id: parent.parent_id
        }
      });

      if (!existingRelationship) {
        await prisma.studentParent.create({
          data: {
            student_id: student.student_id,
            parent_id: parent.parent_id,
            relationship
          }
        });
      }
    }

    return res.json({
      message: 'Student registered successfully',
      student,
      username: generatedUsername,
      password: defaultPassword
    });
  } catch (error) {
    logError('Register student error:', error);
    
    // Handle specific Prisma errors
    if (error.code === 'P2002') {
      // Unique constraint violation
      if (error.meta?.modelName === 'User') {
        return res.status(409).json({ 
          error: 'Email already exists. Please use a different email address.' 
        });
      }
    }
    
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}


/**
 * Get Parent-Student Relationships
 * GET /api/vp-academic/parent-student-relationships
 */
async function getParentStudentRelationships(req, res) {
  try {
    // Get all parents with their students
    const parents = await prisma.parent.findMany({
      include: {
        user: true,
        student_parents: {
          include: {
            student: {
              include: {
                user: true,
                current_class: true
              }
            }
          }
        }
      }
    });

    // Transform the data to show parent with all their students
    const relationships = parents.map(parent => ({
      parent_id: parent.parent_id,
      parent_name: parent.user.full_name,
      parent_email: parent.user.email,
      parent_phone: parent.user.phone_number,
      relationship: parent.relationship,
      address: parent.address,
      students: parent.student_parents.map(sp => ({
        student_id: sp.student.student_id,
        student_name: sp.student.user.full_name,
        student_email: sp.student.user.email,
        student_number: sp.student.student_number,
        grade: sp.student.current_class?.class_name || 'Not assigned',
        relationship_to_parent: sp.relationship,
        linked_at: sp.linked_at
      }))
    }));

    return res.json(relationships);
  } catch (error) {
    logError('Get parent-student relationships error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Bulk Import Students
 * POST /api/vp-academic/students/bulk-import
 */
async function bulkImportStudents(req, res) {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'Provide at least one student record to import' });
    }

    const createdStudents = [];
    const errors = [];
    for (let idx = 0; idx < students.length; idx++) {
      const studentData = students[idx] || {};
      if (studentData.full_name !== undefined || !validateSplitName(studentData)) {
        errors.push(`Row ${idx + 1}: first_name, middle_name, and last_name are required and valid`);
        continue;
      }
      const cleanFirstName = normalizeNamePart(studentData.first_name);
      const cleanMiddleName = normalizeNamePart(studentData.middle_name);
      const cleanLastName = normalizeNamePart(studentData.last_name);
      const cleanName = buildFullName({ first_name: cleanFirstName, middle_name: cleanMiddleName, last_name: cleanLastName });
      const cleanEmail = normalizeTrimmedString(studentData.email)?.toLowerCase();
      const cleanGender = studentData.gender ? normalizeTrimmedString(studentData.gender).toUpperCase() : null;

      if (!cleanEmail || !validateEmail(cleanEmail)) {
        errors.push(`Row ${idx + 1}: a valid email is required`);
        continue;
      }
      if (studentData.phone_number && !validatePhone(normalizeTrimmedString(studentData.phone_number))) {
        errors.push(`Row ${idx + 1}: phone number must match +251[79]XXXXXXXX`);
        continue;
      }
      if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
        errors.push(`Row ${idx + 1}: gender must be MALE or FEMALE`);
        continue;
      }
      const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (existing) {
        errors.push(`Row ${idx + 1}: email ${cleanEmail} already exists`);
        continue;
      }

      const rawPassword = studentData.password || generateStrongPassword();
      const passwordHash = await bcrypt.hash(rawPassword, 10);

      const student = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            full_name: cleanName,
            first_name: cleanFirstName,
            middle_name: cleanMiddleName,
            last_name: cleanLastName,
            email: cleanEmail,
            phone_number: normalizeTrimmedString(studentData.phone_number) || null,
            password_hash: passwordHash,
            role: 'STUDENT',
            is_active: true
          }
        });
        return tx.student.create({
          data: {
            user_id: user.user_id,
            first_name: cleanFirstName,
            middle_name: cleanMiddleName,
            last_name: cleanLastName,
            student_number: normalizeTrimmedString(studentData.student_number) || `STU${Date.now()}${idx}`,
            enrollment_date: new Date(),
            current_class_id: studentData.class_id ? parsePositiveInt(studentData.class_id) : null,
            grade_level: studentData.grade_level ? parsePositiveInt(studentData.grade_level) : null,
            date_of_birth: studentData.date_of_birth ? parseValidDate(studentData.date_of_birth) : null,
            gender: cleanGender
          }
        });
      });

      createdStudents.push(student);
    }

    if (createdStudents.length === 0 && errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    return res.json({
      message: 'Bulk import completed',
      count: createdStudents.length,
      students: createdStudents,
      errors
    });
  } catch (error) {
    logError('Bulk import students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Student to Class
 * PUT /api/vp-academic/students/:id/class
 */
async function assignStudentToClass(req, res) {
  try {
    const { id } = req.params;
    const { class_id } = req.body;

    const student = await prisma.student.update({
      where: { student_id: parseInt(id) },
      data: { current_class_id: parseInt(class_id) }
    });

    return res.json(student);
  } catch (error) {
    logError('Assign student to class error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Available Grade Levels and Departments
 * GET /api/vp-academic/students/academic-options
 */
async function getAcademicOptions(req, res) {
  try {
    // Fetch all classes to extract grade levels
    const classes = await prisma.schoolClass.findMany({
      select: {
        class_name: true,
        academic_year: true
      },
      orderBy: {
        class_name: 'asc'
      }
    });

    // Fetch all departments
    const departments = await prisma.department.findMany({
      where: { is_active: true },
      select: {
        department_id: true,
        name: true,
        code: true
      },
      orderBy: {
        name: 'asc'
      }
    });

    // Extract unique grade levels (e.g., "Grade 9", "Grade 10")
    const gradeLevels = new Set();

    classes.forEach(cls => {
      const className = cls.class_name;
      // Extract grade level (e.g., "Grade 9" from "Grade 9A")
      const gradeMatch = className.match(/Grade\s+(\d+)/i);
      if (gradeMatch) {
        gradeLevels.add(gradeMatch[1]);
      }
    });

    // Convert to sorted arrays
    const sortedGradeLevels = Array.from(gradeLevels).sort((a, b) => parseInt(a) - parseInt(b));

    return res.json({
      grade_levels: sortedGradeLevels,
      departments: departments,
      classes: classes
    });
  } catch (error) {
    logError('Get academic options error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View All Students
 * GET /api/vp-academic/students
 */
async function getAllStudents(req, res) {
  try {
    const { grade_level } = req.query;

    // Build where clause for grade level filtering
    const whereClause = {};
    if (grade_level) {
      // Filter by grade level extracted from class_name (e.g., "Grade 9", "9A", "Grade 10")
      whereClause.current_class = {
        class_name: {
          contains: grade_level.toString(),
          mode: 'insensitive'
        }
      };
    }

    const students = await prisma.student.findMany({
      where: whereClause,
      include: {
        user: true,
        current_class: true,
        student_parents: {
          include: {
            parent: {
              include: {
                user: true
              }
            }
          }
        }
      },
      orderBy: {
        user: {
          full_name: 'asc'
        }
      }
    });

    // Group students by class
    const groupedStudents = students.reduce((acc, student) => {
      const className = student.current_class?.class_name || 'Unassigned';
      if (!acc[className]) {
        acc[className] = [];
      }
      acc[className].push(student);
      return acc;
    }, {});

    return res.json({
      grouped: groupedStudents,
      all: students
    });
  } catch (error) {
    logError('Get all students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Edit Student Details
 * PUT /api/vp-academic/students/:id
 */
async function editStudent(req, res) {
  try {
    const studentId = parsePositiveInt(req.params.id);
    if (!studentId) {
      return res.status(400).json({ error: 'Valid student id is required' });
    }

    const existing = await prisma.student.findUnique({
      where: { student_id: studentId },
      include: { user: true }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const { full_name, first_name, middle_name, last_name, email, phone_number, class_id, gender } = req.body;
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    const cleanFirstName = normalizeNamePart(first_name);
    const cleanMiddleName = normalizeNamePart(middle_name);
    const cleanLastName = normalizeNamePart(last_name);
    const cleanName = buildFullName({ first_name: cleanFirstName, middle_name: cleanMiddleName, last_name: cleanLastName });
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email)?.toLowerCase() : existing.user.email;
    const cleanGender = gender !== undefined ? (gender ? normalizeTrimmedString(gender).toUpperCase() : null) : existing.gender;
    const cleanPhone = phone_number !== undefined ? (normalizeTrimmedString(phone_number) || null) : existing.user.phone_number;

    if (!cleanEmail || !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    if (phone_number !== undefined && cleanPhone !== existing.user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must use the format +251[79]XXXXXXXX.' });
    }
    if (cleanEmail !== existing.user.email) {
      const dup = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (dup && dup.user_id !== existing.user_id) {
        return res.status(400).json({ error: 'Another user already uses this email address' });
      }
    }
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Gender must be MALE or FEMALE' });
    }

    const parsedClassId = class_id === undefined ? existing.current_class_id : (class_id ? parsePositiveInt(class_id) : null);
    const student = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { user_id: existing.user_id },
        data: {
          full_name: cleanName,
          first_name: cleanFirstName,
          middle_name: cleanMiddleName,
          last_name: cleanLastName,
          email: cleanEmail,
          phone_number: cleanPhone
        }
      });
      return tx.student.update({
        where: { student_id: studentId },
        data: {
          first_name: cleanFirstName,
          middle_name: cleanMiddleName,
          last_name: cleanLastName,
          current_class_id: parsedClassId,
          gender: cleanGender
        }
      });
    });

    return res.json(student);
  } catch (error) {
    logError('Edit student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Promote Students
 * POST /api/vp-academic/students/promote
 */
async function promoteStudents(req, res) {
  try {
    const { from_grade, to_grade, academic_year } = req.body;
    const fromGradeNum = parsePositiveInt(from_grade);
    const toGradeNum = parsePositiveInt(to_grade);
    if (!fromGradeNum || !toGradeNum || fromGradeNum > 12 || toGradeNum > 12) {
      return res.status(400).json({ error: 'Valid from_grade and to_grade (1-12) are required' });
    }
    if (fromGradeNum === toGradeNum) {
      return res.status(400).json({ error: 'Source and target grade levels must be different' });
    }

    const students = await prisma.student.findMany({
      where: {
        current_class: {
          class_name: { contains: from_grade.toString() }
        }
      },
      include: {
        current_class: true
      }
    });

    const targetClasses = await prisma.schoolClass.findMany({
      where: {
        class_name: { contains: to_grade.toString() },
        academic_year
      }
    });

    const promoted = [];
    for (const student of students) {
      const targetClass = targetClasses.find(c => 
        c.class_name.replace(/\d+/, to_grade.toString()) === 
        student.current_class.class_name.replace(/\d+/, to_grade.toString())
      );

      if (targetClass) {
        const updated = await prisma.student.update({
          where: { student_id: student.student_id },
          data: { current_class_id: targetClass.class_id }
        });
        promoted.push(updated);
      }
    }

    return res.json({
      message: 'Students promoted successfully',
      count: promoted.length,
      students: promoted
    });
  } catch (error) {
    logError('Promote students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Transfer Student
 * PUT /api/vp-academic/students/:id/transfer
 */
async function transferStudent(req, res) {
  try {
    const { id } = req.params;
    const { new_class_id, reason, transfer_date } = req.body;

    const student = await prisma.student.update({
      where: { student_id: parseInt(id) },
      data: { current_class_id: parseInt(new_class_id) }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Student transferred: ${reason}`,
        details: { student_id: id, new_class_id, reason, transfer_date }
      }
    });

    return res.json(student);
  } catch (error) {
    logError('Transfer student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Archive Student
 * PUT /api/vp-academic/students/:id/archive
 */
async function archiveStudent(req, res) {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    await prisma.user.update({
      where: { user_id: parseInt(id) },
      data: { is_active: false }
    });

    await prisma.auditLog.create({
      data: {
        user_id: await getVPAcademicId(req),
        action: `Student archived: ${reason}`,
        details: { student_id: id, reason }
      }
    });

    return res.json({ message: 'Student archived successfully' });
  } catch (error) {
    logError('Archive student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Student
 * DELETE /api/vp-academic/students/:id
 */
async function deleteStudent(req, res) {
  try {
    const { id } = req.params;

    // Get all parent IDs associated with this student before deletion
    const studentParents = await prisma.studentParent.findMany({
      where: { student_id: parseInt(id) },
      select: { parent_id: true }
    });

    const parentIds = studentParents.map(sp => sp.parent_id);

    // Delete student (this will cascade delete StudentParent relationships)
    await prisma.student.delete({
      where: { student_id: parseInt(id) }
    });

    // Delete parent records if they have no other students linked
    for (const parentId of parentIds) {
      const remainingStudentParents = await prisma.studentParent.findMany({
        where: { parent_id: parentId }
      });

      if (remainingStudentParents.length === 0) {
        // Parent has no other students, delete the parent record
        const parent = await prisma.parent.findUnique({
          where: { parent_id: parentId },
          select: { user_id: true }
        });

        if (parent) {
          // Delete parent (this will cascade delete Parent record and User via onDelete: Cascade)
          await prisma.parent.delete({
            where: { parent_id: parentId }
          });
        }
      }
    }

    return res.json({ message: 'Student and associated parents deleted successfully' });
  } catch (error) {
    logError('Delete student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Student Academic History
 * GET /api/vp-academic/students/:id/history
 */
async function getStudentHistory(req, res) {
  try {
    const { id } = req.params;

    const grades = await prisma.grade.findMany({
      where: {
        submission: {
          student_id: parseInt(id)
        }
      },
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    const attendance = await prisma.attendanceRecord.findMany({
      where: { student_id: parseInt(id) },
      orderBy: { date: 'desc' }
    });

    const transcripts = await prisma.transcript.findMany({
      where: { student_id: parseInt(id) }
    });

    return res.json({
      grades,
      attendance,
      transcripts
    });
  } catch (error) {
    logError('Get student history error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  registerStudent,
  getParentStudentRelationships,
  bulkImportStudents,
  assignStudentToClass,
  getAcademicOptions,
  getAllStudents,
  editStudent,
  promoteStudents,
  transferStudent,
  archiveStudent,
  deleteStudent,
  getStudentHistory,
};
