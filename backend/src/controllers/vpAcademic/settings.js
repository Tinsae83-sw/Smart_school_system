const { bcrypt, prisma, logError, parseValidDate, normalizeTrimmedString, normalizeNamePart, buildFullName, validatePhone, validateStaffBase, validatePassword, getVPAcademicId } = require('./shared');
const {
  parseConsecutiveAcademicYearName,
  findAcademicYearConflictInDatabase
} = require('../../services/academicYearValidation');


// ==================== SETTINGS & PREFERENCES ====================

/**
 * Manage Academic Calendar
 * POST /api/vp-academic/settings/academic-calendar
 */
async function manageAcademicCalendar(req, res) {
  try {
    const { year_name, start_date, end_date, is_current, terms } = req.body;
    const cleanYearName = normalizeTrimmedString(year_name);
    const parsedStart = parseValidDate(start_date);
    const parsedEnd = parseValidDate(end_date);

    if (!parseConsecutiveAcademicYearName(cleanYearName)) {
      return res.status(400).json({ error: 'Academic year must use consecutive Gregorian years in YYYY-YYYY format (e.g. 2025-2026).' });
    }
    if (!parsedStart || !parsedEnd || parsedEnd <= parsedStart) {
      return res.status(400).json({ error: 'End date must be after start date.' });
    }

    const academicYear = await prisma.$transaction(async (tx) => {
      const conflict = await findAcademicYearConflictInDatabase(tx, {
        yearName: cleanYearName,
        startDate: parsedStart,
        endDate: parsedEnd
      });
      if (conflict) {
        const message = conflict.type === 'duplicate'
          ? `Academic year "${cleanYearName}" already exists.`
          : `The dates overlap academic year "${conflict.year.year_name}".`;
        throw Object.assign(new Error(message), { statusCode: 409 });
      }
      return tx.academicYear.create({
        data: {
          year_name: cleanYearName,
          start_date: parsedStart,
          end_date: parsedEnd,
          is_current: Boolean(is_current),
          terms: Array.isArray(terms) ? terms : []
        }
      });
    }, { isolationLevel: 'Serializable' });

    return res.json(academicYear);
  } catch (error) {
    logError('Manage academic calendar error:', error);
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    if (error.code === 'P2002' || error.code === 'P2034') {
      return res.status(409).json({ error: 'Academic year already exists or conflicts with another year. Refresh and retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Manage Grading Rubrics
 * POST /api/vp-academic/settings/grading-scale
 */
async function manageGradingScale(req, res) {
  try {
    const { grade_level, scale } = req.body;
    const cleanGrade = normalizeTrimmedString(String(grade_level || ''));
    if (!cleanGrade) {
      return res.status(400).json({ error: 'Grade level is required.' });
    }
    if (!scale || (typeof scale !== 'object')) {
      return res.status(400).json({ error: 'Valid grading scale mapping is required.' });
    }

    const gradingScale = await prisma.gradingScale.create({
      data: {
        grade_level: cleanGrade,
        scale
      }
    });

    return res.json(gradingScale);
  } catch (error) {
    logError('Manage grading scale error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Personal Profile (VP Academic)
 * GET /api/vp-academic/settings/profile
 */
async function getProfile(req, res) {
  try {
    const vpUserId = await getVPAcademicId(req);
    const [user, vpRecord] = await Promise.all([
      prisma.user.findUnique({
        where: { user_id: vpUserId },
        select: {
          user_id: true,
          full_name: true,
          first_name: true,
          middle_name: true,
          last_name: true,
          email: true,
          phone_number: true,
          role: true,
          is_active: true,
          created_at: true,
          last_login: true
        }
      }),
      prisma.vPAcademic.findUnique({
        where: { user_id: vpUserId }
      })
    ]);

    if (!user) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    return res.json({
      ...user,
      employee_id: vpRecord?.employee_id || null,
      appointment_date: vpRecord?.appointment_date || null
    });
  } catch (error) {
    logError('Get VP Academic profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Update Personal Profile
 * PUT /api/vp-academic/settings/profile
 */
async function updateProfile(req, res) {
  try {
    const vpUserId = await getVPAcademicId(req);
    const { full_name, first_name, middle_name, last_name, email, phone_number, current_password, new_password } = req.body;

    const existing = await prisma.user.findUnique({ where: { user_id: vpUserId } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const errors = validateStaffBase({ full_name, first_name, middle_name, last_name, email, phone_number, isCreate: false });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }
    const cleanPhone = phone_number !== undefined ? (normalizeTrimmedString(phone_number) || null) : existing.phone_number;
    if (phone_number !== undefined && cleanPhone !== existing.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    if (cleanEmail && cleanEmail !== existing.email) {
      const taken = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (taken) {
        return res.status(409).json({ error: 'Email address is already in use.' });
      }
    }

    const updateData = {};
    updateData.first_name = normalizeNamePart(first_name);
    updateData.middle_name = normalizeNamePart(middle_name);
    updateData.last_name = normalizeNamePart(last_name);
    updateData.full_name = buildFullName({ first_name, middle_name, last_name });
    if (cleanEmail !== undefined) updateData.email = cleanEmail;
    if (phone_number !== undefined) updateData.phone_number = cleanPhone;

    if (new_password) {
      if (!current_password) {
        return res.status(400).json({ error: 'Current password is required to set a new password.' });
      }
      const matches = await bcrypt.compare(String(current_password), existing.password_hash);
      if (!matches) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      const pwCheck = validatePassword(String(new_password));
      if (!pwCheck.isValid) {
        return res.status(400).json({ error: pwCheck.errors[0], errors: pwCheck.errors });
      }
      updateData.password_hash = await bcrypt.hash(String(new_password), 10);
      updateData.must_change_password = false;
    }

    const user = await prisma.user.update({
      where: { user_id: vpUserId },
      data: updateData,
      select: {
        user_id: true,
        full_name: true,
        first_name: true,
        middle_name: true,
        last_name: true,
        email: true,
        phone_number: true,
        role: true,
        is_active: true
      }
    });

    return res.json({ message: 'Profile updated successfully', user });
  } catch (error) {
    logError('Update profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  manageAcademicCalendar,
  manageGradingScale,
  getProfile,
  updateProfile,
};
