const { prisma, logError, parsePositiveInt, normalizeTrimmedString, getVPAcademicId } = require('./shared');


// ==================== CURRICULUM MANAGEMENT ====================

/**
 * Get National Curriculum
 * GET /api/vp-academic/curriculum
 */
async function getCurriculum(req, res) {
  try {
    const curriculumMaps = await prisma.curriculumMap.findMany({
      include: {
        subject: true,
        creator: true
      }
    });

    return res.json(curriculumMaps);
  } catch (error) {
    logError('Get curriculum error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Create/Update Subject Offering
 * POST /api/vp-academic/curriculum/subjects
 */
async function manageSubjectOffering(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    if (!subjectId) {
      return res.status(400).json({ error: 'Valid subject_id is required.' });
    }
    const { grade_levels, credit_hour, subject_name } = req.body;
    const updateData = {};
    if (Array.isArray(grade_levels)) {
      const validGrades = grade_levels.map(Number).filter(g => Number.isInteger(g) && g >= 1 && g <= 12);
      if (validGrades.length !== grade_levels.length) {
        return res.status(400).json({ error: 'Grade levels must be integers between 1 and 12.' });
      }
      updateData.grade_levels = validGrades;
    }
    if (credit_hour !== undefined) {
      const ch = parsePositiveInt(credit_hour);
      if (!ch || ch > 20) {
        return res.status(400).json({ error: 'Credit hour must be between 1 and 20.' });
      }
      updateData.credit_hour = ch;
    }
    if (subject_name !== undefined) {
      const clean = normalizeTrimmedString(subject_name);
      if (!clean || clean.length < 2) {
        return res.status(400).json({ error: 'Subject name must be at least 2 characters.' });
      }
      updateData.subject_name = clean;
    }

    const subject = await prisma.subject.update({
      where: { subject_id: subjectId },
      data: updateData
    });

    return res.json(subject);
  } catch (error) {
    logError('Manage subject offering error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Set Curriculum Objectives
 * POST /api/vp-academic/curriculum/objectives
 */
async function setCurriculumObjectives(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    const gradeLevel = parsePositiveInt(req.body?.grade_level);
    const term = normalizeTrimmedString(req.body?.term) || 'Term 1';
    const objectives = Array.isArray(req.body?.objectives)
      ? req.body.objectives.map(String).map(s => s.trim()).filter(Boolean)
      : (Array.isArray(req.body?.learning_objectives) ? req.body.learning_objectives.map(String).filter(Boolean) : []);
    const standards = Array.isArray(req.body?.outcomes)
      ? req.body.outcomes.map(String).map(s => s.trim()).filter(Boolean)
      : (Array.isArray(req.body?.alignment_standards) ? req.body.alignment_standards.map(String).filter(Boolean) : []);
    const topics = req.body?.topics || [];

    if (!subjectId || !gradeLevel || gradeLevel < 1 || gradeLevel > 12) {
      return res.status(400).json({ error: 'Valid subject_id and grade_level (1-12) are required.' });
    }
    if (objectives.length === 0) {
      return res.status(400).json({ error: 'At least one learning objective is required.' });
    }

    const vpId = await getVPAcademicId(req);
    const curriculumMap = await prisma.curriculumMap.upsert({
      where: {
        subject_id_grade_level_term: {
          subject_id: subjectId,
          grade_level: gradeLevel,
          term
        }
      },
      update: {
        topics,
        learning_objectives: objectives,
        alignment_standards: standards
      },
      create: {
        subject_id: subjectId,
        grade_level: gradeLevel,
        term,
        topics,
        learning_objectives: objectives,
        alignment_standards: standards,
        created_by: vpId
      }
    });

    return res.json(curriculumMap);
  } catch (error) {
    logError('Set curriculum objectives error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Map Subject to Department
 * PUT /api/vp-academic/curriculum/map-department
 */
async function mapSubjectToDepartment(req, res) {
  try {
    const subjectId = parsePositiveInt(req.body?.subject_id);
    const cleanDepartment = normalizeTrimmedString(req.body?.department);
    if (!subjectId || !cleanDepartment) {
      return res.status(400).json({ error: 'Valid subject_id and department name are required.' });
    }

    const updated = await prisma.subject.update({
      where: { subject_id: subjectId },
      data: { department: cleanDepartment }
    });

    return res.json(updated);
  } catch (error) {
    logError('Map subject to department error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Curriculum Compliance
 * GET /api/vp-academic/curriculum/compliance
 */
async function getCurriculumCompliance(req, res) {
  try {
    const subjects = await prisma.subject.findMany();
    const curriculumMaps = await prisma.curriculumMap.findMany();

    const compliance = {
      total_subjects: subjects.length,
      mapped_subjects: curriculumMaps.length,
      compliance_rate: subjects.length > 0 
        ? ((curriculumMaps.length / subjects.length) * 100).toFixed(1)
        : 0,
      missing_mappings: subjects.length - curriculumMaps.length
    };

    return res.json(compliance);
  } catch (error) {
    logError('Curriculum compliance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Export Curriculum Guide
 * GET /api/vp-academic/curriculum/export
 */
async function exportCurriculumGuide(req, res) {
  try {
    const curriculumMaps = await prisma.curriculumMap.findMany({
      include: {
        subject: true
      }
    });

    return res.json({
      message: 'Curriculum guide export',
      data: curriculumMaps,
      format: req.query.format || 'json'
    });
  } catch (error) {
    logError('Export curriculum guide error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getCurriculum,
  manageSubjectOffering,
  setCurriculumObjectives,
  mapSubjectToDepartment,
  getCurriculumCompliance,
  exportCurriculumGuide,
};
