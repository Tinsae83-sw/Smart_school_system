const { prisma, generateEmployeeId, logError, ALLOWED_GENDERS, generateStrongPassword, validateSeniorStaffAge, parsePositiveInt, parseNonNegativeInt, parseValidDate, normalizeTrimmedString, normalizeNamePart, buildFullName, validateStaffBase, PRINCIPAL_STAFF_ROLES, NON_ACADEMIC_ROLES, getPrincipalId, recordAuditLog, deliverCredentialsEmail } = require('./shared');
const { containsUnicodeNumber } = require('../../utils/registrationRules');
const { canStaffEndpointMutate } = require('../../utils/roleProtection');
const { findAccountIdentityConflict, normalizeEmail, normalizeEthiopianPhone } = require('../../utils/accountIdentity');
const { domainCanReceiveMail, DOMAIN_REJECT_MESSAGE } = require('../../utils/emailDomainCheck');
const {
  assertActivePositionAvailable,
  requireActiveDepartment,
  assignDepartmentHead,
  renameDepartmentReferences,
} = require('../../services/staffIntegrity');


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
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (phone_number && !cleanPhone) {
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
    const cleanEmail = normalizeEmail(email);
    if (!(await domainCanReceiveMail(cleanEmail))) {
      return res.status(400).json({
        error: `Email: ${DOMAIN_REJECT_MESSAGE}`,
        fieldErrors: { email: DOMAIN_REJECT_MESSAGE },
      });
    }
    let cleanDept = normalizeTrimmedString(department);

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
      cleanDept = (await requireActiveDepartment(prisma, cleanDept)).name;
    } else if (cleanDept) {
      cleanDept = (await requireActiveDepartment(prisma, cleanDept)).name;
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
      const txDepartment = cleanDept ? await requireActiveDepartment(tx, cleanDept) : null;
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
      await assertActivePositionAvailable(tx, role);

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
            department: null,
            appointment_date: parsedAppointmentDate
          }
        });

        await assignDepartmentHead(tx, {
          departmentId: txDepartment.department_id,
          deptHeadId: createdRoleRecord.dept_head_id,
          assignedBy: req.user?.user_id || null,
          replace: false,
        });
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
    }, { isolationLevel: 'Serializable' });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      role,
      roleRecord.employee_id,
      { userId: user.user_id, attemptedBy: req.user?.user_id }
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
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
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
    // Personal identity fields (name, email, phone) are managed exclusively by
    // the System Administrator via /api/admin/users; only the department
    // assignment is editable here. ADMIN is never manageable by the principal.
    const { department } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if user is principal-manageable staff
    if (!canStaffEndpointMutate(user, PRINCIPAL_STAFF_ROLES)) {
      return res.status(403).json({ error: 'Can only update staff managed by the principal' });
    }

    const cleanDept = department !== undefined ? normalizeTrimmedString(department) : undefined;
    if (user.role === 'DEPARTMENT_HEAD' && cleanDept !== undefined && !cleanDept) {
      return res.status(400).json({ error: 'Department cannot be empty for a Department Head.' });
    }

    const updatedUser = user;

    if (cleanDept !== undefined) {
      await prisma.$transaction(async (tx) => {
        if (user.role === 'DEPARTMENT_HEAD') {
          const departmentRecord = await requireActiveDepartment(tx, cleanDept);
          const departmentHead = await tx.departmentHead.findUnique({ where: { user_id: userId } });
          if (!departmentHead) throw Object.assign(new Error('Department Head profile not found.'), { status: 404 });
          await assignDepartmentHead(tx, {
            departmentId: departmentRecord.department_id,
            deptHeadId: departmentHead.dept_head_id,
            assignedBy: req.user?.user_id || null,
            replace: false,
          });
          return departmentRecord.name;
        }
        if (NON_ACADEMIC_ROLES.includes(user.role)) {
          const departmentRecord = cleanDept ? await requireActiveDepartment(tx, cleanDept) : null;
          const updatedStaff = await tx.nonAcademicStaff.update({
            where: { user_id: userId },
            data: { department: departmentRecord?.name || null },
          });
          return updatedStaff.department;
        }
        return null;
      }, { isolationLevel: 'Serializable' });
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
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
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

    if (!canStaffEndpointMutate(user, PRINCIPAL_STAFF_ROLES)) {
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

    const department = await prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: {
          name: cleanName,
          code: cleanCode || null,
          description: cleanDesc || null,
          head_of_department_id: null,
        },
      });
      if (headId !== null) {
        await assignDepartmentHead(tx, {
          departmentId: created.department_id,
          deptHeadId: headId,
          assignedBy: req.user?.user_id || null,
          replace: false,
        });
      }
      return tx.department.findUnique({
        where: { department_id: created.department_id },
        include: { head_of_department: { include: { user: true } } },
      });
    }, { isolationLevel: 'Serializable' });

    return res.status(201).json(department);
  } catch (error) {
    logError('Create department error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'Department changed during this operation. Please retry.' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Department with this name or code already exists.' });
    }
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

    const department = await prisma.$transaction(async (tx) => {
      const current = await tx.department.findUnique({
        where: { department_id: deptId },
        select: { department_id: true, name: true },
      });
      if (!current) {
        const error = new Error('Department not found');
        error.status = 404;
        throw error;
      }
      const { head_of_department_id: nextHeadId, ...departmentData } = updateData;
      await tx.department.update({
        where: { department_id: deptId },
        data: departmentData,
      });
      if (departmentData.name !== undefined) {
        await renameDepartmentReferences(tx, current.name, departmentData.name);
      }
      if (nextHeadId !== undefined) {
        await assignDepartmentHead(tx, {
          departmentId: deptId,
          deptHeadId: nextHeadId,
          assignedBy: req.user?.user_id || null,
          replace: true,
        });
      }
      return tx.department.findUnique({
        where: { department_id: deptId },
        include: { head_of_department: { include: { user: true } } },
      });
    }, { isolationLevel: 'Serializable' });

    return res.json(department);
  } catch (error) {
    logError('Update department error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'Department changed during this operation. Please retry.' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Department with this name or code already exists.' });
    }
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
    return res.status(500).json({ error: 'Internal server error' });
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
    const cleanPhone = phone_number ? normalizeEthiopianPhone(phone_number) : null;
    if (phone_number && !cleanPhone) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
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

    // Generate strong temporary password if omitted
    const bcrypt = require('bcrypt');
    const plainPassword = password ? String(password) : generateStrongPassword();
    const password_hash = await bcrypt.hash(plainPassword, 10);

    // Auto-generate Employee ID (Year-TCH-Sequence)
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
          degree_level: cleanQualification,
          experience_years: parsedExperience,
          gender: cleanGender,
          age: parsedAge,
          hire_date: parsedHireDate
        }
      });

      return { user: createdUser, teacher: createdTeacher };
    }, { isolationLevel: 'Serializable' });

    const emailResult = await deliverCredentialsEmail(
      user.email,
      user.full_name,
      plainPassword,
      'TEACHER',
      teacher.employee_id,
      { userId: user.user_id, attemptedBy: req.user?.user_id }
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
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email or employee ID already exists' });
    }
    return res.status(500).json({ error: 'Internal server error' });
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
    // Personal identity fields (name, email, phone, gender) are managed
    // exclusively by the System Administrator via /api/admin/users; only
    // role-specific staff fields are editable here.
    const { department, qualification, years_of_experience, age } = req.body;

    const user = await prisma.user.findUnique({
      where: { user_id: userId }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!canStaffEndpointMutate(user, ['TEACHER'])) {
      return res.status(403).json({ error: 'Can only update teachers' });
    }
    const existingTeacher = await prisma.teacher.findUnique({ where: { user_id: userId } });
    if (!existingTeacher) {
      return res.status(404).json({ error: 'Teacher profile not found' });
    }

    const validQualifications = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA', 'OTHER'];
    let cleanQualification;
    if (qualification !== undefined) {
      cleanQualification = normalizeTrimmedString(qualification).toUpperCase() || null;
      if (cleanQualification && !validQualifications.includes(cleanQualification)) {
        return res.status(400).json({ error: 'Invalid qualification. Allowed: BACHELOR, MASTER, PHD, DIPLOMA, OTHER.' });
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

    let departmentRecord;
    try {
      departmentRecord = await requireActiveDepartment(
        prisma,
        department === undefined ? existingTeacher.department : normalizeTrimmedString(department),
      );
    } catch (error) {
      return res.status(error.status || 400).json({ error: error.message });
    }

    // Build teacher update data (personal fields are admin-managed)
    const teacherData = {};
    if (department !== undefined) teacherData.department = departmentRecord.name;
    if (qualification !== undefined) teacherData.degree_level = cleanQualification;
    if (parsedExperience !== undefined) teacherData.experience_years = parsedExperience;
    if (age !== undefined) teacherData.age = parsedAge;

    // Update teacher record
    const updatedTeacher = await prisma.$transaction(async (tx) => {
      const activeDepartment = await requireActiveDepartment(tx, departmentRecord.name);
      if (department !== undefined) teacherData.department = activeDepartment.name;
      return tx.teacher.update({
        where: { user_id: userId },
        data: teacherData,
      });
    }, { isolationLevel: 'Serializable' });

    return res.json({
      message: 'Teacher updated successfully',
      user_id: user.user_id,
      staff: {
        user_id: user.user_id,
        full_name: user.full_name,
        first_name: user.first_name,
        middle_name: user.middle_name,
        last_name: user.last_name,
        email: user.email,
        phone_number: user.phone_number,
        role: 'TEACHER',
        employee_id: updatedTeacher.employee_id,
        department: updatedTeacher.department,
        qualification: updatedTeacher.degree_level,
        years_of_experience: updatedTeacher.experience_years,
        gender: updatedTeacher.gender,
        age: updatedTeacher.age,
        status: user.is_active ? 'ACTIVE' : 'INACTIVE'
      }
    });
  } catch (error) {
    logError('Update teacher error:', error);
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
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

    if (!canStaffEndpointMutate(user, ['TEACHER'])) {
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

    const active = Boolean(is_active);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { user_id: userId } });
      if (!existing) {
        const error = new Error('User not found');
        error.status = 404;
        throw error;
      }
      if (!canStaffEndpointMutate(existing, ['TEACHER', ...PRINCIPAL_STAFF_ROLES])) {
        const error = new Error('Can only update staff managed by the principal');
        error.status = 403;
        throw error;
      }
      if (active) await assertActivePositionAvailable(tx, existing.role, userId);
      return tx.user.update({
        where: { user_id: userId },
        data: { is_active: active },
      });
    }, { isolationLevel: 'Serializable' });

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
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({ error: error.message || 'The account changed during this operation. Please retry.' });
    }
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
