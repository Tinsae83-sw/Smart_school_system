const { prisma, logError, parsePositiveInt, parseValidDate, normalizeTrimmedString, parseTimeToMinutes, getVPAcademicId, examTimesOverlap, getExamTimeMinutes, checkExamConflicts } = require('./shared');


// ==================== EXAMINATION & ASSESSMENT MANAGEMENT ====================

/**
 * Get All Exams
 * GET /api/vp-academic/exams
 */
async function getAllExams(req, res) {
  try {
    const exams = await prisma.exam.findMany({
      include: {
        class_subject: {
          include: {
            school_class: {
              select: {
                class_name: true,
                class_id: true
              }
            },
            subject: {
              select: {
                subject_name: true,
                subject_code: true
              }
            }
          }
        },
        creator: {
          select: {
            full_name: true
          }
        },
        exam_results: true,
        exam_invigilators: {
          include: {
            teacher: {
              include: {
                user: {
                  select: {
                    full_name: true
                  }
                }
              }
            }
          }
        }
      },
      orderBy: { exam_date: 'desc' }
    });

    // Process exams with enhanced data
    const processedExams = exams.map(exam => {
      const className = exam.class_subject.school_class.class_name;
      const gradeLevel = className.match(/\d+/)?.[0] || 'Unknown';

      // Calculate exam statistics
      const totalStudents = exam.exam_results.length;
      const averageScore = totalStudents > 0
        ? exam.exam_results.reduce((sum, r) => sum + Number(r.score), 0) / totalStudents
        : 0;
      const passRate = totalStudents > 0
        ? (exam.exam_results.filter(r => Number(r.score) >= 50).length / totalStudents) * 100
        : 0;

      return {
        exam_id: exam.exam_id,
        title: exam.title,
        subject: exam.class_subject.subject.subject_name,
        subject_code: exam.class_subject.subject.subject_code,
        subject_department: exam.class_subject.subject.department,
        class: className,
        class_id: exam.class_subject.school_class.class_id,
        grade_level: gradeLevel,
        exam_type: exam.exam_type,
        exam_date: exam.exam_date,
        exam_time: exam.exam_time,
        duration_minutes: exam.duration_minutes,
        total_marks: Number(exam.total_marks),
        status: exam.status,
        room: exam.room,
        coordinator: exam.coordinator,
        created_by: exam.creator?.full_name || 'Unknown',
        created_at: exam.created_at,
        approved_at: exam.approved_at,
        invigilators: exam.exam_invigilators.map(inv => inv.teacher.user.full_name),
        statistics: {
          total_students: totalStudents,
          average_score: parseFloat(averageScore.toFixed(2)),
          pass_rate: parseFloat(passRate.toFixed(1))
        }
      };
    });

    // Organize exams by class level for table display
    const examsByClassLevel = {};
    processedExams.forEach(exam => {
      if (!examsByClassLevel[exam.grade_level]) {
        examsByClassLevel[exam.grade_level] = {
          grade_level: exam.grade_level,
          total_exams: 0,
          completed_exams: 0,
          pending_exams: 0,
          exams: []
        };
      }

      examsByClassLevel[exam.grade_level].exams.push(exam);
      examsByClassLevel[exam.grade_level].total_exams++;
      
      if (exam.status === 'COMPLETED') {
        examsByClassLevel[exam.grade_level].completed_exams++;
      } else if (exam.status === 'PENDING' || exam.status === 'DRAFT' || exam.status === 'PENDING_APPROVAL') {
        examsByClassLevel[exam.grade_level].pending_exams++;
      }
    });

    // Convert to array and sort by grade level
    const classLevelsArray = Object.values(examsByClassLevel).sort((a, b) => {
      const gradeA = parseInt(a.grade_level) || 0;
      const gradeB = parseInt(b.grade_level) || 0;
      return gradeA - gradeB;
    });

    return res.json({
      // Primary response - exams as array for backward compatibility
      exams: processedExams,
      
      // Additional structure for table display by class level
      class_levels: classLevelsArray,
      total_exams: processedExams.length
    });
  } catch (error) {
    logError('Get all exams error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
}


/**
 * Create Examination Schedule (Manual) with conflict checking
 * POST /api/vp-academic/exams
 */
async function createExamSchedule(req, res) {
  try {
    const {
      class_subject_id,
      title,
      exam_type,
      exam_date,
      exam_time,
      duration_minutes,
      total_marks,
      room,
      coordinator,
      invigilator_ids
    } = req.body;

    const classSubjectId = parsePositiveInt(class_subject_id);
    const cleanTitle = normalizeTrimmedString(title);
    const cleanType = normalizeTrimmedString(exam_type).toUpperCase();
    const parsedDate = parseValidDate(exam_date);
    const duration = parsePositiveInt(duration_minutes);
    const marks = Number(total_marks);
    const cleanRoom = normalizeTrimmedString(room) || null;
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];

    if (!classSubjectId) {
      return res.status(400).json({ error: 'Valid class_subject_id is required.' });
    }
    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Exam title must be between 3 and 200 characters.' });
    }
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'Valid exam_date is required.' });
    }
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }

    const classSubject = await prisma.classSubject.findUnique({
      where: { class_subject_id: classSubjectId },
      include: { school_class: true, subject: true }
    });
    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject assignment not found.' });
    }

    let examTimeDate = null;
    let newStartMin = 9 * 60;
    if (exam_time) {
      const parsedMin = parseTimeToMinutes(exam_time);
      if (parsedMin === null) {
        return res.status(400).json({ error: 'Exam time must be in HH:MM format.' });
      }
      newStartMin = parsedMin;
      const d = new Date();
      d.setHours(Math.floor(parsedMin / 60), parsedMin % 60, 0, 0);
      examTimeDate = d;
    }

    const conflictMsg = await checkExamConflicts({
      classId: classSubject.class_id,
      className: classSubject.school_class.class_name,
      parsedDate,
      startMin: newStartMin,
      duration,
      cleanRoom,
      invigilatorIds: invigilator_ids
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    const vpId = await getVPAcademicId(req);
    const exam = await prisma.$transaction(async (tx) => {
      const created = await tx.exam.create({
        data: {
          class_subject_id: classSubjectId,
          title: cleanTitle,
          exam_type: cleanType,
          exam_date: parsedDate,
          exam_time: examTimeDate,
          duration_minutes: duration,
          total_marks: marks,
          room: cleanRoom,
          coordinator: normalizeTrimmedString(coordinator) || 'VP Academic (Manual)',
          created_by: vpId,
          status: 'DRAFT'
        }
      });

      if (Array.isArray(invigilator_ids) && invigilator_ids.length > 0) {
        const cleanIds = [...new Set(invigilator_ids.map(Number).filter(n => Number.isInteger(n) && n > 0))];
        if (cleanIds.length > 0) {
          await tx.examInvigilator.createMany({
            data: cleanIds.map((teacher_id) => ({ exam_id: created.exam_id, teacher_id })),
            skipDuplicates: true
          });
        }
      }

      return created;
    });

    return res.status(201).json(exam);
  } catch (error) {
    logError('Create exam schedule error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Automatic Conflict-Free Exam Scheduler
 * POST /api/vp-academic/exams/auto-schedule
 */
async function autoScheduleExams(req, res) {
  try {
    const {
      title_prefix,
      exam_type = 'MIDTERM',
      start_date,
      end_date,
      first_slot_time = '09:00',
      second_slot_time = '13:30',
      slots_per_day = 2,
      duration_minutes = 90,
      total_marks = 100,
      rooms = ['Hall A', 'Hall B', 'Room 101', 'Room 102', 'Room 201'],
      class_ids,
      assign_invigilators = true,
      auto_approve = false
    } = req.body;

    const cleanType = normalizeTrimmedString(exam_type).toUpperCase();
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }

    const startDate = parseValidDate(start_date);
    const endDate = parseValidDate(end_date);
    if (!startDate || !endDate || endDate < startDate) {
      return res.status(400).json({ error: 'Valid start_date and end_date (end_date >= start_date) are required.' });
    }

    const duration = parsePositiveInt(duration_minutes);
    const marks = Number(total_marks);
    const slotsCount = Number(slots_per_day) === 1 ? 1 : 2;
    const slot1Min = parseTimeToMinutes(first_slot_time);
    const slot2Min = parseTimeToMinutes(second_slot_time);
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }
    if (slot1Min === null || (slotsCount === 2 && slot2Min === null)) {
      return res.status(400).json({ error: 'Slot times must be in HH:MM format.' });
    }

    const roomList = Array.isArray(rooms)
      ? rooms.map(r => String(r).trim()).filter(Boolean)
      : String(rooms || '').split(',').map(s => s.trim()).filter(Boolean);
    if (roomList.length === 0) {
      return res.status(400).json({ error: 'At least one exam room is required.' });
    }

    const classFilterIds = Array.isArray(class_ids) && class_ids.length > 0
      ? class_ids.map(Number).filter(n => Number.isInteger(n) && n > 0)
      : null;

    const [classSubjects, existingExams, teachers] = await Promise.all([
      prisma.classSubject.findMany({
        where: classFilterIds ? { class_id: { in: classFilterIds } } : undefined,
        include: { school_class: true, subject: true },
        orderBy: [{ class_id: 'asc' }, { subject_id: 'asc' }]
      }),
      prisma.exam.findMany({
        where: { exam_date: { gte: startDate, lte: endDate } },
        include: { class_subject: true, exam_invigilators: true }
      }),
      prisma.teacher.findMany({
        where: { user: { is_active: true } },
        include: { user: { select: { full_name: true } } }
      })
    ]);

    if (classSubjects.length === 0) {
      return res.status(400).json({ error: 'No class subjects found to schedule.' });
    }

    // Build weekday dates (UTC-safe) between startDate and endDate
    const examDates = [];
    for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.getUTCDay();
      if (day !== 0 && day !== 6) {
        examDates.push(d.toISOString().split('T')[0]);
      }
    }
    if (examDates.length === 0) {
      return res.status(400).json({ error: 'No weekdays (Mon-Fri) exist inside the selected date range.' });
    }

    const slotTimes = slotsCount === 1 ? [slot1Min] : [slot1Min, slot2Min];

    // Seed busy lookup from existing exams so auto-scheduler never collides
    const busyList = existingExams.map((ex) => ({
      dateStr: new Date(ex.exam_date).toISOString().split('T')[0],
      startMin: getExamTimeMinutes(ex.exam_time),
      duration: ex.duration_minutes,
      classId: ex.class_subject.class_id,
      room: ex.room ? ex.room.toLowerCase() : null,
      teacherIds: ex.exam_invigilators.map((i) => i.teacher_id),
    }));

    const vpId = await getVPAcademicId(req);
    const cleanPrefix = normalizeTrimmedString(title_prefix) || cleanType;
    const toCreate = [];
    const skipped = [];

    for (const cs of classSubjects) {
      let placed = false;

      outer: for (const dateStr of examDates) {
        for (const startMin of slotTimes) {
          // Check class availability
          const classBusy = busyList.some(
            (b) => b.dateStr === dateStr && b.classId === cs.class_id && examTimesOverlap(startMin, duration, b.startMin, b.duration)
          );
          if (classBusy) continue;

          // Find free room
          const freeRoom = roomList.find((rm) =>
            !busyList.some(
              (b) => b.dateStr === dateStr && b.room === rm.toLowerCase() && examTimesOverlap(startMin, duration, b.startMin, b.duration)
            )
          );
          if (!freeRoom) continue;

          // Find free invigilator (prefer someone NOT teaching this class_subject)
          let pickedTeacher = null;
          if (assign_invigilators && teachers.length > 0) {
            const candidates = teachers.filter((t) =>
              !busyList.some(
                (b) => b.dateStr === dateStr && b.teacherIds.includes(t.teacher_id) && examTimesOverlap(startMin, duration, b.startMin, b.duration)
              )
            );
            pickedTeacher = candidates.find((t) => t.teacher_id !== cs.teacher_id) || candidates[0] || null;
          }

          const examTimeObj = new Date();
          examTimeObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);

          toCreate.push({
            class_subject_id: cs.class_subject_id,
            title: `${cleanPrefix} - ${cs.subject.subject_name} (${cs.school_class.class_name})`,
            exam_type: cleanType,
            exam_date: new Date(dateStr),
            exam_time: examTimeObj,
            duration_minutes: duration,
            total_marks: marks,
            room: freeRoom,
            coordinator: 'Auto Exam Scheduler (VP Academic)',
            created_by: vpId,
            approved_by: auto_approve ? vpId : null,
            approved_at: auto_approve ? new Date() : null,
            status: auto_approve ? 'APPROVED' : 'DRAFT',
            invigilator_teacher_id: pickedTeacher?.teacher_id || null,
          });

          busyList.push({
            dateStr,
            startMin,
            duration,
            classId: cs.class_id,
            room: freeRoom.toLowerCase(),
            teacherIds: pickedTeacher ? [pickedTeacher.teacher_id] : [],
          });

          placed = true;
          break outer;
        }
      }

      if (!placed) {
        skipped.push(`${cs.school_class.class_name} - ${cs.subject.subject_name} (insufficient conflict-free slots/rooms)`);
      }
    }

    if (toCreate.length === 0) {
      return res.status(409).json({
        error: 'Could not schedule any exams cleanly in this date range without conflicts. Try expanding dates or adding more rooms.',
        skipped
      });
    }

    const createdExams = await prisma.$transaction(async (tx) => {
      const examPayloads = toCreate.map(({ invigilator_teacher_id, ...examData }) => examData);
      const inserted = await tx.exam.createManyAndReturn({ data: examPayloads });

      const invigilatorLinks = [];
      for (let i = 0; i < inserted.length; i++) {
        const teacherId = toCreate[i]?.invigilator_teacher_id;
        if (teacherId) {
          invigilatorLinks.push({ exam_id: inserted[i].exam_id, teacher_id: teacherId });
        }
      }
      if (invigilatorLinks.length > 0) {
        await tx.examInvigilator.createMany({ data: invigilatorLinks, skipDuplicates: true });
      }
      return inserted;
    }, { timeout: 30000 });

    return res.status(201).json({
      message: `Scheduled ${createdExams.length} exam(s) cleanly.${skipped.length > 0 ? ` ${skipped.length} skipped due to slot capacity.` : ''}`,
      scheduled_count: createdExams.length,
      skipped_count: skipped.length,
      skipped,
      exams: createdExams
    });
  } catch (error) {
    logError('Auto schedule exams error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Exam
 * DELETE /api/vp-academic/exams/:exam_id
 */
/**
 * Update Examination Schedule (with validation & conflict detection)
 * PUT /api/vp-academic/exams/:id
 */
async function updateExamSchedule(req, res) {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam id is required.' });
    }

    const existingExam = await prisma.exam.findUnique({
      where: { exam_id: examId },
      include: { class_subject: { include: { school_class: true } }, exam_invigilators: true }
    });
    if (!existingExam) {
      return res.status(404).json({ error: 'Exam not found.' });
    }

    const { title, exam_date, exam_time, duration_minutes, total_marks, room, exam_type } = req.body;
    const cleanTitle = title !== undefined ? normalizeTrimmedString(title) : existingExam.title;
    const parsedDate = exam_date !== undefined ? parseValidDate(exam_date) : existingExam.exam_date;
    const duration = duration_minutes !== undefined ? parsePositiveInt(duration_minutes) : existingExam.duration_minutes;
    const marks = total_marks !== undefined ? Number(total_marks) : existingExam.total_marks;
    const cleanRoom = room !== undefined ? (normalizeTrimmedString(room) || null) : existingExam.room;
    const validTypes = ['MIDTERM', 'FINAL', 'UNIT_TEST', 'PRACTICAL', 'QUIZ', 'TEST'];
    const cleanType = exam_type !== undefined ? normalizeTrimmedString(exam_type).toUpperCase() : existingExam.exam_type;

    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Exam title must be between 3 and 200 characters.' });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'Valid exam_date is required.' });
    }
    if (!duration || duration < 15 || duration > 360) {
      return res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
    }
    if (!Number.isFinite(marks) || marks <= 0 || marks > 500) {
      return res.status(400).json({ error: 'Total marks must be between 1 and 500.' });
    }
    if (!validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Exam type must be one of: ${validTypes.join(', ')}.` });
    }

    let examTimeDate = existingExam.exam_time;
    let startMin = getExamTimeMinutes(existingExam.exam_time);
    if (exam_time !== undefined && exam_time !== null && exam_time !== '') {
      const parsedMin = parseTimeToMinutes(exam_time);
      if (parsedMin === null) {
        return res.status(400).json({ error: 'Exam time must be in HH:MM format.' });
      }
      startMin = parsedMin;
      const d = new Date();
      d.setHours(Math.floor(parsedMin / 60), parsedMin % 60, 0, 0);
      examTimeDate = d;
    }

    const conflictMsg = await checkExamConflicts({
      classId: existingExam.class_subject?.class_id,
      className: existingExam.class_subject?.school_class?.class_name,
      parsedDate,
      startMin,
      duration,
      cleanRoom,
      invigilatorIds: existingExam.exam_invigilators.map((i) => i.teacher_id),
      excludeExamId: examId
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    const updated = await prisma.exam.update({
      where: { exam_id: examId },
      data: {
        title: cleanTitle,
        exam_type: cleanType,
        exam_date: parsedDate,
        exam_time: examTimeDate,
        duration_minutes: duration,
        total_marks: marks,
        room: cleanRoom
      }
    });

    return res.json(updated);
  } catch (error) {
    logError('Update exam schedule error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


async function deleteExam(req, res) {
  try {
    const examId = parsePositiveInt(req.params.exam_id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam_id is required' });
    }

    // Check if exam exists
    const exam = await prisma.exam.findUnique({
      where: { exam_id: examId }
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Delete exam (cascade will handle related records)
    await prisma.exam.delete({
      where: { exam_id: examId }
    });

    return res.json({ message: 'Exam deleted successfully' });
  } catch (error) {
    logError('Delete exam error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Assign Invigilators
 * POST /api/vp-academic/exams/:exam_id/invigilators
 */
async function assignInvigilators(req, res) {
  try {
    const examId = parsePositiveInt(req.params.exam_id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam_id is required' });
    }

    const exam = await prisma.exam.findUnique({ where: { exam_id: examId } });
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const { teacher_ids } = req.body;
    if (!Array.isArray(teacher_ids) || teacher_ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one teacher to assign as invigilator' });
    }

    const cleanIds = [...new Set(teacher_ids.map(parsePositiveInt).filter(Boolean))];
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'Valid teacher_ids are required' });
    }

    const conflictMsg = await checkExamConflicts({
      classId: null,
      className: null,
      parsedDate: exam.exam_date,
      startMin: getExamTimeMinutes(exam.exam_time),
      duration: exam.duration_minutes,
      cleanRoom: null,
      invigilatorIds: cleanIds,
      excludeExamId: examId
    });
    if (conflictMsg) {
      return res.status(409).json({ error: conflictMsg });
    }

    await prisma.examInvigilator.createMany({
      data: cleanIds.map((teacher_id) => ({ exam_id: examId, teacher_id })),
      skipDuplicates: true
    });

    return res.json({ message: 'Invigilators assigned successfully' });
  } catch (error) {
    logError('Assign invigilators error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Approve Exam Papers
 * PUT /api/vp-academic/exams/:id/approve
 */
async function approveExamPaper(req, res) {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ error: 'Valid exam id is required' });
    }

    const existing = await prisma.exam.findUnique({ where: { exam_id: examId } });
    if (!existing) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    const exam = await prisma.exam.update({
      where: { exam_id: examId },
      data: {
        approved_by: await getVPAcademicId(req),
        approved_at: new Date(),
        status: 'APPROVED'
      }
    });

    return res.json(exam);
  } catch (error) {
    logError('Approve exam paper error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * View Exam Results
 * GET /api/vp-academic/exams/:id/results
 */
async function getExamResults(req, res) {
  try {
    const { id } = req.params;

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) },
      include: {
        student: {
          include: {
            user: true,
            current_class: true
          }
        }
      }
    });

    return res.json(results);
  } catch (error) {
    logError('Get exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Analyze Exam Performance
 * GET /api/vp-academic/exams/:id/analysis
 */
async function analyzeExamPerformance(req, res) {
  try {
    const { id } = req.params;

    const results = await prisma.examResult.findMany({
      where: { exam_id: parseInt(id) }
    });

    const scores = results.map(r => Number(r.score));
    const average = scores.length > 0 
      ? scores.reduce((sum, s) => sum + s, 0) / scores.length 
      : 0;
    const highest = Math.max(...scores, 0);
    const lowest = Math.min(...scores, 0);
    const passCount = scores.filter(s => s >= 50).length;
    const passRate = scores.length > 0 ? (passCount / scores.length) * 100 : 0;

    const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    scores.forEach(score => {
      if (score >= 90) gradeDistribution.A++;
      else if (score >= 80) gradeDistribution.B++;
      else if (score >= 70) gradeDistribution.C++;
      else if (score >= 60) gradeDistribution.D++;
      else gradeDistribution.F++;
    });

    return res.json({
      average: average.toFixed(2),
      highest,
      lowest,
      pass_rate: passRate.toFixed(1),
      grade_distribution: gradeDistribution,
      total_students: scores.length
    });
  } catch (error) {
    logError('Analyze exam performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Generate National Exam Results
 * POST /api/vp-academic/exams/national-results
 */
async function generateNationalExamResults(req, res) {
  try {
    const { exam_type, grade_level, results } = req.body;

    if (!Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ error: 'results must be a non-empty array.' });
    }

    const created = await prisma.examResult.createMany({
      data: results.map(r => ({
        exam_id: r.exam_id,
        student_id: r.student_id,
        score: r.score,
        letter_grade: r.letter_grade
      }))
    });

    return res.json({
      message: 'National exam results generated',
      count: created.count
    });
  } catch (error) {
    logError('Generate national exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Compare Results to Previous Years
 * GET /api/vp-academic/exams/comparison
 */
async function compareExamResults(req, res) {
  try {
    // Get all grades for trend analysis
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    // Get attendance records
    const attendanceRecords = await prisma.attendanceRecord.findMany();

    // Group by month for trend data
    const monthlyData = {};
    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Initialize last 6 months
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${months[date.getMonth()]} ${date.getFullYear()}`;
      monthlyData[key] = {
        period: key,
        grades: [],
        attendanceRecords: []
      };
    }

    // Populate data
    grades.forEach(g => {
      const gradeDate = new Date(g.graded_at);
      const key = `${months[gradeDate.getMonth()]} ${gradeDate.getFullYear()}`;
      if (monthlyData[key]) {
        monthlyData[key].grades.push(Number(g.score));
      }
    });

    attendanceRecords.forEach(ar => {
      const attendanceDate = new Date(ar.date);
      const key = `${months[attendanceDate.getMonth()]} ${attendanceDate.getFullYear()}`;
      if (monthlyData[key]) {
        monthlyData[key].attendanceRecords.push(ar);
      }
    });

    // Calculate averages
    const trendData = Object.values(monthlyData).map(data => {
      const avgGrade = data.grades.length > 0
        ? data.grades.reduce((sum, g) => sum + g, 0) / data.grades.length
        : 0;

      const presentCount = data.attendanceRecords.filter(r => r.status === 'PRESENT').length;
      const attendanceRate = data.attendanceRecords.length > 0
        ? (presentCount / data.attendanceRecords.length) * 100
        : 0;

      return {
        period: data.period,
        average_grade: parseFloat(avgGrade.toFixed(2)),
        attendance_rate: parseFloat(attendanceRate.toFixed(2))
      };
    });

    return res.json(trendData);
  } catch (error) {
    logError('Compare exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Export Exam Results
 * GET /api/vp-academic/exams/export
 */
async function exportExamResults(req, res) {
  try {
    const { exam_id, format } = req.query;

    const results = await prisma.examResult.findMany({
      where: exam_id ? { exam_id: parseInt(exam_id) } : {},
      include: {
        student: {
          include: {
            user: true,
            current_class: true
          }
        },
        exam: {
          include: {
            class_subject: {
              include: {
                subject: true
              }
            }
          }
        }
      }
    });

    return res.json({
      message: 'Exam results export',
      data: results,
      format: format || 'json'
    });
  } catch (error) {
    logError('Export exam results error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAllExams,
  createExamSchedule,
  autoScheduleExams,
  updateExamSchedule,
  deleteExam,
  assignInvigilators,
  approveExamPaper,
  getExamResults,
  analyzeExamPerformance,
  generateNationalExamResults,
  compareExamResults,
  exportExamResults,
};
