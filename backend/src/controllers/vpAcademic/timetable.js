const { prisma, logError } = require('./shared');


// ==================== TIMETABLE & SCHEDULING MANAGEMENT ====================

/**
 * Create Master Timetable
 * POST /api/vp-academic/timetable/master
 */
async function createMasterTimetable(req, res) {
  try {
    const { academic_year, schedules } = req.body;

    const createdSchedules = await prisma.classSchedule.createMany({
      data: schedules
    });

    return res.json({
      message: 'Master timetable created',
      count: createdSchedules.count
    });
  } catch (error) {
    logError('Create master timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Teachers to Classes / Create Class Schedule
 * PUT /api/vp-academic/timetable/assign-teacher
 */
async function assignTeacherToClass(req, res) {
  try {
    const { class_id, subject_id, teacher_id, day_of_week, period, room_number, start_time, end_time } = req.body;

    // If class_subject_id is provided, update existing class_subject
    if (req.body.class_subject_id) {
      const classSubject = await prisma.classSubject.update({
        where: { class_subject_id: req.body.class_subject_id },
        data: { teacher_id }
      });
      return res.json(classSubject);
    }

    // Otherwise, create a new class schedule entry
    const schedule = await prisma.classSchedule.create({
      data: {
        class_id: parseInt(class_id),
        subject_id: parseInt(subject_id),
        teacher_id: parseInt(teacher_id),
        day_of_week,
        period: parseInt(period),
        room_number,
        start_time,
        end_time
      },
      include: {
        school_class: true,
        subject: true,
        teacher: {
          include: {
            user: true
          }
        }
      }
    });

    return res.status(201).json(schedule);
  } catch (error) {
    logError('Assign teacher to class error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Manage Classrooms
 * PUT /api/vp-academic/timetable/assign-classroom
 */
async function assignClassroom(req, res) {
  try {
    const { schedule_id, room_number } = req.body;

    const schedule = await prisma.classSchedule.update({
      where: { schedule_id },
      data: { room_number }
    });

    return res.json(schedule);
  } catch (error) {
    logError('Assign classroom error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Timetable Conflicts
 * GET /api/vp-academic/timetable/conflicts
 */
async function getTimetableConflicts(req, res) {
  try {
    const teacherConflicts = await prisma.classSchedule.groupBy({
      by: ['teacher_id', 'day_of_week', 'period'],
      having: {
        teacher_id: {
          _count: {
            gt: 1
          }
        }
      }
    });

    const classroomConflicts = await prisma.classSchedule.groupBy({
      by: ['room_number', 'day_of_week', 'period'],
      where: {
        room_number: {
          not: null
        }
      },
      having: {
        room_number: {
          _count: {
            gt: 1
          }
        }
      }
    });

    return res.json({
      teacher_conflicts: teacherConflicts,
      classroom_conflicts: classroomConflicts
    });
  } catch (error) {
    logError('Get timetable conflicts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Generate Individual Timetables
 * GET /api/vp-academic/timetable/individual/:type/:id
 */
async function getIndividualTimetable(req, res) {
  try {
    const { type, id } = req.params;

    let schedules;
    if (type === 'teacher') {
      schedules = await prisma.classSchedule.findMany({
        where: { teacher_id: parseInt(id) },
        include: {
          school_class: true,
          subject: true
        }
      });
    } else if (type === 'class') {
      const classId = id === 'all' ? undefined : Number.parseInt(id, 10);
      if (classId !== undefined && (!Number.isInteger(classId) || classId <= 0)) {
        return res.status(400).json({ error: 'Invalid class ID' });
      }

      schedules = await prisma.classSchedule.findMany({
        ...(classId === undefined ? {} : { where: { class_id: classId } }),
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    }

    return res.json(schedules);
  } catch (error) {
    logError('Get individual timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Edit Timetable
 * PUT /api/vp-academic/timetable/:id
 */
async function editTimetable(req, res) {
  try {
    const { id } = req.params;
    const { day_of_week, period, subject_id, teacher_id, room_number, start_time, end_time } = req.body;

    const schedule = await prisma.classSchedule.update({
      where: { schedule_id: parseInt(id) },
      data: {
        day_of_week,
        period,
        subject_id,
        teacher_id,
        room_number,
        start_time,
        end_time
      }
    });

    return res.json(schedule);
  } catch (error) {
    logError('Edit timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Substitute Teacher Assignments
 * GET /api/vp-academic/timetable/substitutes
 */
async function getSubstituteAssignments(req, res) {
  try {
    const teacherUserIds = (
      await prisma.teacher.findMany({ select: { user_id: true } })
    ).map((t) => t.user_id);

    const leaveRequests = teacherUserIds.length
      ? await prisma.staffLeaveRequest.findMany({
          where: {
            status: 'APPROVED',
            user_id: { in: teacherUserIds },
            start_date: { lte: new Date() },
            end_date: { gte: new Date() }
          },
          include: {
            staff: {
              include: {
                user: true
              }
            }
          }
        })
      : [];

    const userIds = [...new Set(leaveRequests.map((l) => l.user_id).filter(Boolean))];
    const users = await prisma.user.findMany({
      where: { user_id: { in: userIds } }
    });
    const userMap = new Map(users.map((u) => [u.user_id, u]));

    const teacherLeave = leaveRequests.map((l) => ({
      ...l,
      user: userMap.get(l.user_id) || l.staff?.user || null,
      original_teacher: {
        user: userMap.get(l.user_id) || l.staff?.user || null
      },
      date: l.start_date,
      status: l.leave_type
    }));

    return res.json(teacherLeave);
  } catch (error) {
    logError('Get substitute assignments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Export Timetable
 * GET /api/vp-academic/timetable/export
 */
async function exportTimetable(req, res) {
  try {
    const { class_id, teacher_id, format } = req.query;

    let schedules;
    if (class_id) {
      schedules = await prisma.classSchedule.findMany({
        where: { class_id: parseInt(class_id) },
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    } else if (teacher_id) {
      schedules = await prisma.classSchedule.findMany({
        where: { teacher_id: parseInt(teacher_id) },
        include: {
          school_class: true,
          subject: true
        }
      });
    } else {
      schedules = await prisma.classSchedule.findMany({
        include: {
          school_class: true,
          subject: true,
          teacher: {
            include: {
              user: true
            }
          }
        }
      });
    }

    return res.json({
      message: 'Timetable export',
      data: schedules,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export timetable error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  createMasterTimetable,
  assignTeacherToClass,
  assignClassroom,
  getTimetableConflicts,
  getIndividualTimetable,
  editTimetable,
  getSubstituteAssignments,
  exportTimetable,
};
