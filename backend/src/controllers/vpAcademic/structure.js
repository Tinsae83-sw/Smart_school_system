const { prisma, logError, getVPAcademicId } = require('./shared');
const { createNotificationsForUsers } = require('../../utils/notificationEvents');

const DEPARTMENT_INCLUDE = {
  faculty: { select: { faculty_id: true, name: true, code: true } },
  head_of_department: {
    select: {
      dept_head_id: true,
      employee_id: true,
      user: { select: { user_id: true, full_name: true, email: true } },
    },
  },
  _count: { select: { students: true } },
};

async function recordAudit(userId, action, details, req) {
  try {
    await prisma.auditLog.create({
      data: {
        user_id: userId || null,
        action: String(action || 'ACADEMIC_STRUCTURE').slice(0, 255),
        ip_address: req?.ip || null,
        details: details === undefined ? {} : details,
      },
    });
  } catch (err) {
    logError('Audit log write warning:', err);
  }
}

function handleUniqueError(error, res, message) {
  if (error.code === 'P2002') {
    return res.status(409).json({ error: message });
  }
  return null;
}

// ==================== FACULTIES (UC-60) ====================

/** GET /api/vp-academic/faculties */
async function getFaculties(req, res) {
  try {
    const faculties = await prisma.faculty.findMany({
      include: { _count: { select: { departments: true } } },
      orderBy: { name: 'asc' },
    });
    return res.json(faculties);
  } catch (error) {
    logError('Get faculties error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** POST /api/vp-academic/faculties */
async function createFaculty(req, res) {
  try {
    const { name, code, description } = req.body;
    const faculty = await prisma.faculty.create({
      data: {
        name: String(name).trim(),
        code: code ? String(code).trim().toUpperCase() : null,
        description: description ? String(description).trim() : null,
      },
    });
    await recordAudit(await getVPAcademicId(req), 'FACULTY_CREATED', { faculty_id: faculty.faculty_id, name: faculty.name }, req);
    return res.status(201).json(faculty);
  } catch (error) {
    const handled = handleUniqueError(error, res, 'A faculty with this name or code already exists.');
    if (handled) return handled;
    logError('Create faculty error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** PUT /api/vp-academic/faculties/:id */
async function updateFaculty(req, res) {
  try {
    const facultyId = parseInt(req.params.id, 10);
    if (!facultyId || Number.isNaN(facultyId)) {
      return res.status(400).json({ error: 'Valid faculty id is required.' });
    }
    const existing = await prisma.faculty.findUnique({ where: { faculty_id: facultyId } });
    if (!existing) return res.status(404).json({ error: 'Faculty not found.' });

    const { name, code, description, is_active } = req.body;
    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (code !== undefined) data.code = code ? String(code).trim().toUpperCase() : null;
    if (description !== undefined) data.description = description ? String(description).trim() : null;
    if (is_active !== undefined) data.is_active = Boolean(is_active);

    const faculty = await prisma.faculty.update({ where: { faculty_id: facultyId }, data });
    await recordAudit(await getVPAcademicId(req), 'FACULTY_UPDATED', { faculty_id: facultyId, changes: Object.keys(data) }, req);
    return res.json(faculty);
  } catch (error) {
    const handled = handleUniqueError(error, res, 'A faculty with this name or code already exists.');
    if (handled) return handled;
    logError('Update faculty error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** DELETE /api/vp-academic/faculties/:id — hard delete only when unused, otherwise deactivate. */
async function deleteFaculty(req, res) {
  try {
    const facultyId = parseInt(req.params.id, 10);
    if (!facultyId || Number.isNaN(facultyId)) {
      return res.status(400).json({ error: 'Valid faculty id is required.' });
    }
    const faculty = await prisma.faculty.findUnique({
      where: { faculty_id: facultyId },
      include: { _count: { select: { departments: true } } },
    });
    if (!faculty) return res.status(404).json({ error: 'Faculty not found.' });

    if (faculty._count.departments > 0) {
      const deactivated = await prisma.faculty.update({
        where: { faculty_id: facultyId },
        data: { is_active: false },
      });
      await recordAudit(await getVPAcademicId(req), 'FACULTY_DEACTIVATED', { faculty_id: facultyId }, req);
      return res.json({ message: 'Faculty has departments and was deactivated instead of deleted.', faculty: deactivated });
    }

    await prisma.faculty.delete({ where: { faculty_id: facultyId } });
    await recordAudit(await getVPAcademicId(req), 'FACULTY_DELETED', { faculty_id: facultyId }, req);
    return res.json({ message: 'Faculty deleted.' });
  } catch (error) {
    logError('Delete faculty error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== DEPARTMENTS (UC-60) ====================

/** GET /api/vp-academic/departments?include_inactive= */
async function getDepartments(req, res) {
  try {
    const includeInactive = req.query.include_inactive === 'true' || req.query.include_inactive === '1';
    const departments = await prisma.department.findMany({
      where: includeInactive ? {} : { is_active: true },
      include: {
        ...DEPARTMENT_INCLUDE,
        head_assignments: {
          orderBy: { start_date: 'desc' },
          take: 5,
          include: { dept_head: { select: { user: { select: { full_name: true } } } } },
        },
      },
      orderBy: { name: 'asc' },
    });
    return res.json(departments);
  } catch (error) {
    logError('Get departments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** POST /api/vp-academic/departments */
async function createDepartment(req, res) {
  try {
    const { name, code, description, faculty_id } = req.body;

    if (faculty_id) {
      const faculty = await prisma.faculty.findUnique({ where: { faculty_id: Number(faculty_id) } });
      if (!faculty) return res.status(400).json({ error: 'Selected faculty does not exist.' });
    }

    const department = await prisma.department.create({
      data: {
        name: String(name).trim(),
        code: code ? String(code).trim().toUpperCase() : null,
        description: description ? String(description).trim() : null,
        faculty_id: faculty_id ? Number(faculty_id) : null,
      },
      include: DEPARTMENT_INCLUDE,
    });
    await recordAudit(await getVPAcademicId(req), 'DEPARTMENT_CREATED', { department_id: department.department_id, name: department.name }, req);
    return res.status(201).json(department);
  } catch (error) {
    const handled = handleUniqueError(error, res, 'A department with this name or code already exists.');
    if (handled) return handled;
    logError('Create department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** PUT /api/vp-academic/departments/:id */
async function updateDepartment(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    if (!departmentId || Number.isNaN(departmentId)) {
      return res.status(400).json({ error: 'Valid department id is required.' });
    }
    const existing = await prisma.department.findUnique({ where: { department_id: departmentId } });
    if (!existing) return res.status(404).json({ error: 'Department not found.' });

    const { name, code, description, faculty_id, is_active } = req.body;
    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (code !== undefined) data.code = code ? String(code).trim().toUpperCase() : null;
    if (description !== undefined) data.description = description ? String(description).trim() : null;
    if (faculty_id !== undefined) {
      if (faculty_id === null || faculty_id === '') {
        data.faculty_id = null;
      } else {
        const facultyIdNum = Number(faculty_id);
        if (Number.isNaN(facultyIdNum)) return res.status(400).json({ error: 'Faculty ID must be a number.' });
        const faculty = await prisma.faculty.findUnique({ where: { faculty_id: facultyIdNum } });
        if (!faculty) return res.status(400).json({ error: 'Selected faculty does not exist.' });
        data.faculty_id = facultyIdNum;
      }
    }
    if (is_active !== undefined) data.is_active = Boolean(is_active);

    const department = await prisma.department.update({
      where: { department_id: departmentId },
      data,
      include: DEPARTMENT_INCLUDE,
    });
    await recordAudit(await getVPAcademicId(req), 'DEPARTMENT_UPDATED', { department_id: departmentId, changes: Object.keys(data) }, req);
    return res.json(department);
  } catch (error) {
    const handled = handleUniqueError(error, res, 'A department with this name or code already exists.');
    if (handled) return handled;
    logError('Update department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** DELETE /api/vp-academic/departments/:id — delete only when unused, otherwise instruct deactivate. */
async function deleteDepartment(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    if (!departmentId || Number.isNaN(departmentId)) {
      return res.status(400).json({ error: 'Valid department id is required.' });
    }
    const department = await prisma.department.findUnique({
      where: { department_id: departmentId },
      include: { _count: { select: { students: true } } },
    });
    if (!department) return res.status(404).json({ error: 'Department not found.' });

    if (department.head_of_department_id || department._count.students > 0) {
      return res.status(409).json({
        error: 'Department is in use (has a head or students). Deactivate it instead of deleting.',
      });
    }

    await prisma.department.delete({ where: { department_id: departmentId } });
    await recordAudit(await getVPAcademicId(req), 'DEPARTMENT_DELETED', { department_id: departmentId }, req);
    return res.json({ message: 'Department deleted.' });
  } catch (error) {
    logError('Delete department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== DEPARTMENT HEAD ASSIGNMENT (UC-60) ====================

async function generateDeptHeadEmployeeId() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `DH${Date.now().toString().slice(-6)}${attempt}`;
    const existing = await prisma.departmentHead.findUnique({ where: { employee_id: candidate } });
    if (!existing) return candidate;
  }
  return `DH${Date.now()}`;
}

/**
 * Assign or replace a department head.
 * POST /api/vp-academic/departments/:id/head  { user_id }
 */
async function assignDepartmentHeadToDepartment(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    const userId = parseInt(req.body?.user_id, 10);
    if (!departmentId || Number.isNaN(departmentId) || !userId || Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Valid department id and user_id are required.' });
    }

    const department = await prisma.department.findUnique({ where: { department_id: departmentId } });
    if (!department) return res.status(404).json({ error: 'Department not found.' });

    const user = await prisma.user.findUnique({
      where: { user_id: userId },
      include: { department_head: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.role !== 'DEPARTMENT_HEAD') {
      return res.status(400).json({ error: 'Only users with the DEPARTMENT_HEAD role can head a department.' });
    }

    const reviewerId = await getVPAcademicId(req);

    const result = await prisma.$transaction(async (tx) => {
      // Reuse the user's DepartmentHead profile or create one.
      let deptHead = user.department_head;
      if (!deptHead) {
        deptHead = await tx.departmentHead.create({
          data: {
            user_id: userId,
            employee_id: await generateDeptHeadEmployeeId(),
            department: department.name,
            appointment_date: new Date(),
          },
        });
      }

      // End the previous head's active assignment history for this department.
      await tx.departmentHeadAssignment.updateMany({
        where: { department_id: departmentId, status: 'ACTIVE' },
        data: { status: 'ENDED', end_date: new Date() },
      });

      // If this head currently heads another department, release it.
      const otherDepartments = await tx.department.findMany({
        where: { head_of_department_id: deptHead.dept_head_id, department_id: { not: departmentId } },
        select: { department_id: true },
      });
      for (const other of otherDepartments) {
        await tx.departmentHeadAssignment.updateMany({
          where: { department_id: other.department_id, status: 'ACTIVE' },
          data: { status: 'ENDED', end_date: new Date() },
        });
        await tx.department.update({
          where: { department_id: other.department_id },
          data: { head_of_department_id: null },
        });
      }

      await tx.departmentHead.update({
        where: { dept_head_id: deptHead.dept_head_id },
        data: { department: department.name, appointment_date: new Date() },
      });

      await tx.department.update({
        where: { department_id: departmentId },
        data: { head_of_department_id: deptHead.dept_head_id },
      });

      const history = await tx.departmentHeadAssignment.create({
        data: {
          department_id: departmentId,
          dept_head_id: deptHead.dept_head_id,
          assigned_by: reviewerId,
          status: 'ACTIVE',
        },
      });

      return { deptHead, history };
    });

    await createNotificationsForUsers(prisma, req.app?.get?.('io'), [userId], {
      type: 'SYSTEM',
      title: 'Department head appointment',
      content: `You have been appointed as head of ${department.name}.`,
      metadata: { kind: 'DEPARTMENT_HEAD_ASSIGNED', department_id: departmentId },
    });

    await recordAudit(reviewerId, 'DEPARTMENT_HEAD_ASSIGNED', {
      department_id: departmentId,
      dept_head_id: result.deptHead.dept_head_id,
      user_id: userId,
    }, req);

    const updated = await prisma.department.findUnique({
      where: { department_id: departmentId },
      include: DEPARTMENT_INCLUDE,
    });
    return res.json({ message: 'Department head assigned.', department: updated, assignment: result.history });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'This user is already registered as a department head.' });
    }
    logError('Assign department head error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Remove the current department head.
 * DELETE /api/vp-academic/departments/:id/head
 */
async function removeDepartmentHead(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    if (!departmentId || Number.isNaN(departmentId)) {
      return res.status(400).json({ error: 'Valid department id is required.' });
    }
    const department = await prisma.department.findUnique({ where: { department_id: departmentId } });
    if (!department) return res.status(404).json({ error: 'Department not found.' });
    if (!department.head_of_department_id) {
      return res.status(409).json({ error: 'This department has no assigned head.' });
    }

    const reviewerId = await getVPAcademicId(req);
    const previousHeadUserId = await prisma.departmentHead.findUnique({
      where: { dept_head_id: department.head_of_department_id },
      select: { user_id: true },
    }).then((dh) => dh?.user_id).catch(() => null);

    await prisma.$transaction(async (tx) => {
      await tx.departmentHeadAssignment.updateMany({
        where: { department_id: departmentId, status: 'ACTIVE' },
        data: { status: 'ENDED', end_date: new Date() },
      });
      await tx.department.update({
        where: { department_id: departmentId },
        data: { head_of_department_id: null },
      });
    });

    if (previousHeadUserId) {
      await createNotificationsForUsers(prisma, req.app?.get?.('io'), [previousHeadUserId], {
        type: 'SYSTEM',
        title: 'Department head role ended',
        content: `Your appointment as head of ${department.name} has ended.`,
        metadata: { kind: 'DEPARTMENT_HEAD_REMOVED', department_id: departmentId },
      });
    }

    await recordAudit(reviewerId, 'DEPARTMENT_HEAD_REMOVED', { department_id: departmentId }, req);
    return res.json({ message: 'Department head removed.' });
  } catch (error) {
    logError('Remove department head error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** GET /api/vp-academic/departments/:id/head-history */
async function getDepartmentHeadHistory(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    if (!departmentId || Number.isNaN(departmentId)) {
      return res.status(400).json({ error: 'Valid department id is required.' });
    }
    const history = await prisma.departmentHeadAssignment.findMany({
      where: { department_id: departmentId },
      include: {
        dept_head: {
          select: {
            dept_head_id: true,
            employee_id: true,
            user: { select: { user_id: true, full_name: true, email: true } },
          },
        },
      },
      orderBy: { start_date: 'desc' },
    });
    return res.json(history);
  } catch (error) {
    logError('Get department head history error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** GET /api/vp-academic/departments/:id/personnel — head + teachers in department */
async function getDepartmentPersonnel(req, res) {
  try {
    const departmentId = parseInt(req.params.id, 10);
    if (!departmentId || Number.isNaN(departmentId)) {
      return res.status(400).json({ error: 'Valid department id is required.' });
    }
    const department = await prisma.department.findUnique({
      where: { department_id: departmentId },
      include: {
        ...DEPARTMENT_INCLUDE,
        head_assignments: {
          orderBy: { start_date: 'desc' },
          take: 5,
          include: { dept_head: { select: { user: { select: { full_name: true } } } } },
        },
      },
    });
    if (!department) return res.status(404).json({ error: 'Department not found.' });

    const teachers = await prisma.teacher.findMany({
      where: { department: department.name },
      include: { user: { select: { user_id: true, full_name: true, email: true } } },
      orderBy: { user: { full_name: 'asc' } },
    });

    return res.json({ department, teachers });
  } catch (error) {
    logError('Get department personnel error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/** GET /api/vp-academic/department-head-candidates — users eligible to head a department */
async function getDepartmentHeadCandidates(req, res) {
  try {
    const users = await prisma.user.findMany({
      where: { role: 'DEPARTMENT_HEAD', is_active: true },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        department_head: {
          select: {
            dept_head_id: true,
            employee_id: true,
            department: true,
          },
        },
      },
      orderBy: { full_name: 'asc' },
    });

    // Mark which departments each candidate currently heads.
    const headIds = users.map((u) => u.department_head?.dept_head_id).filter(Boolean);
    const headedDepartments = headIds.length
      ? await prisma.department.findMany({
          where: { head_of_department_id: { in: headIds } },
          select: { department_id: true, name: true, head_of_department_id: true },
        })
      : [];
    const headedBy = new Map(headedDepartments.map((d) => [d.head_of_department_id, d.name]));

    return res.json(
      users.map((u) => ({
        user_id: u.user_id,
        full_name: u.full_name,
        email: u.email,
        employee_id: u.department_head?.employee_id || null,
        current_department: u.department_head?.dept_head_id ? (headedBy.get(u.department_head.dept_head_id) || u.department_head.department || null) : null,
      }))
    );
  } catch (error) {
    logError('Get department head candidates error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getFaculties,
  createFaculty,
  updateFaculty,
  deleteFaculty,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  assignDepartmentHeadToDepartment,
  removeDepartmentHead,
  getDepartmentHeadHistory,
  getDepartmentPersonnel,
  getDepartmentHeadCandidates,
};
