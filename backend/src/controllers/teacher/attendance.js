const { prisma, logError, getTeacherId } = require('./shared');
const { emitNewNotification } = require('../../utils/notificationEvents');


// ============================================================
// ATTENDANCE MANAGEMENT
// ============================================================

/**
 * Get Attendance for a Class on a Date
 * GET /api/teacher/attendance?classId=X&date=Y
 */
async function getAttendance(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId, date } = req.query;

    if (!classId || !date) {
      return res.status(400).json({ error: 'classId and date are required' });
    }

    // Verify teacher has access to this class (classId is class_subject_id from frontend)
    const classSubject = await prisma.classSubject.findUnique({
      where: {
        class_subject_id: parseInt(classId)
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject not found' });
    }

    if (classSubject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const attendanceDate = new Date(date);
    if (isNaN(attendanceDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }

    // Check attendance session
    const session = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: attendanceDate
        }
      }
    });

    // Get existing finalized attendance records
    const existingRecords = await prisma.attendanceRecord.findMany({
      where: {
        class_id: classSubject.class_id,
        date: attendanceDate
      }
    });

    // Get any student self-attendance submissions for this date & class
    const studentSubmissions = await prisma.studentAttendanceSubmission.findMany({
      where: {
        class_id: classSubject.class_id,
        date: attendanceDate
      }
    });

    const isLocked = Boolean(session?.is_locked || existingRecords.length > 0);

    // Get all students in the class
    const students = await prisma.student.findMany({
      where: { current_class_id: classSubject.class_id },
      include: { user: true },
      orderBy: { user: { full_name: 'asc' } }
    });

    // Merge students with attendance records and student self-submissions
    const entries = students.map(student => {
      const record = existingRecords.find(r => r.student_id === student.student_id);
      const submission = studentSubmissions.find(s => s.student_id === student.student_id);

      let status = 'PRESENT';
      let remarks = null;
      let self_marked = false;
      let marked_at = null;

      if (record) {
        status = record.status;
        remarks = record.remarks;
      } else if (submission) {
        status = submission.status || 'PRESENT';
        self_marked = submission.status === 'PRESENT';
        marked_at = submission.marked_at;
      } else if (session && !session.allow_student_mark) {
        // When teacher closes self-marking, students who did not self-mark are considered ABSENT by default
        status = 'ABSENT';
      }

      return {
        student_id: student.student_id,
        student_name: student.user.full_name,
        student_number: student.student_number,
        status,
        remarks,
        self_marked,
        marked_at
      };
    });

    const attendanceId = existingRecords.length > 0 ? existingRecords[0].record_id : null;

    res.json({
      attendance_id: attendanceId,
      is_locked: isLocked,
      allow_student_mark: Boolean(session?.allow_student_mark && !isLocked),
      give_mark: Boolean(session?.give_mark),
      mark_value: session?.mark_value ? parseFloat(session.mark_value) : 10,
      entries
    });
  } catch (error) {
    logError('Error fetching attendance:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
}


/**
 * Toggle Student Self-Marking Permission
 * POST /api/teacher/attendance/session/toggle
 */
async function toggleAttendanceSession(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { class_id, date, allow_student_mark } = req.body;

    if (!class_id || !date) {
      return res.status(400).json({ error: 'class_id and date are required' });
    }

    const classSubject = await prisma.classSubject.findFirst({
      where: {
        class_subject_id: parseInt(class_id),
        teacher_id: teacherId
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const attendanceDate = new Date(date);
    if (isNaN(attendanceDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }

    // Check if session or records already locked/saved
    const existingCount = await prisma.attendanceRecord.count({
      where: {
        class_id: classSubject.class_id,
        date: attendanceDate
      }
    });

    const existingSession = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: attendanceDate
        }
      }
    });

    if (existingSession?.is_locked || existingCount > 0) {
      return res.status(400).json({
        error: 'Attendance for this date has already been finalized and saved. It cannot be changed.'
      });
    }

    const updatedSession = await prisma.attendanceSession.upsert({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: attendanceDate
        }
      },
      update: {
        allow_student_mark: Boolean(allow_student_mark),
        class_subject_id: classSubject.class_subject_id
      },
      create: {
        class_id: classSubject.class_id,
        class_subject_id: classSubject.class_subject_id,
        date: attendanceDate,
        allow_student_mark: Boolean(allow_student_mark),
        is_locked: false,
        created_by: teacherId
      }
    });

    // Broadcast real-time socket event
    const io = req.app.get('io');
    if (io) {
      io.emit(`attendance_session_${classSubject.class_id}`, {
        class_id: classSubject.class_id,
        date: attendanceDate.toISOString().split('T')[0],
        allow_student_mark: Boolean(allow_student_mark)
      });
    }

    let summary = null;
    if (allow_student_mark) {
      // If reopening, remove any default ABSENT submissions so students can mark themselves
      await prisma.studentAttendanceSubmission.deleteMany({
        where: {
          class_id: classSubject.class_id,
          date: attendanceDate,
          status: 'ABSENT'
        }
      });
    } else {
      // Find all students in this class
      const allClassStudents = await prisma.student.findMany({
        where: { current_class_id: classSubject.class_id }
      });
      const dayRecords = await prisma.attendanceRecord.findMany({
        where: { class_id: classSubject.class_id, date: attendanceDate }
      });
      const daySubmissions = await prisma.studentAttendanceSubmission.findMany({
        where: { class_id: classSubject.class_id, date: attendanceDate }
      });
      const submittedStudentIds = new Set(daySubmissions.map(s => s.student_id));

      // For any student who did not mark their attendance, record their submission as ABSENT
      for (const st of allClassStudents) {
        if (!submittedStudentIds.has(st.student_id)) {
          const defaultSub = await prisma.studentAttendanceSubmission.upsert({
            where: {
              student_id_class_id_date: {
                student_id: st.student_id,
                class_id: classSubject.class_id,
                date: attendanceDate
              }
            },
            update: {
              status: 'ABSENT',
              marked_at: new Date()
            },
            create: {
              student_id: st.student_id,
              class_id: classSubject.class_id,
              date: attendanceDate,
              status: 'ABSENT',
              session_id: updatedSession.session_id,
              marked_at: new Date()
            }
          });
          daySubmissions.push(defaultSub);
        }
      }

      let presentCount = 0;
      let absentCount = 0;
      let excusedCount = 0;
      let lateCount = 0;

      allClassStudents.forEach(st => {
        const rec = dayRecords.find(r => r.student_id === st.student_id);
        const sub = daySubmissions.find(s => s.student_id === st.student_id);
        const stStatus = rec?.status || sub?.status || 'ABSENT';
        if (stStatus === 'PRESENT') presentCount++;
        else if (stStatus === 'ABSENT') absentCount++;
        else if (stStatus === 'EXCUSED') excusedCount++;
        else if (stStatus === 'LATE') lateCount++;
      });

      summary = {
        present: presentCount,
        absent: absentCount,
        excused: excusedCount,
        late: lateCount,
        total: allClassStudents.length
      };
    }

    res.json({
      message: allow_student_mark
        ? 'Students are now allowed to fill their attendance for today.'
        : `Student attendance closed. Summary: ${summary?.present || 0} Present, ${summary?.absent || 0} Absent, ${summary?.excused || 0} Excused.`,
      allow_student_mark: Boolean(updatedSession.allow_student_mark),
      summary
    });
  } catch (error) {
    logError('Error toggling attendance session:', error);
    res.status(500).json({ error: 'Failed to update attendance session' });
  }
}


