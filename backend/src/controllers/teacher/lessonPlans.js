const { prisma, logError, getTeacherId } = require('./shared');


// ============================================================
// LESSON PLANS
// ============================================================

/**
 * Get Teacher's Lesson Plans
 * GET /api/teacher/lesson-plans
 */
async function getLessonPlans(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId, status } = req.query;

    const whereClause = { teacher_id: teacherId };

    if (classId) {
      whereClause.class_subject = { class_id: parseInt(classId) };
    }

    if (status) {
      whereClause.status = status;
    }

    const lessonPlans = await prisma.lessonPlan.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        },
        reviewer: {
          select: {
            full_name: true
          }
        }
      },
      orderBy: { submitted_at: 'desc' }
    });

    res.json(lessonPlans);
  } catch (error) {
    logError('Error fetching lesson plans:', error);
    res.status(500).json({ error: 'Failed to fetch lesson plans' });
  }
}


/**
 * Create Lesson Plan
 * POST /api/teacher/lesson-plans
 */
async function createLessonPlan(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const {
      class_subject_id,
      title,
      objectives,
      materials,
      activities,
      assessment,
      week_number,
      term
    } = req.body;

    if (!class_subject_id || isNaN(parseInt(class_subject_id))) {
      return res.status(400).json({ error: 'Valid class subject ID is required' });
    }

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 200) {
      return res.status(400).json({ error: 'Lesson plan title must be between 3 and 200 characters' });
    }

    const parsedWeek = parseInt(week_number);
    if (isNaN(parsedWeek) || parsedWeek < 1 || parsedWeek > 52) {
      return res.status(400).json({ error: 'Week number must be an integer between 1 and 52' });
    }

    if (!term || typeof term !== 'string' || term.trim().length === 0) {
      return res.status(400).json({ error: 'Term is required' });
    }

    if (!objectives || (Array.isArray(objectives) && objectives.length === 0)) {
      return res.status(400).json({ error: 'At least one learning objective is required' });
    }

    // Verify teacher has access to this class subject
    const classSubject = await prisma.classSubject.findUnique({
      where: {
        class_subject_id: parseInt(class_subject_id)
      }
    });

    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject not found' });
    }

    if (classSubject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const lessonPlan = await prisma.lessonPlan.create({
      data: {
        teacher_id: teacherId,
        class_subject_id: parseInt(class_subject_id),
        title: title.trim(),
        objectives,
        materials: materials || [],
        activities: activities || [],
        assessment: assessment || null,
        week_number: parsedWeek,
        term: term.trim(),
        status: 'PENDING'
      },
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        }
      }
    });

    res.status(201).json(lessonPlan);
  } catch (error) {
    logError('Error creating lesson plan:', error);
    res.status(500).json({ error: 'Failed to create lesson plan' });
  }
}


/**
 * Update Lesson Plan
 * PUT /api/teacher/lesson-plans/:lessonPlanId
 */
async function updateLessonPlan(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { lessonPlanId } = req.params;
    const {
      title,
      objectives,
      materials,
      activities,
      assessment,
      week_number,
      term
    } = req.body;

    if (!lessonPlanId || isNaN(parseInt(lessonPlanId))) {
      return res.status(400).json({ error: 'Valid lesson plan ID is required' });
    }

    if (title !== undefined && (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 200)) {
      return res.status(400).json({ error: 'Lesson plan title must be between 3 and 200 characters' });
    }

    let parsedWeek;
    if (week_number !== undefined) {
      parsedWeek = parseInt(week_number);
      if (isNaN(parsedWeek) || parsedWeek < 1 || parsedWeek > 52) {
        return res.status(400).json({ error: 'Week number must be an integer between 1 and 52' });
      }
    }

    if (term !== undefined && (typeof term !== 'string' || term.trim().length === 0)) {
      return res.status(400).json({ error: 'Term cannot be empty' });
    }

    // Verify teacher owns this lesson plan
    const lessonPlan = await prisma.lessonPlan.findUnique({
      where: { lesson_plan_id: parseInt(lessonPlanId) }
    });

    if (!lessonPlan || lessonPlan.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (lessonPlan.status !== 'PENDING' && lessonPlan.status !== 'REJECTED') {
      return res.status(400).json({ error: 'Cannot update lesson plan that is already approved' });
    }

    const updated = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(lessonPlanId) },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(objectives !== undefined && { objectives }),
        ...(materials !== undefined && { materials }),
        ...(activities !== undefined && { activities }),
        ...(assessment !== undefined && { assessment }),
        ...(parsedWeek !== undefined && { week_number: parsedWeek }),
        ...(term !== undefined && { term: term.trim() }),
        status: 'PENDING' // Reset to pending when updated
      },
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        }
      }
    });

    res.json(updated);
  } catch (error) {
    logError('Error updating lesson plan:', error);
    res.status(500).json({ error: 'Failed to update lesson plan' });
  }
}


