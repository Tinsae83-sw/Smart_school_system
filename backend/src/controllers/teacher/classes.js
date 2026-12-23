const { prisma, logError, getTeacherId } = require('./shared');


/**
 * Get Teacher's Classes
 * GET /api/teacher/classes
 */
async function getTeacherClasses(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    console.log(`Fetching classes for teacher_id: ${teacherId}`);

    const classSubjects = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId },
      include: {
        school_class: true,
        subject: true
      }
    });

    console.log(`Found ${classSubjects.length} classes for teacher ${teacherId}`);
    classSubjects.forEach(cs => {
      console.log(`  - ${cs.school_class?.class_name} - ${cs.subject?.subject_name} (class_subject_id: ${cs.class_subject_id})`);
    });

    res.json(classSubjects);
  } catch (error) {
    logError('Error fetching teacher classes:', error);
    res.status(500).json({ error: 'Failed to fetch classes' });
  }
}


/**
 * Get Class Roster
 * GET /api/teacher/classes/:classId/roster
 */
async function getClassRoster(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    // Verify teacher has access to this class
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const students = await prisma.student.findMany({
      where: { current_class_id: parseInt(classId) },
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            email: true,
            phone_number: true
          }
        },
        student_parents: {
          include: {
            parent: {
              include: {
                user: {
                  select: {
                    full_name: true,
                    phone_number: true,
                    email: true
                  }
                }
              }
            }
          }
        }
      }
    });

    res.json(students);
  } catch (error) {
    logError('Error fetching class roster:', error);
    res.status(500).json({ error: 'Failed to fetch roster' });
  }
}


/**
 * Get Student Profile
 * GET /api/teacher/students/:studentId
 */
async function getStudentProfile(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { studentId } = req.params;

    // Verify teacher has access to this student
    const teacherClasses = await prisma.classSubject.findMany({
      where: { teacher_id: teacherId },
      select: { class_id: true }
    });

    const classIds = teacherClasses.map(cs => cs.class_id);

    const student = await prisma.student.findUnique({
      where: { student_id: parseInt(studentId) },
      include: {
        user: true,
        current_class: true,
        attendance_records: {
          where: { school_class: { class_id: { in: classIds } } },
          orderBy: { date: 'desc' },
          take: 30
        },
        submissions: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: { subject: true }
                }
              }
            },
            grade: true
          }
        }
      }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    if (!classIds.includes(student.current_class_id)) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    res.json(student);
  } catch (error) {
    logError('Error fetching student profile:', error);
    res.status(500).json({ error: 'Failed to fetch student profile' });
  }
}


/**
 * Get Class Timetable
 * GET /api/teacher/classes/:classId/timetable
 */
async function getClassTimetable(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    // Verify teacher has access to this class
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const timetable = await prisma.classSchedule.findMany({
      where: { class_id: parseInt(classId) },
      include: {
        subject: true,
        teacher: {
          include: { user: true }
        }
      },
      orderBy: [{ day_of_week: 'asc' }, { period: 'asc' }]
    });

    res.json(timetable);
  } catch (error) {
    logError('Error fetching class timetable:', error);
    res.status(500).json({ error: 'Failed to fetch timetable' });
  }
}


/**
 * Get Teacher's Personal Timetable
 * GET /api/teacher/timetable
 */
async function getTeacherTimetable(req, res) {
  try {
    const teacherId = await getTeacherId(req);

    const timetable = await prisma.classSchedule.findMany({
      where: { teacher_id: teacherId },
      include: {
        school_class: true,
        subject: true
      },
      orderBy: [{ day_of_week: 'asc' }, { period: 'asc' }]
    });

    res.json(timetable);
  } catch (error) {
    logError('Error fetching teacher timetable:', error);
    res.status(500).json({ error: 'Failed to fetch timetable' });
  }
}

module.exports = {
  getTeacherClasses,
  getClassRoster,
  getStudentProfile,
  getClassTimetable,
  getTeacherTimetable,
};