/**
 * Save Attendance (Approves student marks, saves finalized records, automatically awards marks if selected, and notifies parents of absent students)
 * Once saved, attendance CANNOT be changed.
 * POST /api/teacher/attendance
 */
async function saveAttendance(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { class_id, date, give_mark, mark_value } = req.body;
    const entries = req.body.entries || req.body.records;

    if (!class_id || isNaN(parseInt(class_id))) {
      return res.status(400).json({ error: 'Valid class ID is required' });
    }

    if (!date) {
      return res.status(400).json({ error: 'Date is required' });
    }

    const attendanceDate = new Date(date);
    if (isNaN(attendanceDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }

    const now = new Date();
    now.setHours(23, 59, 59, 999);
    if (attendanceDate > now) {
      return res.status(400).json({ error: 'Attendance cannot be marked for a future date' });
    }

    if (!entries || !Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'At least one student attendance record is required' });
    }

    const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
    for (const entry of entries) {
      if (!entry.student_id || isNaN(parseInt(entry.student_id))) {
        return res.status(400).json({ error: 'Each attendance entry must have a valid student_id' });
      }
      if (!validStatuses.includes(entry.status)) {
        return res.status(400).json({ error: `Invalid status "${entry.status}". Must be PRESENT, ABSENT, LATE, or EXCUSED` });
      }
      if (entry.remarks && typeof entry.remarks === 'string' && entry.remarks.length > 200) {
        return res.status(400).json({ error: 'Attendance remarks cannot exceed 200 characters' });
      }
    }

    // Verify teacher has access to this class (class_id is class_subject_id from frontend)
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        class_subject_id: parseInt(class_id),
        teacher_id: teacherId
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    // Rule: Once the attendance is saved, it cannot be changed
    const existingCount = await prisma.attendanceRecord.count({
      where: {
        class_id: classSubject.class_id,
        date: attendanceDate
      }
    });

    const session = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: attendanceDate
        }
      }
    });

    if (session?.is_locked || existingCount > 0) {
      return res.status(400).json({
        error: 'Once the attendance is saved, it cannot be changed.'
      });
    }

    // Create new attendance records
    const records = await Promise.all(entries.map(entry =>
      prisma.attendanceRecord.create({
        data: {
          student_id: entry.student_id,
          class_id: classSubject.class_id,
          date: attendanceDate,
          status: entry.status,
          remarks: entry.remarks || '',
          recorded_by: teacherId
        }
      })
    ));

    // Lock the session so it cannot be modified and close student self-marking
    const markVal = give_mark ? (parseFloat(mark_value) || 10.00) : null;
    if (give_mark && (markVal < 1 || markVal > 100)) {
      return res.status(400).json({ error: 'Attendance mark points must be between 1 and 100' });
    }
    await prisma.attendanceSession.upsert({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: attendanceDate
        }
      },
      update: {
        is_locked: true,
        allow_student_mark: false,
        give_mark: Boolean(give_mark),
        mark_value: markVal,
        class_subject_id: classSubject.class_subject_id
      },
      create: {
        class_id: classSubject.class_id,
        class_subject_id: classSubject.class_subject_id,
        date: attendanceDate,
        is_locked: true,
        allow_student_mark: false,
        give_mark: Boolean(give_mark),
        mark_value: markVal,
        created_by: teacherId
      }
    });

    // Feature: If the teacher wants to give the attendance a mark the system will automatically give the mark
    if (give_mark) {
      const totalPoints = parseFloat(mark_value) || 10.00;
      for (const entry of entries) {
        let score = 0;
        let letterGrade = 'F';

        if (entry.status === 'PRESENT') {
          score = totalPoints;
          letterGrade = 'A';
        } else if (entry.status === 'LATE') {
          score = parseFloat((totalPoints * 0.5).toFixed(2));
          letterGrade = 'C';
        } else if (entry.status === 'EXCUSED') {
          score = totalPoints;
          letterGrade = 'A';
        } else {
          score = 0;
          letterGrade = 'F';
        }

        try {
          await prisma.studentMark.upsert({
            where: {
              student_id_class_subject_id_type: {
                student_id: entry.student_id,
                class_subject_id: classSubject.class_subject_id,
                type: 'ATTENDANCE'
              }
            },
            update: {
              score,
              letter_grade: letterGrade,
              graded_at: new Date()
            },
            create: {
              student_id: entry.student_id,
              class_subject_id: classSubject.class_subject_id,
              type: 'ATTENDANCE',
              score,
              letter_grade: letterGrade,
              graded_at: new Date()
            }
          });
        } catch (markErr) {
          logError(`Failed to automatically award mark for student ${entry.student_id}:`, markErr);
        }
      }

      // Feature: Send attendance marks to the Department Head to be reviewed and approved
      try {
        const teacherRecord = await prisma.teacher.findUnique({
          where: { teacher_id: teacherId },
          include: { user: true }
        });
        const teacherDept = teacherRecord?.department || classSubject.subject?.department || 'Mathematics';
        const deptHead = await prisma.departmentHead.findFirst({
          where: { department: teacherDept },
          include: { user: true }
        }) || await prisma.departmentHead.findFirst({ include: { user: true } });

        if (deptHead?.user_id) {
          const notification = await prisma.notification.create({
            data: {
              user_id: deptHead.user_id,
              type: 'GRADE',
              title: 'Attendance Marks Submitted for Approval',
              content: `Teacher ${teacherRecord?.user?.full_name || 'Teacher'} has submitted attendance marks (${totalPoints} pts) for ${classSubject.school_class?.class_name || 'Class'} - ${classSubject.subject?.subject_name || 'Subject'} on ${attendanceDate.toISOString().split('T')[0]}. Pending your review and approval.`,
              is_sent: true,
              sent_at: new Date(),
              link_url: `/department-head/grade-approvals?highlight=${classSubject.class_subject_id}`,
              metadata: {
                type: 'ATTENDANCE_MARKS_APPROVAL',
                teacher_id: teacherId,
                teacher_name: teacherRecord?.user?.full_name || 'Teacher',
                class_id: classSubject.class_id,
                class_name: classSubject.school_class?.class_name || 'Class',
                subject_name: classSubject.subject?.subject_name || 'Subject',
                class_subject_id: classSubject.class_subject_id,
                date: attendanceDate.toISOString().split('T')[0],
                assessment_type: 'ATTENDANCE',
                mark_value: totalPoints,
                student_count: entries.length,
                status: 'PENDING',
                submitted_at: new Date().toISOString()
              }
            }
          });
          emitNewNotification(req.app.get('io'), notification);
        }
      } catch (deptErr) {
        logError('Failed to notify department head of attendance marks:', deptErr);
      }
    }

    // Feature: When a student is absent in certain class the system will automatically notify the parent or guardian
    const absentEntries = entries.filter(e => e.status === 'ABSENT');
    const io = req.app.get('io');
    const formattedDate = attendanceDate.toISOString().split('T')[0];
    const subjectTitle = classSubject.subject?.subject_name || classSubject.school_class?.class_name || 'Class';

    for (const absentEntry of absentEntries) {
      try {
        const studentInfo = await prisma.student.findUnique({
          where: { student_id: absentEntry.student_id },
          include: {
            user: true,
            student_parents: {
              include: {
                parent: {
                  include: { user: true }
                }
              }
            }
          }
        });

        if (studentInfo) {
          const studentName = studentInfo.user?.full_name || `Student #${studentInfo.student_id}`;
          if (studentInfo.user_id) {
            const studentNotification = await prisma.notification.create({
              data: {
                user_id: studentInfo.user_id,
                type: 'ATTENDANCE',
                title: 'Attendance absence notification',
                content: `You were marked absent for ${subjectTitle} on ${formattedDate}.`,
                is_read: false,
                is_sent: false,
                link_url: `/student/attendance?date=${formattedDate}`,
                metadata: {
                  student_id: studentInfo.student_id,
                  class_id: classSubject.class_id,
                  date: formattedDate,
                  status: 'ABSENT',
                },
              },
            });
            emitNewNotification(io, studentNotification);
          }

          for (const sp of studentInfo.student_parents) {
            if (sp.parent?.user_id) {
              const parentUserId = sp.parent.user_id;
              const notif = await prisma.notification.create({
                data: {
                  user_id: parentUserId,
                  type: 'ATTENDANCE',
                  title: 'Student Absence Notification',
                  content: `Attendance Alert: ${studentName} was marked ABSENT for ${subjectTitle} on ${formattedDate}.`,
                  is_sent: true,
                  sent_at: new Date(),
                  link_url: `/parent/attendance?date=${formattedDate}`,
                  metadata: {
                    student_id: studentInfo.student_id,
                    student_name: studentName,
                    class_id: classSubject.class_id,
                    date: formattedDate,
                    status: 'ABSENT'
                  }
                }
              });

              emitNewNotification(io, notif);
            }
          }
        }
      } catch (notifErr) {
        logError('Error sending absence notification to parent:', notifErr);
      }
    }

    res.json({
      message: 'Attendance saved and locked successfully.',
      records,
      is_locked: true,
      marks_awarded: Boolean(give_mark)
    });
  } catch (error) {
    logError('Error saving attendance:', error);
    res.status(500).json({ error: 'Failed to save attendance' });
  }
}


