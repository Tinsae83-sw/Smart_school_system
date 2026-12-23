const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Materials
 * GET /api/student/materials
 */
async function getStudentMaterials(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Get student's current class
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get all class subjects for the student's class
    const classSubjects = await prisma.classSubject.findMany({
      where: { class_id: student.current_class_id },
      select: { class_subject_id: true }
    });

    const classSubjectIds = classSubjects.map(cs => cs.class_subject_id);

    // Get materials for all class subjects
    const materials = await prisma.courseMaterial.findMany({
      where: {
        class_subject_id: { in: classSubjectIds }
      },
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

    const formattedMaterials = materials.map(m => ({
      material_id: m.material_id,
      title: m.title,
      description: m.description,
      category: m.material_type,
      file_type: m.material_type,
      file_url: m.file_url,
      uploaded_at: m.created_at,
      class_name: m.class_subject.school_class.class_name,
      subject_name: m.class_subject.subject.subject_name
    }));

    res.json(formattedMaterials);
  } catch (error) {
    logError('Error fetching student materials:', error);
    res.status(500).json({ error: 'Failed to fetch materials' });
  }
}

module.exports = {
  getStudentMaterials,
};
