const { prisma, logError, getParentId } = require('./shared');

function pad2(value) {
  return String(value).padStart(2, '0');
}

function toUtcDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateKey(value) {
  const date = toUtcDate(value);
  if (!date) return null;
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function formatTime(value) {
  const date = toUtcDate(value);
  if (!date) return null;
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function conferenceTimeSlot(conference) {
  const start = formatTime(conference?.start_time);
  const end = formatTime(conference?.end_time);
  return start && end ? `${start}-${end}` : null;
}

function isUpcoming(conference, today = utcToday()) {
  const conferenceDate = toUtcDate(conference?.conference_date);
  return Boolean(conferenceDate && conferenceDate >= today);
}

async function getParentWithUser(parentId) {
  return prisma.parent.findUnique({
    where: { parent_id: parentId },
    include: { user: true }
  });
}

async function getLinkedStudents(parentId) {
  return prisma.studentParent.findMany({
    where: { parent_id: parentId },
    include: {
      student: {
        select: {
          student_id: true,
          current_class_id: true,
          user: { select: { full_name: true } },
          current_class: { select: { class_name: true } }
        }
      }
    }
  });
}

async function getTeachersForStudents(studentIds) {
  if (!studentIds.length) return [];

  const students = await prisma.student.findMany({
    where: { student_id: { in: studentIds } },
    include: {
      current_class: {
        select: {
          class_id: true,
          class_name: true,
          homeroom_teacher: {
            include: {
              user: { select: { user_id: true, full_name: true, email: true, phone_number: true } }
            }
          }
        }
      }
    }
  });

  const classIds = [...new Set(students.map((s) => s.current_class_id).filter(Boolean))];
  const classSubjects = classIds.length
    ? await prisma.classSubject.findMany({
        where: { class_id: { in: classIds } },
        include: {
          subject: { select: { subject_name: true, subject_code: true } },
          school_class: { select: { class_name: true } },
          teacher: {
            include: {
              user: { select: { user_id: true, full_name: true, email: true, phone_number: true } }
            }
          }
        }
      })
    : [];

  const teachers = new Map();
  const ensureTeacher = (teacher) => {
    if (!teacher?.teacher_id || !teacher.user) return null;
    if (!teachers.has(teacher.teacher_id)) {
      teachers.set(teacher.teacher_id, {
        teacher_id: teacher.teacher_id,
        user_id: teacher.user.user_id,
        name: teacher.user.full_name,
        email: teacher.user.email,
        phone_number: teacher.user.phone_number,
        subjects: new Set(),
        class_names: new Set()
      });
    }
    return teachers.get(teacher.teacher_id);
  };

  for (const student of students) {
    const homeroomTeacher = student.current_class?.homeroom_teacher;
    const entry = ensureTeacher(homeroomTeacher);
    if (entry && student.current_class?.class_name) {
      entry.class_names.add(student.current_class.class_name);
    }
  }

  for (const classSubject of classSubjects) {
    const entry = ensureTeacher(classSubject.teacher);
    if (!entry) continue;
    if (classSubject.subject?.subject_name) entry.subjects.add(classSubject.subject.subject_name);
    if (classSubject.school_class?.class_name) entry.class_names.add(classSubject.school_class.class_name);
  }

  return [...teachers.values()]
    .map((teacher) => ({
      ...teacher,
      subjects: [...teacher.subjects].sort(),
      class_names: [...teacher.class_names].sort()
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function teacherTeachesStudent(teacherId, student) {
  if (!student?.current_class_id) return true;

  const [classSubject, schoolClass] = await Promise.all([
    prisma.classSubject.findFirst({
      where: { class_id: student.current_class_id, teacher_id: Number(teacherId) },
      select: { class_subject_id: true }
    }),
    prisma.schoolClass.findUnique({
      where: { class_id: student.current_class_id },
      select: { homeroom_teacher_id: true }
    })
  ]);

  return Boolean(classSubject || schoolClass?.homeroom_teacher_id === Number(teacherId));
}

function formatBooking(booking, context = {}) {
  const conference = booking.conference;
  return {
    booking_id: booking.booking_id,
    conference_id: booking.conference_id,
    parent_id: booking.parent_id,
    student_id: booking.student_id,
    teacher_id: booking.teacher_id,
    status: booking.status,
    notes: booking.notes,
    reminder_sent: booking.reminder_sent,
    booked_at: booking.booked_at,
    conference_title: conference?.title || null,
    conference_date: dateKey(conference?.conference_date),
    scheduled_date: dateKey(conference?.conference_date),
    start_time: formatTime(conference?.start_time),
    end_time: formatTime(conference?.end_time),
    time_slot: conferenceTimeSlot(conference),
    location: conference?.location || null,
    academic_year: conference?.academic_year || null,
    term: conference?.term || null,
    teacher: context.teacher?.user?.full_name || context.teacherName || null,
    teacher_email: context.teacher?.user?.email || null,
    student: context.student?.user?.full_name || context.studentName || null,
    student_class: context.student?.current_class?.class_name || null
  };
}

function formatConference(conference, bookings, teachers, today = utcToday()) {
  const slot = conferenceTimeSlot(conference);
  const upcoming = isUpcoming(conference, today);
  const bookable = upcoming && conference.status === 'SCHEDULED' && Boolean(slot);
  return {
    conference_id: conference.conference_id,
    title: conference.title,
    date: dateKey(conference.conference_date),
    conference_date: dateKey(conference.conference_date),
    start_time: formatTime(conference.start_time),
    end_time: formatTime(conference.end_time),
    time_slot: slot,
    time_slots: slot ? [{ time: slot, available: bookable }] : [],
    location: conference.location,
    academic_year: conference.academic_year,
    term: conference.term,
    status: conference.status,
    is_upcoming: upcoming,
    bookable,
    teachers_available: teachers,
    my_bookings: bookings.map((booking) => formatBooking(booking))
  };
}

// ============================================
// 14. PARENT-TEACHER CONFERENCE SCHEDULING
// ============================================

exports.getConferenceSchedule = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const parent = await getParentWithUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    const links = await getLinkedStudents(parentId);
    const studentIds = links.map((link) => link.student_id);
    const [teachersByStudentEntries, conferences, bookings] = await Promise.all([
      Promise.all(
        links.map(async (link) => [
          link.student_id,
          await getTeachersForStudents([link.student_id])
        ])
      ),
      prisma.parentTeacherConference.findMany({
        where: {
          status: { not: 'CANCELLED' },
          conference_date: { gte: utcToday() }
        },
        orderBy: [{ conference_date: 'asc' }, { start_time: 'asc' }]
      }),
      prisma.conferenceBooking.findMany({
        where: { parent_id: parentId, status: { not: 'CANCELLED' } },
        include: { conference: true }
      })
    ]);

    const teachersByStudent = Object.fromEntries(teachersByStudentEntries);
    const teachers = [...new Map(
      Object.values(teachersByStudent).flat().map((teacher) => [teacher.teacher_id, teacher])
    ).values()].sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      teachers_by_student: teachersByStudent,
      conferences: conferences.map((conference) =>
        formatConference(
          conference,
          bookings.filter((booking) => booking.conference_id === conference.conference_id),
          teachers
        )
      )
    });
  } catch (error) {
    logError('Error in getConferenceSchedule:', error);
    res.status(500).json({ error: 'Failed to fetch conference schedule' });
  }
};

exports.bookConferenceSlot = async (req, res) => {
  try {
    const { conference_id, time_slot, teacher_id, student_id } = req.body;
    const parentId = await getParentId(req);
    const parent = await getParentWithUser(parentId);
    if (!parent) return res.status(404).json({ error: 'Parent not found' });

    const link = await prisma.studentParent.findFirst({
      where: { parent_id: parentId, student_id: Number(student_id) },
      include: {
        student: {
          select: {
            student_id: true,
            current_class_id: true,
            user: { select: { full_name: true } },
            current_class: { select: { class_name: true } }
          }
        }
      }
    });
    if (!link) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    const conference = await prisma.parentTeacherConference.findUnique({
      where: { conference_id: Number(conference_id) }
    });
    if (!conference || conference.status === 'CANCELLED' || conference.status === 'COMPLETED') {
      return res.status(404).json({ error: 'Conference not found or not available' });
    }
    if (!isUpcoming(conference)) {
      return res.status(400).json({ error: 'This conference is no longer available for booking' });
    }
    if (conferenceTimeSlot(conference) !== time_slot) {
      return res.status(400).json({ error: 'Selected time slot does not match this conference' });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { teacher_id: Number(teacher_id) },
      include: { user: { select: { user_id: true, full_name: true, email: true, phone_number: true } } }
    });
    if (!teacher) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const teachesStudent = await teacherTeachesStudent(teacher.teacher_id, link.student);
    if (!teachesStudent) {
      return res.status(403).json({ error: 'Teacher is not assigned to this student' });
    }

    const uniqueWhere = {
      conference_id_parent_id_student_id: {
        conference_id: conference.conference_id,
        parent_id: parentId,
        student_id: Number(student_id)
      }
    };
    const existing = await prisma.conferenceBooking.findUnique({ where: uniqueWhere });
    if (existing?.status === 'CONFIRMED') {
      return res.status(409).json({ error: 'This conference is already booked for the selected student', booking_id: existing.booking_id });
    }
    if (existing?.status === 'COMPLETED') {
      return res.status(400).json({ error: 'This conference booking is already completed' });
    }

    const booking = await prisma.conferenceBooking.upsert({
      where: uniqueWhere,
      create: {
        conference_id: conference.conference_id,
        parent_id: parentId,
        student_id: Number(student_id),
        teacher_id: teacher.teacher_id,
        status: 'CONFIRMED',
        booked_at: new Date(),
        notes: existing?.notes || null
      },
      update: {
        teacher_id: teacher.teacher_id,
        status: 'CONFIRMED',
        booked_at: new Date(),
        notes: existing?.notes || null
      }
    });

    res.status(existing ? 200 : 201).json({
      booking_id: booking.booking_id,
      status: booking.status,
      conference_id: conference.conference_id,
      conference_date: dateKey(conference.conference_date),
      time_slot,
      teacher: teacher.user.full_name,
      student: link.student.user?.full_name || null,
      booked_at: booking.booked_at
    });
  } catch (error) {
    logError('Error in bookConferenceSlot:', error);
    res.status(500).json({ error: 'Failed to book conference slot' });
  }
};

exports.getConferenceHistory = async (req, res) => {
  try {
    const parentId = await getParentId(req);
    const bookings = await prisma.conferenceBooking.findMany({
      where: { parent_id: parentId },
      include: { conference: true },
      orderBy: { booked_at: 'desc' }
    });

    const teacherIds = [...new Set(bookings.map((b) => b.teacher_id))];
    const studentIds = [...new Set(bookings.map((b) => b.student_id))];

    const [teachers, students] = await Promise.all([
      teacherIds.length
        ? prisma.teacher.findMany({
            where: { teacher_id: { in: teacherIds } },
            include: { user: { select: { user_id: true, full_name: true, email: true, phone_number: true } } }
          })
        : [],
      studentIds.length
        ? prisma.student.findMany({
            where: { student_id: { in: studentIds } },
            include: {
              user: { select: { full_name: true } },
              current_class: { select: { class_name: true } }
            }
          })
        : []
    ]);

    const teacherById = new Map(teachers.map((teacher) => [teacher.teacher_id, teacher]));
    const studentById = new Map(students.map((student) => [student.student_id, student]));

    res.json({
      history: bookings.map((booking) =>
        formatBooking(booking, {
          teacher: teacherById.get(booking.teacher_id),
          student: studentById.get(booking.student_id)
        })
      )
    });
  } catch (error) {
    logError('Error in getConferenceHistory:', error);
    res.status(500).json({ error: 'Failed to fetch conference history' });
  }
};

exports.cancelConferenceBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const parentId = await getParentId(req);

    const booking = await prisma.conferenceBooking.findFirst({
      where: { booking_id: Number(bookingId), parent_id: parentId },
      include: { conference: true }
    });
    if (!booking) {
      return res.status(404).json({ error: 'Conference booking not found' });
    }
    if (booking.status === 'COMPLETED') {
      return res.status(400).json({ error: 'Completed conferences cannot be cancelled' });
    }
    if (booking.status === 'CANCELLED') {
      return res.json({ status: 'CANCELLED', booking_id: booking.booking_id, cancelled_at: new Date() });
    }

    await prisma.conferenceBooking.update({
      where: { booking_id: booking.booking_id },
      data: { status: 'CANCELLED' }
    });

    res.json({
      status: 'CANCELLED',
      booking_id: booking.booking_id,
      cancelled_at: new Date()
    });
  } catch (error) {
    logError('Error in cancelConferenceBooking:', error);
    res.status(500).json({ error: 'Failed to cancel conference booking' });
  }
};