/**
 * Update Attendance (Rejected because saved attendance cannot be changed)
 * PUT /api/teacher/attendance/:attendanceId
 */
async function updateAttendance(req, res) {
  return res.status(400).json({
    error: 'Once the attendance is saved, it cannot be changed.'
  });
}


/**
 * Get Specific Day Attendance for History Search
 * GET /api/teacher/attendance/history-day
 */
async function getAttendanceByDay(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId, date } = req.query;

    if (!classId || !date) {
      return res.status(400).json({ error: 'classId and date are required' });
    }

    const classSubject = await prisma.classSubject.findFirst({
      where: {
        class_subject_id: parseInt(classId),
        teacher_id: teacherId
      },
      include: {
        school_class: true,
        subject: true
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied to this class' });
    }

    const targetDate = new Date(date);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }

    // Get attendance records for this specific day
    const records = await prisma.attendanceRecord.findMany({
      where: {
        class_id: classSubject.class_id,
        date: targetDate
      },
      include: {
        student: {
          include: {
            user: {
              select: { full_name: true, email: true, profile_picture_url: true }
            }
          }
        }
      },
      orderBy: { student: { user: { full_name: 'asc' } } }
    });

    const session = await prisma.attendanceSession.findUnique({
      where: {
        class_id_date: {
          class_id: classSubject.class_id,
          date: targetDate
        }
      }
    });

    const total = records.length;
    const present = records.filter(r => r.status === 'PRESENT').length;
    const absent = records.filter(r => r.status === 'ABSENT').length;
    const late = records.filter(r => r.status === 'LATE').length;
    const excused = records.filter(r => r.status === 'EXCUSED').length;
    const attendanceRate = total > 0 ? parseFloat(((present / total) * 100).toFixed(1)) : 0;

    res.json({
      date: targetDate.toISOString().split('T')[0],
      is_locked: Boolean(session?.is_locked || records.length > 0),
      give_mark: Boolean(session?.give_mark),
      mark_value: session?.mark_value ? parseFloat(session.mark_value) : null,
      stats: {
        total,
        present,
        absent,
        late,
        excused,
        attendanceRate
      },
      records: records.map(r => ({
        record_id: r.record_id,
        student_id: r.student_id,
        student_name: r.student.user.full_name,
        student_number: r.student.student_number,
        profile_picture_url: r.student.user.profile_picture_url,
        status: r.status,
        remarks: r.remarks,
        created_at: r.created_at
      }))
    });
  } catch (error) {
    logError('Error fetching attendance for day:', error);
    res.status(500).json({ error: 'Failed to fetch attendance for day' });
  }
}


