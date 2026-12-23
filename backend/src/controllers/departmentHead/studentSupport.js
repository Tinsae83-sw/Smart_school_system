const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== STUDENT SUPPORT ====================

/**
 * Get All Students by Class
 * GET /api/department-head/students
 */
async function getStudentsByClass(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { class_id } = req.query;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Build where clause for class filter
    const where = {};
    if (class_id) {
      where.current_class_id = parseInt(class_id);
    }

    // Get students
    const students = await prisma.student.findMany({
      where,
      include: {
        user: true,
        current_class: true
      },
      orderBy: {
        user: {
          full_name: 'asc'
        }
      }
    });

    // Group students by class
    const studentsByClass = {};
    students.forEach(student => {
      const className = student.current_class?.class_name || 'Unassigned';
      if (!studentsByClass[className]) {
        studentsByClass[className] = [];
      }
      studentsByClass[className].push({
        student_id: student.student_id,
        full_name: student.user.full_name,
        email: student.user.email,
        class: className,
        enrollment_status: student.enrollment_status,
        grade_level: student.grade_level
      });
    });

    res.json(studentsByClass);
  } catch (error) {
    logError('Error getting students by class:', error);
    res.status(500).json({ error: 'Failed to get students by class' });
  }
}

/**
 * Get At-Risk Students
 * GET /api/department-head/students/at-risk
 */
async function getAtRiskStudents(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    // Get students with low grades in department subjects
    const lowGrades = await prisma.grade.findMany({
      where: {
        score: { lt: 60 },
        submission: {
          assignment: {
            class_subject: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      include: {
        submission: {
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

    const uniqueStudents = new Map();
    lowGrades.forEach(g => {
      const student = g.submission.student;
      if (!uniqueStudents.has(student.student_id)) {
        uniqueStudents.set(student.student_id, {
          student_id: student.student_id,
          full_name: student.user.full_name,
          class: student.current_class?.class_name,
          risk_factors: []
        });
      }
      uniqueStudents.get(student.student_id).risk_factors.push({
        type: 'ACADEMIC',
        subject: g.submission.assignment.class_subject.subject.subject_name,
        score: Number(g.score)
      });
    });

    // Get students with poor attendance
    const poorAttendance = await prisma.attendanceRecord.groupBy({
      by: ['student_id'],
      where: {
        status: 'ABSENT',
        school_class: {
          class_subjects: {
            some: {
              teacher: { department: deptHead.department }
            }
          }
        }
      },
      having: {
        student_id: {
          _count: {
            gt: 5
          }
        }
      }
    });

    for (const record of poorAttendance) {
      const student = await prisma.student.findUnique({
        where: { student_id: record.student_id },
        include: { user: true, current_class: true }
      });
      if (student) {
        if (!uniqueStudents.has(student.student_id)) {
          uniqueStudents.set(student.student_id, {
            student_id: student.student_id,
            full_name: student.user.full_name,
            class: student.current_class?.class_name,
            risk_factors: []
          });
        }
        uniqueStudents.get(student.student_id).risk_factors.push({
          type: 'ATTENDANCE',
          absences: record._count
        });
      }
    }

    res.json(Array.from(uniqueStudents.values()));
  } catch (error) {
    logError('Error getting at-risk students:', error);
    res.status(500).json({ error: 'Failed to get at-risk students' });
  }
}

/**
 * Create Intervention Plan
 * POST /api/department-head/interventions
 */
async function createIntervention(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { student_id, type, description, actions, start_date, end_date } = req.body;

    const intervention = await prisma.interventionPlan.create({
      data: {
        student_id: parseInt(student_id),
        created_by: user_id,
        type,
        description,
        actions,
        start_date: new Date(start_date),
        end_date: end_date ? new Date(end_date) : null,
        status: 'ACTIVE'
      },
      include: {
        student: { include: { user: true } }
      }
    });

    res.status(201).json({ message: 'Intervention plan created', intervention });
  } catch (error) {
    logError('Error creating intervention:', error);
    res.status(500).json({ error: 'Failed to create intervention' });
  }
}

/**
 * Get Intervention Plans
 * GET /api/department-head/interventions
 */
async function getInterventions(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const interventions = await prisma.interventionPlan.findMany({
      where: {
        student: {
          current_class: {
            class_subjects: {
              some: {
                teacher: { department: deptHead.department }
              }
            }
          }
        }
      },
      include: {
        student: { include: { user: true } },
        creator: { select: { full_name: true } }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json(interventions);
  } catch (error) {
    logError('Error getting interventions:', error);
    res.status(500).json({ error: 'Failed to get interventions' });
  }
}

module.exports = {
  getStudentsByClass,
  getAtRiskStudents,
  createIntervention,
  getInterventions,
};