exports.rescheduleConferenceBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { new_time_slot, new_date } = req.body;
    const parentId = await getParentId(req);

    const booking = await prisma.conferenceBooking.findFirst({
      where: { booking_id: Number(bookingId), parent_id: parentId },
      include: { conference: true }
    });
    if (!booking) {
      return res.status(404).json({ error: 'Conference booking not found' });
    }
    if (booking.status !== 'CONFIRMED') {
      return res.status(400).json({ error: `Cannot reschedule a ${booking.status.toLowerCase()} booking` });
    }
    if (!new_time_slot && !new_date) {
      return res.status(400).json({ error: 'Provide a new date or time slot' });
    }

    const targetDate = new_date
      ? new Date(`${new_date}T00:00:00.000Z`)
      : booking.conference.conference_date;
    const targetSlot = new_time_slot || conferenceTimeSlot(booking.conference);
    if (!targetSlot) {
      return res.status(400).json({ error: 'Current conference does not have a valid time slot' });
    }

    const candidates = await prisma.parentTeacherConference.findMany({
      where: {
        conference_date: targetDate,
        status: 'SCHEDULED'
      }
    });
    const targetConference = candidates.find((conference) => conferenceTimeSlot(conference) === targetSlot);
    if (!targetConference) {
      return res.status(400).json({ error: 'Requested conference slot is not available' });
    }
    if (!isUpcoming(targetConference)) {
      return res.status(400).json({ error: 'Cannot reschedule to a past conference' });
    }

    if (targetConference.conference_id !== booking.conference_id) {
      const conflict = await prisma.conferenceBooking.findFirst({
        where: {
          conference_id: targetConference.conference_id,
          parent_id: parentId,
          student_id: booking.student_id,
          booking_id: { not: booking.booking_id },
          status: { not: 'CANCELLED' }
        },
        select: { booking_id: true }
      });
      if (conflict) {
        return res.status(409).json({ error: 'The selected student already has a booking for that conference' });
      }
    }

    const updated = await prisma.conferenceBooking.update({
      where: { booking_id: booking.booking_id },
      data: {
        conference_id: targetConference.conference_id,
        status: 'CONFIRMED',
        booked_at: new Date()
      },
      include: { conference: true }
    });

    res.json({
      status: 'RESCHEDULED',
      booking_id: updated.booking_id,
      conference_id: targetConference.conference_id,
      new_date: dateKey(targetConference.conference_date),
      new_time_slot: conferenceTimeSlot(targetConference),
      conference_title: targetConference.title,
      rescheduled_at: new Date()
    });
  } catch (error) {
    logError('Error in rescheduleConferenceBooking:', error);
    res.status(500).json({ error: 'Failed to reschedule conference booking' });
  }
};