/**
 * Get Recorded Attendance Dates for a Class
 * GET /api/teacher/attendance/recorded-dates/:classId
 */
async function getRecordedAttendanceDates(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    const classSubject = await prisma.classSubject.findFirst({
      where: {
        class_subject_id: parseInt(classId),
        teacher_id: teacherId
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const records = await prisma.attendanceRecord.findMany({
      where: { class_id: classSubject.class_id },
      select: { date: true },
      distinct: ['date'],
      orderBy: { date: 'desc' },
      take: 60
    });

    const dates = records.map(r => r.date.toISOString().split('T')[0]);
    res.json({ dates });
  } catch (error) {
    logError('Error fetching recorded attendance dates:', error);
    res.status(500).json({ error: 'Failed to fetch recorded dates' });
  }
}


async function getAttendanceSummary(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findFirst({
      where: {
        teacher_id: teacherId,
        class_id: parseInt(classId)
      }
    });

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const summary = await prisma.attendanceRecord.groupBy({
      by: ['status'],
      where: { class_id: parseInt(classId) },
      _count: true
    });

    const total = summary.reduce((sum, item) => sum + item._count, 0);
    const present = summary.find(s => s.status === 'PRESENT')?._count || 0;
    const absent = summary.find(s => s.status === 'ABSENT')?._count || 0;
    const late = summary.find(s => s.status === 'LATE')?._count || 0;

    res.json({
      total,
      present,
      absent,
      late,
      attendanceRate: total > 0 ? ((present / total) * 100).toFixed(1) : 0
    });
  } catch (error) {
    logError('Error fetching attendance summary:', error);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
}


/**
 * Get per-student attendance rates (percentage) for a class
 * GET /api/teacher/attendance/student-rates/:classId
 */
async function getStudentAttendanceRates(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId } = req.params;
    const parsedId = parseInt(classId);

    // Resolve class subject by class_id or class_subject_id
    let classSubject = await prisma.classSubject.findFirst({
      where: { teacher_id: teacherId, class_id: parsedId }
    });
    if (!classSubject) {
      classSubject = await prisma.classSubject.findFirst({
        where: { teacher_id: teacherId, class_subject_id: parsedId }
      });
    }

    if (!classSubject) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const records = await prisma.attendanceRecord.findMany({
      where: { class_id: classSubject.class_id },
      select: { student_id: true, status: true }
    });

    const byStudent = {};
    records.forEach((r) => {
      if (!byStudent[r.student_id]) byStudent[r.student_id] = { total: 0, attended: 0 };
      byStudent[r.student_id].total += 1;
      // Present and Excused count as full attendance; Late counts as half
      if (r.status === 'PRESENT' || r.status === 'EXCUSED') byStudent[r.student_id].attended += 1;
      else if (r.status === 'LATE') byStudent[r.student_id].attended += 0.5;
    });

    const rates = Object.entries(byStudent).map(([sid, e]) => ({
      student_id: parseInt(sid),
      total_days: e.total,
      attended_days: e.attended,
      rate: e.total > 0 ? Math.round((e.attended / e.total) * 1000) / 10 : 0
    }));

    res.json({ class_id: classSubject.class_id, rates });
  } catch (error) {
    logError('Error fetching student attendance rates:', error);
    res.status(500).json({ error: 'Failed to fetch student attendance rates' });
  }
}

module.exports = {
  getAttendance,
  toggleAttendanceSession,
  saveAttendance,
  updateAttendance,
  getAttendanceByDay,
  getRecordedAttendanceDates,
  getAttendanceSummary,
  getStudentAttendanceRates,
};