/**
 * Submit Lesson Plan for Approval
 * POST /api/teacher/lesson-plans/:lessonPlanId/submit
 */
async function submitLessonPlan(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { lessonPlanId } = req.params;

    if (!lessonPlanId || isNaN(parseInt(lessonPlanId))) {
      return res.status(400).json({ error: 'Valid lesson plan ID is required' });
    }

    const lessonPlan = await prisma.lessonPlan.findUnique({
      where: { lesson_plan_id: parseInt(lessonPlanId) }
    });

    if (!lessonPlan || lessonPlan.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.lessonPlan.update({
      where: { lesson_plan_id: parseInt(lessonPlanId) },
      data: { status: 'PENDING' }
    });

    res.json(updated);
  } catch (error) {
    logError('Error submitting lesson plan:', error);
    res.status(500).json({ error: 'Failed to submit lesson plan' });
  }
}


// ============================================================
// COURSE MATERIALS
// ============================================================

/**
 * Get Course Materials
 * GET /api/teacher/materials
 */
async function getMaterials(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.query;

    const whereClause = { created_by: teacherId };

    if (classId) {
      whereClause.class_subject = { class_id: parseInt(classId) };
    }

    const materials = await prisma.courseMaterial.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(materials.map(m => ({
      material_id: m.material_id,
      title: m.title,
      description: m.description,
      category: m.material_type,
      file_type: m.material_type,
      file_url: m.file_url,
      uploaded_at: m.created_at,
      class_name: m.class_subject.school_class.class_name,
      subject_name: m.class_subject.subject.subject_name
    })));
  } catch (error) {
    logError('Error fetching materials:', error);
    res.status(500).json({ error: 'Failed to fetch materials' });
  }
}


/**
 * Create Course Material
 * POST /api/teacher/materials
 */
async function createMaterial(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { title, description, file_type, class_id } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Find class_subject for this class and teacher
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        class_id: parseInt(class_id),
        teacher_id: teacherId
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const material = await prisma.courseMaterial.create({
      data: {
        class_subject_id: classSubject.class_subject_id,
        title,
        description,
        material_type: file_type || 'PDF',
        file_url: `/uploads/materials/${file.filename}`,
        file_size: file.size,
        created_by: teacherId
      }
    });

    res.status(201).json(material);
  } catch (error) {
    logError('Error creating material:', error);
    res.status(500).json({ error: 'Failed to create material' });
  }
}


/**
 * Delete Course Material
 * DELETE /api/teacher/materials/:materialId
 */
async function deleteMaterial(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { materialId } = req.params;

    const material = await prisma.courseMaterial.findFirst({
      where: {
        material_id: parseInt(materialId),
        created_by: teacherId
      }
    });

    if (!material) {
      return res.status(404).json({ error: 'Material not found' });
    }

    await prisma.materialProgress.deleteMany({
      where: { material_id: parseInt(materialId) }
    });

    await prisma.courseMaterial.delete({
      where: { material_id: parseInt(materialId) }
    });

    res.json({ message: 'Material deleted successfully' });
  } catch (error) {
    logError('Error deleting material:', error);
    res.status(500).json({ error: 'Failed to delete material' });
  }
}

module.exports = {
  getLessonPlans,
  createLessonPlan,
  updateLessonPlan,
  submitLessonPlan,
  getMaterials,
  createMaterial,
  deleteMaterial,
};
