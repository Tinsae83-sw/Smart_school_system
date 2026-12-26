const { prisma, generateEmployeeId, logError, ALLOWED_GENDERS, generateStrongPassword, validateSeniorStaffAge, parsePositiveInt, parseNonNegativeInt, parseValidDate, normalizeTrimmedString, normalizeNamePart, buildFullName, validatePhone, validateStaffBase, PRINCIPAL_STAFF_ROLES, NON_ACADEMIC_ROLES, getPrincipalId, recordAuditLog, deliverCredentialsEmail } = require('./shared');
const { containsUnicodeNumber } = require('../../utils/registrationRules');


// ==================== STAFF MANAGEMENT ====================

/**
 * Register Senior Staff (VP Academic, VP Admin, Department Head)
 * POST /api/principal/staff/register
 */
async function registerSeniorStaff(req, res) {
  try {
    const {
      full_name,
      first_name,
      middle_name,
      last_name,
      email,
      phone_number,
      password,
      role,
      department,
      appointment_date,
      age,
      gender
    } = req.body;

    // Validate role - only principal-manageable staff roles allowed
    if (!role || !PRINCIPAL_STAFF_ROLES.includes(role)) {
      return res.status(400).json({
        error: 'Invalid role. Principal can only register senior staff or non-academic roles (Registrar, Financial Officer, Non-Academic Staff)'
      });
    }

    const baseErrors = validateStaffBase({ first_name, middle_name, last_name, full_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }
    if (phone_number && !validatePhone(normalizeTrimmedString(phone_number))) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const ageCheck = validateSeniorStaffAge(age, { required: true });
    if (!ageCheck.valid) {
      return res.status(400).json({ error: ageCheck.error });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    const cleanName = buildFullName({ first_name, middle_name, last_name });
    const cleanEmail = normalizeTrimmedString(email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(phone_number) || null;
    const cleanDept = normalizeTrimmedString(department);

    let parsedAppointmentDate = null;
    if (appointment_date) {
      parsedAppointmentDate = parseValidDate(appointment_date);
      if (!parsedAppointmentDate) {
        return res.status(400).json({ error: 'Invalid appointment_date format' });
      }
    }

    if (role === 'DEPARTMENT_HEAD') {
      if (!cleanDept) {
        return res.status(400).json({ error: 'Department is required for Department Head registration.' });
      }
      const existingDept = await prisma.department.findUnique({
        where: { name: cleanDept }
      });
      if (!existingDept || !existingDept.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    } else if (cleanDept) {
      const existingDept = await prisma.department.findUnique({
        where: { name: cleanDept }
      });
      if (!existingDept || !existingDept.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Generate strong temporary password if not explicitly provided
    const bcrypt = require('bcrypt');
    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);

    // Auto-generate Employee ID (Year-RoleCode-Sequence)
    const registrationDate = new Date();
    const generatedEmployeeId = await generateEmployeeId(role, registrationDate);

    // Create user and role-specific record atomically
    const { user, roleRecord } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role,
          is_active: true,
          must_change_password: true
        }
      });

      let createdRoleRecord;
      if (role === 'VP_ACADEMIC') {
        createdRoleRecord = await tx.vPAcademic.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            appointment_date: parsedAppointmentDate
          }
        });
      } else if (role === 'VP_ADMINISTRATION') {
        createdRoleRecord = await tx.vPAdministration.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            appointment_date: parsedAppointmentDate
          }
        });
      } else if (role === 'DEPARTMENT_HEAD') {
        createdRoleRecord = await tx.departmentHead.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            department: cleanDept || null,
            appointment_date: parsedAppointmentDate
          }
        });

        if (cleanDept) {
          const dept = await tx.department.findUnique({
            where: { name: cleanDept }
          });

          if (dept) {
            await tx.department.update({
              where: { department_id: dept.department_id },
              data: { head_of_department_id: createdUser.user_id }
            });
          }
        }
      } else if (NON_ACADEMIC_ROLES.includes(role)) {
        createdRoleRecord = await tx.nonAcademicStaff.create({
          data: {
            user: { connect: { user_id: createdUser.user_id } },
            employee_id: generatedEmployeeId,
            role,
            department: cleanDept || null,
            hire_date: registrationDate
          }
        });
      }

      return { user: createdUser, roleRecord: createdRoleRecord };
    });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      role,
      roleRecord.employee_id
    );

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'REGISTER_SENIOR_STAFF', {
      target_user_id: user.user_id,
      employee_id: roleRecord.employee_id,
      role: user.role,
      email: user.email,
      age: ageCheck.value,
      gender: cleanGender,
      email_sent: emailResult.email_sent
    }, req);

    return res.status(201).json({
      message: `${role} registered successfully`,
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      employee_id: roleRecord.employee_id,
      age: ageCheck.value,
      email_sent: emailResult.email_sent,
      email_error: emailResult.email_error
    });
  } catch (error) {
    logError('Register senior staff error:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email or employee ID already exists' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get All Senior Staff
 * GET /api/principal/staff/senior
 */
async function getSeniorStaff(req, res) {
  try {
    const vpsAcademic = await prisma.vPAcademic.findMany({
      include: { user: true }
    });

    const vpsAdmin = await prisma.vPAdministration.findMany({
      include: { user: true }
    });

    const deptHeads = await prisma.departmentHead.findMany({
      include: { user: true }
    });

    const nonAcademicStaff = await prisma.nonAcademicStaff.findMany({
      include: { user: true }
    });

    const seniorStaff = [
      ...vpsAcademic.map(vp => ({
        ...vp.user,
        role: 'VP_ACADEMIC',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...vpsAdmin.map(vp => ({
        ...vp.user,
        role: 'VP_ADMINISTRATION',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...deptHeads.map(dh => ({
        ...dh.user,
        role: 'DEPARTMENT_HEAD',
        employee_id: dh.employee_id,
        department: dh.department,
        appointment_date: dh.appointment_date,
        status: dh.user.is_active ? 'ACTIVE' : 'INACTIVE'
      })),
      ...nonAcademicStaff.map(s => ({
        ...s.user,
        role: s.user.role,
        employee_id: s.employee_id,
        department: s.department,
        hire_date: s.hire_date,
        status: s.user.is_active ? 'ACTIVE' : 'INACTIVE'
      }))
    ];

    return res.json(seniorStaff);
  } catch (error) {
    logError('Get senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Update Senior Staff Details
 * PUT /api/principal/staff/senior/:id
 */
async function updateSeniorStaff(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid staff user ID' });
    }
    const { full_name, first_name, middle_name, last_name, email, phone_number, department } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if user is principal-manageable staff
    if (!PRINCIPAL_STAFF_ROLES.includes(user.role)) {
      return res.status(403).json({ error: 'Can only update staff managed by the principal' });
    }

    const baseErrors = validateStaffBase({ first_name, middle_name, last_name, full_name, email, phone_number, isCreate: false });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }
    const cleanPhone = phone_number !== undefined ? (normalizeTrimmedString(phone_number) || null) : user.phone_number;
    if (phone_number !== undefined && cleanPhone !== user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail !== undefined && cleanEmail !== user.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (emailTaken) {
        return res.status(409).json({ error: 'Email already registered' });
      }
    }

    const cleanDept = department !== undefined ? normalizeTrimmedString(department) : undefined;
    if (cleanDept) {
      const deptExists = await prisma.department.findUnique({ where: { name: cleanDept } });
      if (!deptExists || !deptExists.is_active) {
        return res.status(400).json({ error: `Active department "${cleanDept}" was not found.` });
      }
    }
    if (user.role === 'DEPARTMENT_HEAD' && cleanDept !== undefined && !cleanDept) {
      return res.status(400).json({ error: 'Department cannot be empty for a Department Head.' });
    }

    // Build user update data
    const userData = {};
    userData.first_name = normalizeNamePart(first_name);
    userData.middle_name = normalizeNamePart(middle_name);
    userData.last_name = normalizeNamePart(last_name);
    userData.full_name = buildFullName({ first_name, middle_name, last_name });
    if (cleanEmail !== undefined) userData.email = cleanEmail;
    if (phone_number !== undefined) userData.phone_number = cleanPhone;

    // Update user
    const updatedUser = await prisma.user.update({
      where: { user_id: userId },
      data: userData
    });

    // Update department if department head
    let updatedDepartment = null;
    if (user.role === 'DEPARTMENT_HEAD' && cleanDept !== undefined) {
      const oldDeptHead = await prisma.departmentHead.findUnique({
        where: { user_id: userId }
      });

      // Remove this user as head from old department if it existed
      if (oldDeptHead && oldDeptHead.department) {
        const oldDept = await prisma.department.findUnique({
          where: { name: oldDeptHead.department }
        });
        if (oldDept && oldDept.head_of_department_id === userId) {
          await prisma.department.update({
            where: { department_id: oldDept.department_id },
            data: { head_of_department_id: null }
          });
        }
      }

      // Update department head's department
      const updatedDeptHead = await prisma.departmentHead.update({
        where: { user_id: userId },
        data: { department: cleanDept || null }
      });
      updatedDepartment = updatedDeptHead.department;

      // If new department is provided, assign this user as head
      if (cleanDept) {
        const newDept = await prisma.department.findUnique({
          where: { name: cleanDept }
        });

        if (newDept) {
          await prisma.department.update({
            where: { department_id: newDept.department_id },
            data: { head_of_department_id: userId }
          });
        }
      }
    } else if (NON_ACADEMIC_ROLES.includes(user.role) && cleanDept !== undefined) {
      const updatedStaff = await prisma.nonAcademicStaff.update({
        where: { user_id: userId },
        data: { department: cleanDept || null }
      });
      updatedDepartment = updatedStaff.department;
    }

    // Fetch updated staff data to return
    let staffData;
    if (user.role === 'VP_ACADEMIC') {
      const vp = await prisma.vPAcademic.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...vp.user,
        role: 'VP_ACADEMIC',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (user.role === 'VP_ADMINISTRATION') {
      const vp = await prisma.vPAdministration.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...vp.user,
        role: 'VP_ADMINISTRATION',
        employee_id: vp.employee_id,
        appointment_date: vp.appointment_date,
        status: vp.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (user.role === 'DEPARTMENT_HEAD') {
      const dh = await prisma.departmentHead.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      staffData = {
        ...dh.user,
        role: 'DEPARTMENT_HEAD',
        employee_id: dh.employee_id,
        department: dh.department,
        appointment_date: dh.appointment_date,
        status: dh.user.is_active ? 'ACTIVE' : 'INACTIVE'
      };
    } else if (NON_ACADEMIC_ROLES.includes(user.role)) {
      const staff = await prisma.nonAcademicStaff.findUnique({
        where: { user_id: userId },
        include: { user: true }
      });
      if (staff) {
        staffData = {
          ...staff.user,
          role: staff.user.role,
          employee_id: staff.employee_id,
          department: staff.department,
          status: staff.user.is_active ? 'ACTIVE' : 'INACTIVE'
        };
      }
    }

    return res.json({
      message: 'Senior staff updated successfully',
      user_id: updatedUser.user_id,
      staff: staffData
    });
  } catch (error) {
    logError('Update senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Terminate/Transfer Senior Staff
 * DELETE /api/principal/staff/senior/:id
 */
async function terminateSeniorStaff(req, res) {
  try {
    const targetUserId = parsePositiveInt(req.params.id);
    if (!targetUserId) {
      return res.status(400).json({ error: 'Invalid staff user ID' });
    }
    const { reason, transfer_to } = req.body || {};

    const user = await prisma.user.findUnique({
      where: { user_id: targetUserId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!PRINCIPAL_STAFF_ROLES.includes(user.role)) {
      return res.status(403).json({ error: 'Can only terminate staff managed by the principal' });
    }

    // Create audit log
    const principalUserId = await getPrincipalId(req);
    await prisma.auditLog.create({
      data: {
        user_id: principalUserId,
        action: req.query.permanent === 'true' ? 'DELETE_SENIOR_STAFF' : 'TERMINATE_SENIOR_STAFF',
        details: {
          target_user_id: targetUserId,
          reason: normalizeTrimmedString(reason) || null,
          transfer_to: normalizeTrimmedString(transfer_to) || null
        }
      }
    });

    if (req.query.permanent === 'true') {
      try {
        await prisma.user.delete({ where: { user_id: targetUserId } });
      } catch (deleteError) {
        if (deleteError.code === 'P2003' || deleteError.code === 'P2014') {
          return res.status(409).json({
            error: 'Cannot permanently delete this staff member because they are still referenced by other records (e.g. classes, departments). Reassign those records first or deactivate instead.'
          });
        }
        throw deleteError;
      }

      return res.json({
        message: 'Staff member deleted permanently',
        user_id: targetUserId
      });
    }

    // Deactivate user
    await prisma.user.update({
      where: { user_id: targetUserId },
      data: { is_active: false }
    });

    return res.json({
      message: 'Senior staff terminated/transferred successfully',
      user_id: targetUserId
    });
  } catch (error) {
    logError('Terminate senior staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Staff Performance Summaries
 * GET /api/principal/staff/performance
 */
async function getStaffPerformance(req, res) {
  try {
    const { academic_year, term } = req.query;

    const performances = await prisma.staffPerformance.findMany({
      where: {
        academic_year: academic_year || '2024-2025',
        term: term || '1'
      }
    });

    // Attach user details (no user relation defined in schema)
    const userIds = [...new Set(performances.map(p => p.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map(u => [u.user_id, u]));

    const result = performances.map(p => ({
      ...p,
      user: userMap.get(p.user_id) || null
    }));

    return res.json(result);
  } catch (error) {
    logError('Get staff performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get All Departments
 * GET /api/principal/departments
 */
async function getDepartments(req, res) {
  try {
    const departments = await prisma.department.findMany({
      include: {
        head_of_department: {
          include: { user: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    return res.json(departments);
  } catch (error) {
    logError('Get departments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Create Department
 * POST /api/principal/departments
 */
async function createDepartment(req, res) {
  try {
    const { name, code, description, head_of_department_id } = req.body;
    const cleanName = normalizeTrimmedString(name);
    const cleanCode = normalizeTrimmedString(code).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Department name must be between 2 and 100 characters.' });
    }
    if (containsUnicodeNumber(cleanName)) {
      return res.status(400).json({ error: 'Department name must not contain numbers.' });
    }

    if (cleanCode && !/^[A-Z0-9_-]{2,20}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Department code must be 2–20 alphanumeric characters (dashes/underscores allowed).' });
    }

    if (cleanDesc.length > 500) {
      return res.status(400).json({ error: 'Department description must be 500 characters or fewer.' });
    }

    let headId = null;
    if (head_of_department_id !== undefined && head_of_department_id !== null && head_of_department_id !== '') {
      headId = parsePositiveInt(head_of_department_id);
      if (!headId) {
        return res.status(400).json({ error: 'Invalid head_of_department_id' });
      }
    }

    // Check if department name already exists
    const existingDept = await prisma.department.findUnique({
      where: { name: cleanName }
    });

    if (existingDept) {
      return res.status(409).json({ error: 'Department with this name already exists' });
    }

    // Check if code already exists (if provided)
    if (cleanCode) {
      const existingCode = await prisma.department.findUnique({
        where: { code: cleanCode }
      });

      if (existingCode) {
        return res.status(409).json({ error: 'Department with this code already exists' });
      }
    }

    const department = await prisma.department.create({
      data: {
        name: cleanName,
        code: cleanCode || null,
        description: cleanDesc || null,
        head_of_department_id: headId
      },
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.status(201).json(department);
  } catch (error) {
    logError('Create department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Update Department
 * PUT /api/principal/departments/:id
 */
async function updateDepartment(req, res) {
  try {
    const deptId = parsePositiveInt(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID' });
    }
    const { name, code, description, head_of_department_id, is_active } = req.body;

    const existingDept = await prisma.department.findUnique({
      where: { department_id: deptId }
    });

    if (!existingDept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const cleanName = name !== undefined ? normalizeTrimmedString(name) : undefined;
    const cleanCode = code !== undefined ? normalizeTrimmedString(code).toUpperCase() : undefined;
    const cleanDesc = description !== undefined ? normalizeTrimmedString(description) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 100)) {
      return res.status(400).json({ error: 'Department name must be between 2 and 100 characters.' });
    }
    if (cleanName !== undefined && containsUnicodeNumber(cleanName)) {
      return res.status(400).json({ error: 'Department name must not contain numbers.' });
    }

    if (cleanCode && !/^[A-Z0-9_-]{2,20}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Department code must be 2–20 alphanumeric characters (dashes/underscores allowed).' });
    }

    if (cleanDesc !== undefined && cleanDesc.length > 500) {
      return res.status(400).json({ error: 'Department description must be 500 characters or fewer.' });
    }

    // Check if name is being changed and if new name already exists
    if (cleanName && cleanName !== existingDept.name) {
      const nameExists = await prisma.department.findUnique({
        where: { name: cleanName }
      });

      if (nameExists) {
        return res.status(409).json({ error: 'Department with this name already exists' });
      }
    }

    // Check if code is being changed and if new code already exists
    if (cleanCode && cleanCode !== existingDept.code) {
      const codeExists = await prisma.department.findUnique({
        where: { code: cleanCode }
      });

      if (codeExists) {
        return res.status(409).json({ error: 'Department with this code already exists' });
      }
    }

    // Build update data object
    const updateData = {};
    if (cleanName !== undefined) updateData.name = cleanName;
    if (cleanCode !== undefined) updateData.code = cleanCode || null;
    if (cleanDesc !== undefined) updateData.description = cleanDesc || null;
    if (head_of_department_id !== undefined) {
      if (head_of_department_id === null || head_of_department_id === '') {
        updateData.head_of_department_id = null;
      } else {
        const headId = parsePositiveInt(head_of_department_id);
        if (!headId) {
          return res.status(400).json({ error: 'Invalid head_of_department_id' });
        }
        updateData.head_of_department_id = headId;
      }
    }
    if (is_active !== undefined) updateData.is_active = Boolean(is_active);

    const department = await prisma.department.update({
      where: { department_id: deptId },
      data: updateData,
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.json(department);
  } catch (error) {
    logError('Update department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Department
 * DELETE /api/principal/departments/:id
 */
async function deleteDepartment(req, res) {
  try {
    const deptId = parsePositiveInt(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID' });
    }

    const existingDept = await prisma.department.findUnique({
      where: { department_id: deptId }
    });

    if (!existingDept) {
      return res.status(404).json({ error: 'Department not found' });
    }

    // Check if department has any teachers
    const teachersCount = await prisma.teacher.count({
      where: { department: existingDept.name }
    });

    if (teachersCount > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete department with assigned teachers. Please reassign teachers first.' 
      });
    }

    // Soft delete by setting is_active to false
    const department = await prisma.department.update({
      where: { department_id: deptId },
      data: { is_active: false },
      include: {
        head_of_department: {
          include: { user: true }
        }
      }
    });

    return res.json({ 
      message: 'Department deactivated successfully',
      department 
    });
  } catch (error) {
    logError('Delete department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get All Teachers
 * GET /api/principal/staff/teachers
 */
async function getTeachers(req, res) {
  try {
    const teachers = await prisma.teacher.findMany({
      include: { user: true }
    });

    const teacherData = teachers.map(teacher => ({
      user_id: teacher.user.user_id,
      full_name: teacher.user.full_name,
      first_name: teacher.user.first_name,
      middle_name: teacher.user.middle_name,
      last_name: teacher.user.last_name,
      email: teacher.user.email,
      phone_number: teacher.user.phone_number,
      role: 'TEACHER',
      employee_id: teacher.employee_id,
      department: teacher.department,
      qualification: teacher.degree_level,
      years_of_experience: teacher.experience_years,
      gender: teacher.gender,
      age: teacher.age,
      status: teacher.user.is_active ? 'ACTIVE' : 'INACTIVE'
    }));

    return res.json(teacherData);
  } catch (error) {
    logError('Get teachers error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}


/**
 * Create Teacher
 * POST /api/principal/staff/teachers
 */
async function createTeacher(req, res) {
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
      qualification,
      years_of_experience,
      gender,
      age,
      hire_date
    } = req.body;

    const baseErrors = validateStaffBase({ first_name, middle_name, last_name, full_name, email, phone_number, password, isCreate: true });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }
    if (phone_number && !validatePhone(normalizeTrimmedString(phone_number))) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const cleanName = buildFullName({ first_name, middle_name, last_name });
    const cleanEmail = normalizeTrimmedString(email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(phone_number) || null;
    const cleanDept = normalizeTrimmedString(department) || null;

    const validQualifications = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    const cleanQualification = normalizeTrimmedString(qualification).toUpperCase() || null;
    if (cleanQualification && !validQualifications.includes(cleanQualification)) {
      return res.status(400).json({ error: 'Invalid qualification. Allowed: BACHELOR, MASTER, PHD, DIPLOMA, OTHER.' });
    }

    const cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
    if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
      return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
    }

    let parsedExperience = 0;
    if (years_of_experience !== undefined && years_of_experience !== null && years_of_experience !== '') {
      const exp = parseNonNegativeInt(years_of_experience);
      if (exp === null || exp > 60) {
        return res.status(400).json({ error: 'Years of experience must be an integer between 0 and 60.' });
      }
      parsedExperience = exp;
    }

    let parsedAge = null;
    if (age !== undefined && age !== null && age !== '' && Number(age) !== 0) {
      const numAge = parsePositiveInt(age);
      if (!numAge || numAge < 18 || numAge > 100) {
        return res.status(400).json({ error: 'Teacher age must be between 18 and 100.' });
      }
      parsedAge = numAge;
    }

    let parsedHireDate = null;
    if (hire_date) {
      parsedHireDate = parseValidDate(hire_date);
      if (!parsedHireDate) {
        return res.status(400).json({ error: 'Invalid hire_date format.' });
      }
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Generate strong temporary password if omitted
    const bcrypt = require('bcrypt');
    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);

    // Auto-generate Employee ID (Year-TCH-Sequence)
    const generatedEmployeeId = await generateEmployeeId('TEACHER', new Date());

    const { user, teacher } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          full_name: cleanName,
          first_name: normalizeNamePart(first_name),
          middle_name: normalizeNamePart(middle_name),
          last_name: normalizeNamePart(last_name),
          email: cleanEmail,
          phone_number: cleanPhone,
          password_hash,
          role: 'TEACHER',
          is_active: true,
          must_change_password: true
        }
      });

      const createdTeacher = await tx.teacher.create({
        data: {
          user_id: createdUser.user_id,
          employee_id: generatedEmployeeId,
          department: cleanDept,
          degree_level: cleanQualification,
          experience_years: parsedExperience,
          gender: cleanGender,
          age: parsedAge,
          hire_date: parsedHireDate
        }
      });

      return { user: createdUser, teacher: createdTeacher };
    });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      'TEACHER',
      teacher.employee_id
    );

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'CREATE_TEACHER', {
      target_user_id: user.user_id,
      employee_id: teacher.employee_id,
      email: user.email,
      department: cleanDept,
      email_sent: emailResult.email_sent
    }, req);

    return res.status(201).json({
      message: 'Teacher created successfully',
      user_id: user.user_id,
      email: user.email,
      employee_id: teacher.employee_id,
      email_sent: emailResult.email_sent,
      email_error: emailResult.email_error
    });
  } catch (error) {
    logError('Create teacher error:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email or employee ID already exists' });
    }
    return res.status(500).json({
      error: 'Internal server error',
      ...(process.env.NODE_ENV !== 'production' && { details: error.message })
    });
  }
}


/**
 * Update Teacher Details
 * PUT /api/principal/staff/teachers/:id
 */
async function updateTeacher(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid teacher user ID' });
    }
    const { full_name, first_name, middle_name, last_name, email, phone_number, department, qualification, years_of_experience, gender, age } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Can only update teachers' });
    }

    const baseErrors = validateStaffBase({ first_name, middle_name, last_name, full_name, email, phone_number, isCreate: false });
    if (baseErrors.length > 0) {
      return res.status(400).json({ error: baseErrors[0], errors: baseErrors });
    }
    const cleanPhone = phone_number !== undefined ? (normalizeTrimmedString(phone_number) || null) : user.phone_number;
    if (phone_number !== undefined && cleanPhone !== user.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail !== undefined && cleanEmail !== user.email) {
      const emailTaken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (emailTaken) {
        return res.status(409).json({ error: 'Email already registered' });
      }
    }

    const validQualifications = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    let cleanQualification;
    if (qualification !== undefined) {
      cleanQualification = normalizeTrimmedString(qualification).toUpperCase() || null;
      if (cleanQualification && !validQualifications.includes(cleanQualification)) {
        return res.status(400).json({ error: 'Invalid qualification. Allowed: BACHELOR, MASTER, PHD, DIPLOMA, OTHER.' });
      }
    }

    let cleanGender;
    if (gender !== undefined) {
      cleanGender = normalizeTrimmedString(gender).toUpperCase() || null;
      if (cleanGender && !ALLOWED_GENDERS.includes(cleanGender)) {
        return res.status(400).json({ error: 'Invalid gender. Allowed: MALE, FEMALE.' });
      }
    }

    let parsedExperience;
    if (years_of_experience !== undefined && years_of_experience !== null && years_of_experience !== '') {
      const exp = parseNonNegativeInt(years_of_experience);
      if (exp === null || exp > 60) {
        return res.status(400).json({ error: 'Years of experience must be an integer between 0 and 60.' });
      }
      parsedExperience = exp;
    }

    let parsedAge;
    if (age !== undefined) {
      if (age === null || age === '' || Number(age) === 0) {
        parsedAge = null;
      } else {
        const numAge = parsePositiveInt(age);
        if (!numAge || numAge < 18 || numAge > 100) {
          return res.status(400).json({ error: 'Teacher age must be between 18 and 100.' });
        }
        parsedAge = numAge;
      }
    }

    // Build update data object only with provided fields
    const userData = {};
    userData.first_name = normalizeNamePart(first_name);
    userData.middle_name = normalizeNamePart(middle_name);
    userData.last_name = normalizeNamePart(last_name);
    userData.full_name = buildFullName({ first_name, middle_name, last_name });
    if (cleanEmail !== undefined) userData.email = cleanEmail;
    if (phone_number !== undefined) userData.phone_number = cleanPhone;

    // Update user
    const updatedUser = await prisma.user.update({
      where: { user_id: userId },
      data: userData
    });

    // Build teacher update data
    const teacherData = {};
    if (department !== undefined) teacherData.department = normalizeTrimmedString(department) || null;
    if (qualification !== undefined) teacherData.degree_level = cleanQualification;
    if (parsedExperience !== undefined) teacherData.experience_years = parsedExperience;
    if (gender !== undefined) teacherData.gender = cleanGender;
    if (age !== undefined) teacherData.age = parsedAge;

    // Update teacher record
    const updatedTeacher = await prisma.teacher.update({
      where: { user_id: userId },
      data: teacherData
    });

    return res.json({
      message: 'Teacher updated successfully',
      user_id: updatedUser.user_id,
      staff: {
        user_id: updatedUser.user_id,
        full_name: updatedUser.full_name,
        first_name: updatedUser.first_name,
        middle_name: updatedUser.middle_name,
        last_name: updatedUser.last_name,
        email: updatedUser.email,
        phone_number: updatedUser.phone_number,
        role: 'TEACHER',
        employee_id: updatedTeacher.employee_id,
        department: updatedTeacher.department,
        qualification: updatedTeacher.degree_level,
        years_of_experience: updatedTeacher.experience_years,
        gender: updatedTeacher.gender,
        age: updatedTeacher.age,
        status: updatedUser.is_active ? 'ACTIVE' : 'INACTIVE'
      }
    });
  } catch (error) {
    logError('Update teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Teacher
 * DELETE /api/principal/staff/teachers/:id
 */
async function deleteTeacher(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid teacher user ID' });
    }

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role !== 'TEACHER') {
      return res.status(403).json({ error: 'Can only delete teachers' });
    }

    if (req.query.permanent === 'true') {
      try {
        await prisma.user.delete({ where: { user_id: userId } });
      } catch (deleteError) {
        if (deleteError.code === 'P2003' || deleteError.code === 'P2014') {
          return res.status(409).json({
            error: 'Cannot permanently delete this teacher because they are still referenced by other records (e.g. classes, subjects). Reassign those records first or deactivate instead.'
          });
        }
        throw deleteError;
      }

      return res.json({
        message: 'Teacher deleted permanently',
        user_id: userId
      });
    }

    // Deactivate user instead of deleting
    await prisma.user.update({
      where: { user_id: userId },
      data: { is_active: false }
    });

    return res.json({
      message: 'Teacher deleted successfully',
      user_id: userId
    });
  } catch (error) {
    logError('Delete teacher error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update Staff Status (activate / deactivate)
 * PATCH /api/principal/staff/senior/:id/status
 * PATCH /api/principal/staff/teachers/:id/status
 */
async function updateStaffStatus(req, res) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid staff user ID' });
    }

    const { is_active } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const allowed = user.role === 'TEACHER' || PRINCIPAL_STAFF_ROLES.includes(user.role);
    if (!allowed) {
      return res.status(403).json({ error: 'Can only update staff managed by the principal' });
    }

    const active = Boolean(is_active);
    await prisma.user.update({
      where: { user_id: userId },
      data: { is_active: active }
    });

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, active ? 'ACTIVATE_STAFF' : 'DEACTIVATE_STAFF', {
      target_user_id: userId,
      role: user.role,
      email: user.email
    }, req);

    return res.json({
      message: active ? 'Staff member activated successfully' : 'Staff member deactivated successfully',
      user_id: userId,
      status: active ? 'ACTIVE' : 'INACTIVE'
    });
  } catch (error) {
    logError('Update staff status error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  registerSeniorStaff,
  getSeniorStaff,
  updateSeniorStaff,
  terminateSeniorStaff,
  updateStaffStatus,
  getStaffPerformance,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getTeachers,
  createTeacher,
  updateTeacher,
  deleteTeacher,
};
