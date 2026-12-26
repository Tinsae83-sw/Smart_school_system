const { prisma, logError, validateEmail, validatePhone, parsePositiveInt, parseValidDate, normalizeTrimmedString, getPrincipalId, recordAuditLog, buildTwoTermCalendar } = require('./shared');
const {
  parseConsecutiveAcademicYearName,
  findAcademicYearConflictInDatabase
} = require('../../services/academicYearValidation');


// ==================== SCHOOL SETTINGS ====================

/**
 * Get School Settings (general endpoint for frontend)
 * GET /api/principal/settings
 */
async function getSchoolSettings(req, res) {
  try {
    let profile = await prisma.schoolProfile.findFirst();
    
    if (!profile) {
      // Create default profile
      profile = await prisma.schoolProfile.create({
        data: {
          school_name: 'Default High School',
          address: 'Addis Ababa, Ethiopia',
          phone_number: '+251911000000',
          email: 'school@example.com',
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: 'Principal Name'
        }
      });
    }

    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Transform to match frontend expectations
    const settings = {
      school_id: profile.profile_id,
      school_name: profile.school_name,
      address: profile.address,
      phone: profile.phone_number,
      email: profile.email,
      principal_name: profile.principal_name,
      academic_year: currentYear?.year_name || '2024-2025',
      current_term: profile.current_term || 'First Semester',
      school_type: profile.school_type || 'High School',
      grades_offered: profile.grades_offered || '9-12',
      established_year: profile.established_date ? new Date(profile.established_date).getFullYear() : 2010,
      student_capacity: profile.student_capacity || 2000,
      mission_statement: profile.motto || '',
      vision_statement: profile.vision_statement || ''
    };

    return res.json(settings);
  } catch (error) {
    logError('Get school settings error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Manage School Profile
 * GET /api/principal/settings/profile
 */
async function getSchoolProfile(req, res) {
  try {
    let profile = await prisma.schoolProfile.findFirst();
    
    if (!profile) {
      // Create default profile
      profile = await prisma.schoolProfile.create({
        data: {
          school_name: 'Default High School',
          address: 'Addis Ababa, Ethiopia',
          phone_number: '+251911000000',
          email: 'school@example.com',
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: 'Principal Name'
        }
      });
    }

    return res.json(profile);
  } catch (error) {
    logError('Get school profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Update School Profile
 * PUT /api/principal/settings/profile
 */
async function updateSchoolProfile(req, res) {
  try {
    const { school_name, address, phone_number, email, logo_url, motto, principal_name } = req.body;
    const cleanName = school_name !== undefined ? normalizeTrimmedString(school_name) : undefined;
    const cleanAddress = address !== undefined ? normalizeTrimmedString(address) : undefined;
    const cleanPhone = phone_number !== undefined ? normalizeTrimmedString(phone_number) : undefined;
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    const cleanPrincipal = principal_name !== undefined ? normalizeTrimmedString(principal_name) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 150)) {
      return res.status(400).json({ error: 'School name must be between 2 and 150 characters.' });
    }
    if (cleanAddress !== undefined && (cleanAddress.length < 3 || cleanAddress.length > 255)) {
      return res.status(400).json({ error: 'Address must be between 3 and 255 characters.' });
    }
    if (cleanEmail !== undefined && cleanEmail !== '' && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid school email address.' });
    }
    const profile = await prisma.schoolProfile.findFirst();
    if (cleanPhone !== undefined && cleanPhone !== '' &&
        ( !profile || cleanPhone !== profile.phone_number) && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Please provide a valid phone number in +251[79]XXXXXXXX format.' });
    }

    if (profile) {
      const updated = await prisma.schoolProfile.update({
        where: { profile_id: profile.profile_id },
        data: {
          school_name: cleanName || profile.school_name,
          address: cleanAddress || profile.address,
          phone_number: cleanPhone !== undefined ? (cleanPhone || profile.phone_number) : profile.phone_number,
          email: cleanEmail !== undefined ? (cleanEmail || profile.email) : profile.email,
          logo_url: logo_url !== undefined ? logo_url : profile.logo_url,
          motto: motto !== undefined ? normalizeTrimmedString(motto) : profile.motto,
          principal_name: cleanPrincipal || profile.principal_name
        }
      });
      return res.json(updated);
    } else {
      if (!cleanName || !cleanAddress || !cleanEmail || !cleanPhone) {
        return res.status(400).json({ error: 'school_name, address, phone_number, and email are required to create a school profile.' });
      }
      const created = await prisma.schoolProfile.create({
        data: {
          school_name: cleanName,
          address: cleanAddress,
          phone_number: cleanPhone,
          email: cleanEmail,
          logo_url,
          motto: normalizeTrimmedString(motto) || null,
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa',
          principal_name: cleanPrincipal || null
        }
      });
      return res.status(201).json(created);
    }
  } catch (error) {
    logError('Update school profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Update School Settings (general endpoint for frontend)
 * PUT /api/principal/settings
 */
async function updateSchoolSettings(req, res) {
  try {
    const {
      school_name,
      address,
      phone,
      email,
      principal_name,
      academic_year,
      current_term,
      school_type,
      grades_offered,
      established_year,
      student_capacity,
      mission_statement,
      vision_statement
    } = req.body;

    const cleanName = school_name !== undefined ? normalizeTrimmedString(school_name) : undefined;
    const cleanAddress = address !== undefined ? normalizeTrimmedString(address) : undefined;
    const cleanPhone = phone !== undefined ? normalizeTrimmedString(phone) : undefined;
    const cleanEmail = email !== undefined ? normalizeTrimmedString(email).toLowerCase() : undefined;
    const cleanPrincipal = principal_name !== undefined ? normalizeTrimmedString(principal_name) : undefined;

    if (cleanName !== undefined && (cleanName.length < 2 || cleanName.length > 150)) {
      return res.status(400).json({ error: 'School name must be between 2 and 150 characters.' });
    }
    if (cleanAddress !== undefined && (cleanAddress.length < 3 || cleanAddress.length > 255)) {
      return res.status(400).json({ error: 'Address must be between 3 and 255 characters.' });
    }
    if (cleanEmail !== undefined && cleanEmail !== '' && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid school email address.' });
    }
    if (cleanPrincipal !== undefined && cleanPrincipal !== '' && cleanPrincipal.length < 2) {
      return res.status(400).json({ error: 'Principal name must be at least 2 characters.' });
    }

    let parsedCapacity;
    if (student_capacity !== undefined && student_capacity !== null && student_capacity !== '') {
      const cap = parsePositiveInt(student_capacity);
      if (!cap || cap > 100000) {
        return res.status(400).json({ error: 'Student capacity must be between 1 and 100,000.' });
      }
      parsedCapacity = cap;
    }

    let parsedEstablishedYear;
    if (established_year !== undefined && established_year !== null && established_year !== '') {
      const yr = parsePositiveInt(established_year);
      const maxYear = new Date().getFullYear();
      if (!yr || yr < 1900 || yr > maxYear) {
        return res.status(400).json({ error: `Established year must be between 1900 and ${maxYear}.` });
      }
      parsedEstablishedYear = yr;
    }

    const profile = await prisma.schoolProfile.findFirst();
    if (cleanPhone !== undefined && cleanPhone !== '' &&
        ( !profile || cleanPhone !== profile.phone_number) && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Please provide a valid school phone number in +251[79]XXXXXXXX format.' });
    }

    if (profile) {
      const updated = await prisma.schoolProfile.update({
        where: { profile_id: profile.profile_id },
        data: {
          school_name: cleanName || profile.school_name,
          address: cleanAddress || profile.address,
          phone_number: cleanPhone !== undefined ? (cleanPhone || profile.phone_number) : profile.phone_number,
          email: cleanEmail !== undefined ? (cleanEmail || profile.email) : profile.email,
          principal_name: cleanPrincipal !== undefined ? (cleanPrincipal || profile.principal_name) : profile.principal_name,
          motto: mission_statement !== undefined ? normalizeTrimmedString(mission_statement) : profile.motto,
          vision_statement: vision_statement !== undefined ? normalizeTrimmedString(vision_statement) : profile.vision_statement,
          school_type: school_type !== undefined ? normalizeTrimmedString(school_type) : profile.school_type,
          grades_offered: grades_offered !== undefined ? normalizeTrimmedString(grades_offered) : profile.grades_offered,
          student_capacity: parsedCapacity !== undefined ? parsedCapacity : profile.student_capacity,
          current_term: current_term !== undefined ? normalizeTrimmedString(current_term) : profile.current_term,
          established_date: parsedEstablishedYear ? new Date(parsedEstablishedYear, 0, 1) : profile.established_date
        }
      });
      return res.json(updated);
    } else {
      if (!cleanName || !cleanAddress || !cleanPhone || !cleanEmail) {
        return res.status(400).json({ error: 'school_name, address, phone, and email are required.' });
      }
      const created = await prisma.schoolProfile.create({
        data: {
          school_name: cleanName,
          address: cleanAddress,
          phone_number: cleanPhone,
          email: cleanEmail,
          principal_name: cleanPrincipal || null,
          motto: normalizeTrimmedString(mission_statement) || null,
          vision_statement: normalizeTrimmedString(vision_statement) || null,
          school_type: normalizeTrimmedString(school_type) || null,
          grades_offered: normalizeTrimmedString(grades_offered) || null,
          student_capacity: parsedCapacity ?? null,
          current_term: normalizeTrimmedString(current_term) || null,
          established_date: parsedEstablishedYear ? new Date(parsedEstablishedYear, 0, 1) : null,
          school_code: 'ETH-001',
          woreda: 'Bole',
          region: 'Addis Ababa'
        }
      });
      return res.status(201).json(created);
    }
  } catch (error) {
    logError('Update school settings error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


async function getAcademicCalendar(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    if (!currentYear) {
      const yr = new Date().getFullYear();
      const defaultTerms = buildTwoTermCalendar(null);
      return res.json({
        calendar_id: 0,
        academic_year: `${yr}-${yr + 1}`,
        term_start_date: defaultTerms[0].start_date,
        term_end_date: defaultTerms[1].end_date,
        exam_period_start: defaultTerms[1].exam_start_date,
        exam_period_end: defaultTerms[1].exam_end_date,
        break_periods: '',
        terms: defaultTerms,
        status: 'ACTIVE'
      });
    }

    const termsList = buildTwoTermCalendar(currentYear);
    const calendar = {
      calendar_id: currentYear.year_id,
      academic_year: currentYear.year_name,
      term_start_date: currentYear.start_date ? currentYear.start_date.toISOString() : null,
      term_end_date: currentYear.end_date ? currentYear.end_date.toISOString() : null,
      exam_period_start: termsList[1]?.exam_start_date || (currentYear.end_date ? currentYear.end_date.toISOString() : null),
      exam_period_end: termsList[1]?.exam_end_date || (currentYear.end_date ? currentYear.end_date.toISOString() : null),
      break_periods: typeof currentYear.breaks === 'string' ? currentYear.breaks : JSON.stringify(currentYear.breaks || []),
      terms: termsList,
      status: currentYear.is_current ? 'ACTIVE' : 'INACTIVE'
    };

    return res.json(calendar);
  } catch (error) {
    logError('Get academic calendar error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Update Academic Calendar (2-Term Calendar)
 * PUT /api/principal/academic-calendar
 */
async function updateAcademicCalendar(req, res) {
  try {
    const { academic_year, term_start_date, term_end_date, exam_period_start, exam_period_end, break_periods, terms } = req.body;
    const cleanYear = normalizeTrimmedString(academic_year);

    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required and must be 20 characters or fewer.' });
    }

    let normalizedTerms = [];
    let yearStartDate = null;
    let yearEndDate = null;

    if (Array.isArray(terms) && terms.length === 2) {
      for (let i = 0; i < 2; i++) {
        const term = terms[i] || {};
        const tStart = parseValidDate(term.start_date);
        const tEnd = parseValidDate(term.end_date);
        if (!tStart || !tEnd) {
          return res.status(400).json({ error: `Valid start and end dates are required for Term ${i + 1}.` });
        }
        if (tEnd <= tStart) {
          return res.status(400).json({ error: `Term ${i + 1} end date must be after its start date.` });
        }

        let exStartStr = null;
        let exEndStr = null;
        if (term.exam_start_date || term.exam_end_date) {
          const exStart = parseValidDate(term.exam_start_date);
          const exEnd = parseValidDate(term.exam_end_date);
          if (!exStart || !exEnd) {
            return res.status(400).json({ error: `Term ${i + 1} exam start and end must both be valid dates.` });
          }
          if (exEnd < exStart) {
            return res.status(400).json({ error: `Term ${i + 1} exam end date cannot be before exam start date.` });
          }
          exStartStr = exStart.toISOString().split('T')[0];
          exEndStr = exEnd.toISOString().split('T')[0];
        }

        normalizedTerms.push({
          term_number: i + 1,
          name: normalizeTrimmedString(term.name) || `Term ${i + 1} (Semester ${i + 1})`,
          start_date: tStart.toISOString().split('T')[0],
          end_date: tEnd.toISOString().split('T')[0],
          exam_start_date: exStartStr,
          exam_end_date: exEndStr,
          break_periods: normalizeTrimmedString(term.break_periods) || '',
        });
      }

      if (new Date(normalizedTerms[1].start_date) < new Date(normalizedTerms[0].end_date)) {
        return res.status(400).json({ error: 'Term 2 start date cannot be earlier than Term 1 end date.' });
      }
      yearStartDate = new Date(normalizedTerms[0].start_date);
      yearEndDate = new Date(normalizedTerms[1].end_date);
    } else {
      yearStartDate = parseValidDate(term_start_date);
      yearEndDate = parseValidDate(term_end_date);
      if (!yearStartDate || !yearEndDate) {
        return res.status(400).json({ error: 'Valid term_start_date and term_end_date (or 2 terms) are required.' });
      }
      if (yearEndDate <= yearStartDate) {
        return res.status(400).json({ error: 'Term end date must be after term start date.' });
      }
      if (exam_period_start || exam_period_end) {
        const examStart = parseValidDate(exam_period_start);
        const examEnd = parseValidDate(exam_period_end);
        if (!examStart || !examEnd || examEnd < examStart) {
          return res.status(400).json({ error: 'Exam period dates must be valid and properly ordered.' });
        }
      }
      const existingCurrent = await prisma.academicYear.findFirst({ where: { is_current: true } });
      normalizedTerms = buildTwoTermCalendar({
        start_date: yearStartDate,
        end_date: yearEndDate,
        terms: existingCurrent?.terms,
      });
    }

    const updatedYear = await prisma.$transaction(async (tx) => {
      const currentYear = await tx.academicYear.findFirst({ where: { is_current: true } });
      if (!parseConsecutiveAcademicYearName(cleanYear) && cleanYear !== currentYear?.year_name) {
        throw Object.assign(new Error('Academic year must use consecutive Gregorian years in YYYY-YYYY format.'), { statusCode: 400 });
      }

      const conflict = await findAcademicYearConflictInDatabase(tx, {
        yearName: cleanYear,
        startDate: yearStartDate,
        endDate: yearEndDate,
        excludeYearId: currentYear?.year_id
      });
      if (conflict) {
        const message = conflict.type === 'duplicate'
          ? `Academic year "${cleanYear}" already exists.`
          : `The dates overlap academic year "${conflict.year.year_name}".`;
        throw Object.assign(new Error(message), { statusCode: 409 });
      }

      if (currentYear) {
        return tx.academicYear.update({
          where: { year_id: currentYear.year_id },
          data: {
            year_name: cleanYear,
            start_date: yearStartDate,
            end_date: yearEndDate,
            terms: normalizedTerms,
            breaks: break_periods !== undefined ? break_periods : currentYear.breaks
          }
        });
      }
      return tx.academicYear.create({
        data: {
          year_name: cleanYear,
          start_date: yearStartDate,
          end_date: yearEndDate,
          terms: normalizedTerms,
          breaks: break_periods || '',
          is_current: true
        }
      });
    }, { isolationLevel: 'Serializable' });

    const principalId = await getPrincipalId(req).catch(() => null);
    await recordAuditLog(principalId, 'UPDATE_ACADEMIC_CALENDAR', {
      academic_year: updatedYear.year_name,
      term1: `${normalizedTerms[0]?.start_date} to ${normalizedTerms[0]?.end_date}`,
      term2: `${normalizedTerms[1]?.start_date} to ${normalizedTerms[1]?.end_date}`,
    }, req);

    const calendar = {
      calendar_id: updatedYear.year_id,
      academic_year: updatedYear.year_name,
      term_start_date: updatedYear.start_date.toISOString(),
      term_end_date: updatedYear.end_date.toISOString(),
      exam_period_start: normalizedTerms[1]?.exam_start_date || updatedYear.end_date.toISOString(),
      exam_period_end: normalizedTerms[1]?.exam_end_date || updatedYear.end_date.toISOString(),
      break_periods: typeof updatedYear.breaks === 'string' ? updatedYear.breaks : JSON.stringify(updatedYear.breaks || []),
      terms: normalizedTerms,
      status: updatedYear.is_current ? 'ACTIVE' : 'INACTIVE'
    };

    return res.json(calendar);
  } catch (error) {
    logError('Update academic calendar error:', error);
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    if (error.code === 'P2002' || error.code === 'P2034') {
      return res.status(409).json({ error: 'Academic year already exists or conflicts with another year. Refresh and retry.' });
    }
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Configure Academic Year
 * POST /api/principal/settings/academic-year
 */
async function createAcademicYear(req, res) {
  try {
    const { year_name, start_date, end_date, terms, breaks } = req.body;
    const cleanYear = normalizeTrimmedString(year_name);
    const startDate = parseValidDate(start_date);
    const endDate = parseValidDate(end_date);

    if (!parseConsecutiveAcademicYearName(cleanYear)) {
      return res.status(400).json({ error: 'Academic year must use consecutive Gregorian years in YYYY-YYYY format (e.g. 2025-2026).' });
    }
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Valid start_date and end_date are required.' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ error: 'End date must be after start date.' });
    }

    const academicYear = await prisma.$transaction(async (tx) => {
      const conflict = await findAcademicYearConflictInDatabase(tx, {
        yearName: cleanYear,
        startDate,
        endDate
      });
      if (conflict) {
        const message = conflict.type === 'duplicate'
          ? `Academic year "${cleanYear}" already exists.`
          : `The dates overlap academic year "${conflict.year.year_name}".`;
        throw Object.assign(new Error(message), { statusCode: 409 });
      }
      await tx.academicYear.updateMany({
        data: { is_current: false }
      });

      return tx.academicYear.create({
        data: {
          year_name: cleanYear,
          start_date: startDate,
          end_date: endDate,
          is_current: true,
          terms: terms ?? [],
          breaks: breaks ?? []
        }
      });
    }, { isolationLevel: 'Serializable' });

    return res.status(201).json(academicYear);
  } catch (error) {
    logError('Create academic year error:', error);
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    if (error.code === 'P2002' || error.code === 'P2034') {
      return res.status(409).json({ error: 'Academic year already exists or conflicts with another year. Refresh and retry.' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Academic Years
 * GET /api/principal/settings/academic-year
 */
async function getAcademicYears(req, res) {
  try {
    const years = await prisma.academicYear.findMany({
      orderBy: { year_name: 'desc' }
    });
    return res.json(years);
  } catch (error) {
    logError('Get academic years error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

function parseAddisAbabaDateTime(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const iso = value.includes('T')
    ? `${value}${/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? '' : '+03:00'}`
    : `${value}T00:00:00+03:00`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function getRegistrationWindow(req, res) {
  try {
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
    return res.json({
      is_open: isOpen,
      opens_at: window?.opens_at || null,
      closes_at: window?.closes_at || null,
      is_closed: window?.is_closed || false,
      timezone: 'Africa/Addis_Ababa'
    });
  } catch (error) {
    logError('Get registration window error:', error);
    return res.status(500).json({ error: 'Unable to get registration window.' });
  }
}

async function updateRegistrationWindow(req, res) {
  try {
    const { opens_at, closes_at, close_now } = req.body || {};
    let opens = parseAddisAbabaDateTime(opens_at);
    let closes = parseAddisAbabaDateTime(closes_at);
    if (close_now) {
      const now = new Date();
      opens = opens || new Date(now.getTime() - 24 * 60 * 60 * 1000);
      closes = now;
    } else {
      if (!opens || !closes) {
        return res.status(400).json({ error: 'opens_at and closes_at must be valid dates.' });
      }
      if (closes <= opens) {
        return res.status(400).json({ error: 'Closing date must be after opening date.' });
      }
    }

    const existing = await prisma.registrationWindow.findFirst({
      orderBy: { window_id: 'desc' }
    });
    const data = {
      opens_at: opens,
      closes_at: closes,
      is_closed: Boolean(close_now),
      updated_by: req.user?.user_id || null
    };
    const window = existing
      ? await prisma.registrationWindow.update({ where: { window_id: existing.window_id }, data })
      : await prisma.registrationWindow.create({ data });

    const isOpen = !window.is_closed && window.opens_at.getTime() <= Date.now() && Date.now() <= window.closes_at.getTime();
    return res.json({
      success: true,
      is_open: isOpen,
      opens_at: window.opens_at,
      closes_at: window.closes_at,
      is_closed: window.is_closed,
      timezone: 'Africa/Addis_Ababa'
    });
  } catch (error) {
    logError('Update registration window error:', error);
    return res.status(500).json({ error: 'Unable to update registration window.' });
  }
}

/**
 * Set Grading Scale
 * POST /api/principal/settings/grading-scale
 */
async function createGradingScale(req, res) {
  try {
    const { scale_name, grade_level, min_pass_score, grading_criteria } = req.body;
    const cleanName = normalizeTrimmedString(scale_name);
    const parsedGradeLevel = grade_level === 0 || grade_level === '0' ? 0 : parsePositiveInt(grade_level);
    const parsedMinPass = Number(min_pass_score);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Scale name must be between 2 and 100 characters.' });
    }
    if (parsedGradeLevel === null || parsedGradeLevel < 0 || parsedGradeLevel > 12) {
      return res.status(400).json({ error: 'Grade level must be 0 (all grades) or between 1 and 12.' });
    }
    if (!Number.isFinite(parsedMinPass) || parsedMinPass < 0 || parsedMinPass > 100) {
      return res.status(400).json({ error: 'Minimum pass score must be between 0 and 100.' });
    }
    if (!grading_criteria || (Array.isArray(grading_criteria) && grading_criteria.length === 0)) {
      return res.status(400).json({ error: 'Grading criteria is required.' });
    }

    const scale = await prisma.gradingScale.create({
      data: {
        scale_name: cleanName,
        grade_level: parsedGradeLevel,
        min_pass_score: parsedMinPass,
        grading_criteria
      }
    });

    return res.status(201).json(scale);
  } catch (error) {
    logError('Create grading scale error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Grading Scales
 * GET /api/principal/settings/grading-scale
 */
async function getGradingScales(req, res) {
  try {
    const scales = await prisma.gradingScale.findMany();
    return res.json(scales);
  } catch (error) {
    logError('Get grading scales error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Manage School Fees
 * POST /api/principal/settings/fees
 */
async function createSchoolFee(req, res) {
  try {
    const { fee_name, fee_type, grade_level, amount, description, academic_year } = req.body;
    const cleanName = normalizeTrimmedString(fee_name);
    const cleanType = normalizeTrimmedString(fee_type).toUpperCase();
    const cleanYear = normalizeTrimmedString(academic_year);
    const parsedGradeLevel = grade_level === 0 || grade_level === '0' ? 0 : parsePositiveInt(grade_level);
    const parsedAmount = Number(amount);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Fee name must be between 2 and 100 characters.' });
    }
    const validFeeTypes = ['TUITION', 'REGISTRATION', 'LAB', 'LIBRARY', 'EXTRACURRICULAR', 'SPORTS', 'EXAM', 'OTHER'];
    if (!cleanType || !validFeeTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Fee type must be one of: ${validFeeTypes.join(', ')}.` });
    }
    if (parsedGradeLevel === null || parsedGradeLevel < 0 || parsedGradeLevel > 12) {
      return res.status(400).json({ error: 'Grade level must be 0 (all grades) or between 1 and 12.' });
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 10000000) {
      return res.status(400).json({ error: 'Fee amount must be greater than 0.' });
    }
    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required (max 20 characters).' });
    }

    const fee = await prisma.schoolFee.create({
      data: {
        fee_name: cleanName,
        fee_type: cleanType,
        grade_level: parsedGradeLevel,
        amount: parsedAmount,
        description: normalizeTrimmedString(description) || null,
        academic_year: cleanYear
      }
    });

    return res.status(201).json(fee);
  } catch (error) {
    logError('Create school fee error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get School Fees
 * GET /api/principal/settings/fees
 */
async function getSchoolFees(req, res) {
  try {
    const { academic_year } = req.query;
    const fees = await prisma.schoolFee.findMany({
      where: academic_year ? { academic_year } : undefined
    });
    return res.json(fees);
  } catch (error) {
    logError('Get school fees error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Create Academic Policy
 * POST /api/principal/settings/policies
 */
async function createAcademicPolicy(req, res) {
  try {
    const { policy_name, policy_type, content, effective_date } = req.body;
    const cleanName = normalizeTrimmedString(policy_name);
    const cleanType = normalizeTrimmedString(policy_type).toUpperCase();
    const cleanContent = normalizeTrimmedString(content);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Policy name must be between 3 and 200 characters.' });
    }
    if (!cleanType || cleanType.length > 50) {
      return res.status(400).json({ error: 'Policy type is required (max 50 characters).' });
    }
    if (!cleanContent || cleanContent.length < 10) {
      return res.status(400).json({ error: 'Policy content must be at least 10 characters.' });
    }

    const effectiveDate = parseValidDate(effective_date);
    if (!effectiveDate) {
      return res.status(400).json({ error: 'Valid effective_date is required.' });
    }

    const policy = await prisma.academicPolicy.create({
      data: {
        policy_name: cleanName,
        policy_type: cleanType,
        content: cleanContent,
        effective_date: effectiveDate,
        file_url: req.file ? `/uploads/policies/${req.file.filename}` : null,
        file_name: req.file ? req.file.originalname : null
      }
    });

    return res.status(201).json(policy);
  } catch (error) {
    logError('Create academic policy error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Get Academic Policies
 * GET /api/principal/settings/policies
 */
async function getAcademicPolicies(req, res) {
  try {
    const policies = await prisma.academicPolicy.findMany({
      where: { is_active: true },
      orderBy: { policy_type: 'asc' }
    });
    return res.json(policies);
  } catch (error) {
    logError('Get academic policies error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Update Academic Policy
 * PUT /api/principal/settings/policies/:id
 */
async function updateAcademicPolicy(req, res) {
  try {
    const policyId = parsePositiveInt(req.params.id);
    if (!policyId) {
      return res.status(400).json({ error: 'Invalid policy ID' });
    }
    const { policy_name, policy_type, content, effective_date } = req.body;
    const cleanName = normalizeTrimmedString(policy_name);
    const cleanType = normalizeTrimmedString(policy_type).toUpperCase();
    const cleanContent = normalizeTrimmedString(content);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Policy name must be between 3 and 200 characters.' });
    }
    if (!cleanType || cleanType.length > 50) {
      return res.status(400).json({ error: 'Policy type is required (max 50 characters).' });
    }
    if (!cleanContent || cleanContent.length < 10) {
      return res.status(400).json({ error: 'Policy content must be at least 10 characters.' });
    }

    const effectiveDate = parseValidDate(effective_date);
    if (!effectiveDate) {
      return res.status(400).json({ error: 'Valid effective_date is required.' });
    }

    const existing = await prisma.academicPolicy.findUnique({ where: { policy_id: policyId } });
    if (!existing) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    const policy = await prisma.academicPolicy.update({
      where: { policy_id: policyId },
      data: {
        policy_name: cleanName,
        policy_type: cleanType,
        content: cleanContent,
        effective_date: effectiveDate,
        ...(req.file
          ? { file_url: `/uploads/policies/${req.file.filename}`, file_name: req.file.originalname }
          : {})
      }
    });

    return res.json(policy);
  } catch (error) {
    logError('Update academic policy error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Academic Policy
 * DELETE /api/principal/settings/policies/:id
 */
async function deleteAcademicPolicy(req, res) {
  try {
    const policyId = parsePositiveInt(req.params.id);
    if (!policyId) {
      return res.status(400).json({ error: 'Invalid policy ID' });
    }

    const existing = await prisma.academicPolicy.findUnique({ where: { policy_id: policyId } });
    if (!existing) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    await prisma.academicPolicy.update({
      where: { policy_id: policyId },
      data: { is_active: false }
    });

    return res.json({ message: 'Policy deleted successfully' });
  } catch (error) {
    logError('Delete academic policy error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getSchoolSettings,
  getSchoolProfile,
  updateSchoolProfile,
  updateSchoolSettings,
  getAcademicCalendar,
  updateAcademicCalendar,
  createAcademicYear,
  getAcademicYears,
  getRegistrationWindow,
  updateRegistrationWindow,
  createGradingScale,
  getGradingScales,
  createSchoolFee,
  getSchoolFees,
  createAcademicPolicy,
  getAcademicPolicies,
  updateAcademicPolicy,
  deleteAcademicPolicy,
};
