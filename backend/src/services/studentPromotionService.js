const prisma = require('../config/prisma');
const { writeAuditLog } = require('../utils/auditLog');
const { getSetting } = require('../utils/systemSettings');
const { assignStudentToClass } = require('./studentEnrollmentService');
const notificationService = require('./notificationService');
const { calculateAnnualSubjectMark } = require('./subjectFinalGradeService');

function serviceError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

function round2(value) {
  return Number(Number(value).toFixed(2));
}

function latestGradesBySubjectAndSemester(grades) {
  const latest = new Map();
  for (const grade of grades) {
    const key = `${grade.class_subject_id}:${grade.semester}`;
    if (!latest.has(key) || grade.version > latest.get(key).version) latest.set(key, grade);
  }
  return latest;
}

function evaluatePromotionEligibility({ subjects, finalGrades, policy, disciplinaryHolds = [], attendance = null, pendingPayments = [] }) {
  const latest = latestGradesBySubjectAndSemester(finalGrades);
  const results = [];
  const missing = [];

  for (const subject of subjects) {
    const semesterOne = latest.get(`${subject.class_subject_id}:1`);
    const semesterTwo = latest.get(`${subject.class_subject_id}:2`);
    if (semesterOne?.status !== 'APPROVED') {
      missing.push({ subject: subject.subject_name, semester: 1, status: semesterOne?.status || 'MISSING' });
    }
    if (semesterTwo?.status !== 'APPROVED') {
      missing.push({ subject: subject.subject_name, semester: 2, status: semesterTwo?.status || 'MISSING' });
    }
    if (semesterOne?.status !== 'APPROVED' || semesterTwo?.status !== 'APPROVED') continue;

    const mark = calculateAnnualSubjectMark(
      Number(semesterOne.result),
      Number(semesterTwo.result),
      policy.semester_weights,
    );
    results.push({
      class_subject_id: subject.class_subject_id,
      subject_id: subject.subject_id,
      subject_name: subject.subject_name,
      semester_1: {
        subject_final_grade_id: semesterOne.subject_final_grade_id,
        version: semesterOne.version,
        result: Number(semesterOne.result),
        component_snapshot: semesterOne.component_snapshot,
      },
      semester_2: {
        subject_final_grade_id: semesterTwo.subject_final_grade_id,
        version: semesterTwo.version,
        result: Number(semesterTwo.result),
        component_snapshot: semesterTwo.component_snapshot,
      },
      annual_mark: mark,
    });
  }

  const overall = results.length
    ? round2(results.reduce((sum, item) => sum + item.annual_mark, 0) / results.length)
    : null;
  const failedSubjects = results
    .filter((item) => item.annual_mark < policy.minimum_subject_mark)
    .map((item) => ({ subject: item.subject_name, mark: item.annual_mark }));
  const disciplinaryBlocked = disciplinaryHolds.length > 0;
  const complete = missing.length === 0 && results.length === subjects.length;
  const passed = complete &&
    failedSubjects.length === 0 &&
    overall >= policy.minimum_overall_average;

  return {
    complete,
    passed,
    eligible_for_promotion: passed && !disciplinaryBlocked,
    overall_average: overall,
    subject_results: results,
    missing_grades: missing,
    failed_subjects: failedSubjects,
    disciplinary_holds: disciplinaryHolds.map((item) => ({
      action_id: item.action_id,
      action_type: item.action_type,
      status: item.status,
    })),
    attendance,
    pending_payment_warnings: pendingPayments.map((item) => ({
      payment_id: item.payment_id,
      amount: Number(item.amount),
      currency: item.currency,
      status: item.status,
    })),
    rules: {
      minimum_overall_average: policy.minimum_overall_average,
      minimum_subject_mark: policy.minimum_subject_mark,
      semester_weights: policy.semester_weights,
    },
    grade_versions: results.map((item) => ({
      class_subject_id: item.class_subject_id,
      semester_1_id: item.semester_1.subject_final_grade_id,
      semester_1_version: item.semester_1.version,
      semester_2_id: item.semester_2.subject_final_grade_id,
      semester_2_version: item.semester_2.version,
    })),
  };
}

function stableFingerprint(value) {
  return JSON.stringify(value);
}

function isSequentialPromotion(sourceGrade, targetGrade) {
  return [9, 10, 11].includes(Number(sourceGrade)) && Number(targetGrade) === Number(sourceGrade) + 1;
}

async function getNextAcademicYear(tx, sourceYearName) {
  const sourceYear = await tx.academicYear.findUnique({ where: { year_name: sourceYearName } });
  if (!sourceYear) throw serviceError(409, 'The student’s current academic year is not configured.');
  const nextYear = await tx.academicYear.findFirst({
    where: { start_date: { gt: sourceYear.end_date } },
    orderBy: { start_date: 'asc' },
  });
  if (!nextYear) throw serviceError(409, 'The next academic year has not been configured.');
  return nextYear;
}

async function isRegistrationOpen(tx) {
  const window = await tx.registrationWindow.findFirst({ orderBy: { window_id: 'desc' } });
  const now = new Date();
  return Boolean(window && !window.is_closed && window.opens_at <= now && now <= window.closes_at);
}

async function loadEligibilityContext(tx, student, sourceClass, policy) {
  const subjects = await tx.classSubject.findMany({
    where: { class_id: sourceClass.class_id },
    include: { subject: { select: { subject_id: true, subject_name: true } } },
    orderBy: { class_subject_id: 'asc' },
  });
  const finalGrades = subjects.length
    ? await tx.subjectFinalGrade.findMany({
        where: {
          student_id: student.student_id,
          class_subject_id: { in: subjects.map((item) => item.class_subject_id) },
          academic_year: sourceClass.academic_year,
        },
        orderBy: [{ class_subject_id: 'asc' }, { semester: 'asc' }, { version: 'desc' }],
      })
    : [];
  const [disciplinaryHolds, attendanceRecords, pendingPayments] = await Promise.all([
    tx.disciplinaryAction.findMany({
      where: {
        student_id: student.student_id,
        status: { in: ['PENDING', 'ACTIVE'] },
        start_date: { lte: new Date() },
        OR: [{ end_date: null }, { end_date: { gte: new Date() } }],
      },
      select: { action_id: true, action_type: true, status: true },
    }),
    tx.attendanceRecord.findMany({
      where: { student_id: student.student_id, class_id: sourceClass.class_id },
      select: { status: true },
    }),
    tx.payment.findMany({
      where: { student_id: student.student_id, status: 'PENDING' },
      select: { payment_id: true, amount: true, currency: true, status: true },
    }),
  ]);
  const attendance = {
    total_records: attendanceRecords.length,
    present_records: attendanceRecords.filter((record) => record.status === 'PRESENT').length,
    is_eligibility_blocker: false,
  };
  const evaluated = evaluatePromotionEligibility({
    subjects: subjects.map((item) => ({
      class_subject_id: item.class_subject_id,
      subject_id: item.subject.subject_id,
      subject_name: item.subject.subject_name,
    })),
    finalGrades,
    policy,
    disciplinaryHolds,
    attendance,
    pendingPayments,
  });
  return { subjects, finalGrades, evaluated };
}

async function lookupReturningStudent(studentNumber) {
  const student = await prisma.student.findUnique({
    where: { student_number: String(studentNumber).trim() },
    include: {
      user: { select: { user_id: true, full_name: true, is_active: true } },
      current_class: { select: { class_id: true, class_name: true, grade_level: true, stream: true, academic_year: true } },
      student_parents: {
        include: { parent: { include: { user: { select: { user_id: true, full_name: true } } } } },
      },
      student_documents: {
        select: { document_id: true, document_type: true, file_name: true, mime_type: true, created_at: true },
        orderBy: { created_at: 'desc' },
      },
    },
  });
  if (!student) throw serviceError(404, 'No student was found with that student ID.');
  if (!student.user?.is_active) throw serviceError(409, 'The student account is inactive. Contact the System Administrator.');
  if (!student.current_class_id || !student.current_class) throw serviceError(409, 'The student has no current class enrollment.');
  return {
    student_id: student.student_id,
    student_number: student.student_number,
    full_name: student.user.full_name,
    grade_level: student.current_class.grade_level || student.grade_level,
    class_name: student.current_class.class_name,
    academic_year: student.current_class.academic_year,
    stream: student.current_class.stream,
    guardians: student.student_parents.map((link) => ({
      full_name: link.parent.user.full_name,
      relationship: link.relationship,
      is_primary_contact: link.is_primary_contact,
    })),
    documents: student.student_documents,
  };
}

async function submitPromotionRequest({ req, studentId, requestType, targetStream, actorId }) {
  const type = String(requestType || '').toUpperCase();
  if (!['PROMOTION', 'REPEAT'].includes(type)) throw serviceError(400, 'Request type must be PROMOTION or REPEAT.');
  const policy = await getSetting('promotion_policy');

  const request = await prisma.$transaction(async (tx) => {
    if (!(await isRegistrationOpen(tx))) throw serviceError(409, 'Registration for the next academic year is not open.');
    const student = await tx.student.findUnique({
      where: { student_id: Number(studentId) },
      include: { user: { select: { is_active: true } }, current_class: true },
    });
    if (!student) throw serviceError(404, 'Student not found.');
    if (!student.user?.is_active) throw serviceError(409, 'The student account is inactive.');
    if (!student.current_class) throw serviceError(409, 'The student has no current class enrollment.');

    const sourceGrade = Number(student.current_class.grade_level || student.grade_level);
    if (![9, 10, 11].includes(sourceGrade)) throw serviceError(409, 'Returning requests are supported for grades 9 through 11 only.');
    const targetGrade = type === 'REPEAT' ? sourceGrade : sourceGrade + 1;
    if (type === 'PROMOTION' && !isSequentialPromotion(sourceGrade, targetGrade)) {
      throw serviceError(409, 'Only grade 9→10, 10→11, and 11→12 promotions are allowed.');
    }
    if (type === 'REPEAT' && targetGrade !== sourceGrade) {
      throw serviceError(400, 'A repeat request must target the same grade.');
    }

    const targetYear = await getNextAcademicYear(tx, student.current_class.academic_year);
    const context = await loadEligibilityContext(tx, student, student.current_class, policy);
    if (!context.subjects.length) throw serviceError(409, 'No active subjects are assigned to the student’s current class.');
    if (!context.evaluated.complete) {
      throw serviceError(409, 'All required subject final grades for both semesters must be approved before requesting promotion or a repeat.', context.evaluated.missing_grades);
    }

    if (type === 'PROMOTION' && !context.evaluated.passed) {
      throw serviceError(409, 'The student does not meet the pass criteria. Submit a repeat-grade request instead.', {
        overall_average: context.evaluated.overall_average,
        failed_subjects: context.evaluated.failed_subjects,
      });
    }
    if (type === 'REPEAT' && context.evaluated.passed) {
      throw serviceError(409, 'The student meets the promotion criteria and cannot request a repeat of the same grade.');
    }

    let normalizedStream = targetStream ? String(targetStream).toUpperCase() : null;
    if (type === 'PROMOTION' && targetGrade === 11) {
      if (!['NATURAL_SCIENCE', 'SOCIAL_SCIENCE'].includes(normalizedStream)) {
        throw serviceError(400, 'Choose Natural Science or Social Science for grade 11.');
      }
      const streamClass = await tx.schoolClass.findFirst({
        where: { academic_year: targetYear.year_name, grade_level: 11, stream: normalizedStream },
        select: { class_id: true },
      });
      if (!streamClass) throw serviceError(409, `No grade 11 ${normalizedStream.replace('_', ' ')} class exists for ${targetYear.year_name}.`);
    } else {
      normalizedStream = null;
    }

    const previousRequests = await tx.studentPromotionRequest.findMany({
      where: { student_id: student.student_id, source_academic_year: student.current_class.academic_year },
      orderBy: { created_at: 'desc' },
    });
    if (previousRequests.some((item) => item.status === 'PENDING_APPROVAL')) {
      throw serviceError(409, 'A returning request is already pending for this student and academic year.');
    }
    if (type === 'PROMOTION') {
      const previousPromotion = previousRequests.find((item) => item.request_type === 'PROMOTION');
      if (previousPromotion) {
        const oldFingerprint = previousPromotion.submitted_snapshot?.grade_fingerprint;
        const newFingerprint = stableFingerprint(context.evaluated.grade_versions);
        const heldForDiscipline = previousPromotion.decision_snapshot?.disciplinary_holds?.length > 0;
        const nowResolved = heldForDiscipline && context.evaluated.disciplinary_holds.length === 0;
        const previousOutcome = previousPromotion.submitted_snapshot?.eligibility?.eligible_for_promotion;
        const outcomeChanged = previousOutcome !== context.evaluated.eligible_for_promotion;
        if ((!outcomeChanged || oldFingerprint === newFingerprint) && !nowResolved) {
          throw serviceError(409, 'A promotion request may be resubmitted only when an approved grade correction changes eligibility or a recorded disciplinary hold is resolved.');
        }
      }
    }

    const previousRepeats = await tx.studentPromotionRequest.count({
      where: {
        student_id: student.student_id,
        request_type: 'REPEAT',
        source_grade: sourceGrade,
        status: 'APPROVED',
      },
    });
    const snapshot = {
      source_grade: sourceGrade,
      target_grade: targetGrade,
      source_academic_year: student.current_class.academic_year,
      target_academic_year: targetYear.year_name,
      request_type: type,
      grade_fingerprint: stableFingerprint(context.evaluated.grade_versions),
      eligibility: context.evaluated,
    };

    const created = await tx.studentPromotionRequest.create({
      data: {
        student_id: student.student_id,
        source_class_id: student.current_class_id,
        request_type: type,
        source_grade: sourceGrade,
        target_grade: targetGrade,
        source_academic_year: student.current_class.academic_year,
        target_academic_year: targetYear.year_name,
        target_stream: normalizedStream,
        status: 'PENDING_APPROVAL',
        submitted_snapshot: snapshot,
        second_repeat_flag: type === 'REPEAT' && previousRepeats >= 1,
        requested_by: actorId,
        submitted_at: new Date(),
      },
    });
    await writeAuditLog({
      client: tx,
      req,
      action: 'STUDENT_RETURNING_REQUEST_SUBMITTED',
      targetType: 'StudentPromotionRequest',
      targetId: created.promotion_request_id,
      details: {
        student_id: student.student_id,
        request_type: type,
        source_grade: sourceGrade,
        target_grade: targetGrade,
        source_academic_year: student.current_class.academic_year,
        target_academic_year: targetYear.year_name,
      },
    });
    return created;
  }, { isolationLevel: 'Serializable' });

  await notificationService.dispatchNotification({
    event: 'STUDENT_RETURNING_REQUEST_SUBMITTED',
    role: 'PRINCIPAL',
    actorId,
    data: {
      studentId: Number(studentId),
      title: 'Returning-student request awaiting review',
      content: `A ${type.toLowerCase()} request was submitted for student ${studentId}.`,
      sendEmail: false,
      linkPath: '/principal/admissions',
    },
    dedupeKey: `returning-request-${request.promotion_request_id}-submitted`,
  });
  return request;
}

async function reviewPromotionRequest({ req, requestId, action, reason, actorId }) {
  const decision = String(action || '').toUpperCase();
  if (!['APPROVE', 'REJECT'].includes(decision)) throw serviceError(400, 'Action must be APPROVE or REJECT.');
  const cleanReason = String(reason || '').trim();
  if (decision === 'REJECT' && cleanReason.length < 3) throw serviceError(400, 'A reason is required to reject the request.');

  const updated = await prisma.$transaction(async (tx) => {
    const request = await tx.studentPromotionRequest.findUnique({
      where: { promotion_request_id: Number(requestId) },
      include: {
        student: { include: { user: { select: { user_id: true, full_name: true } }, student_parents: { include: { parent: { select: { user_id: true } } } } } },
        source_class: true,
      },
    });
    if (!request) throw serviceError(404, 'Returning request not found.');
    if (request.status !== 'PENDING_APPROVAL') throw serviceError(409, `Request is already ${request.status.toLowerCase()}.`);

    let decisionSnapshot = null;
    let enrolled = null;
    if (decision === 'APPROVE') {
      const policy = await getSetting('promotion_policy');
      const student = await tx.student.findUnique({
        where: { student_id: request.student_id },
        include: { user: { select: { is_active: true } }, current_class: true },
      });
      if (!student?.current_class || student.current_class_id !== request.source_class_id) {
        throw serviceError(409, 'The student’s current enrollment changed after this request was submitted.');
      }
      if (!student.user?.is_active) throw serviceError(409, 'The student account is inactive.');
      if (student.current_class.academic_year !== request.source_academic_year) {
        throw serviceError(409, 'The student’s current academic year changed after this request was submitted.');
      }

      const context = await loadEligibilityContext(tx, student, student.current_class, policy);
      if (!context.subjects.length || !context.evaluated.complete) {
        throw serviceError(409, 'Approval is blocked because required approved semester grades are missing.', context.evaluated.missing_grades);
      }
      if (request.request_type === 'PROMOTION') {
        if (!context.evaluated.passed) {
          throw serviceError(409, 'The student no longer meets the promotion criteria.', context.evaluated);
        }
        if (context.evaluated.disciplinary_holds.length) {
          throw serviceError(409, 'Unresolved disciplinary holds block promotion and cannot be overridden.', context.evaluated.disciplinary_holds);
        }
        if (!isSequentialPromotion(request.source_grade, request.target_grade)) {
          throw serviceError(409, 'Only grade 9→10, 10→11, and 11→12 promotions are allowed.');
        }
      } else if (context.evaluated.passed || request.target_grade !== request.source_grade) {
        throw serviceError(409, 'A repeat request is allowed only for a student who did not meet the pass criteria and targets the same grade.');
      }

      const targetClasses = await tx.schoolClass.findMany({
        where: {
          academic_year: request.target_academic_year,
          grade_level: request.target_grade,
          ...(request.target_stream ? { stream: request.target_stream } : {}),
        },
        include: { _count: { select: { students: true } } },
        orderBy: { class_id: 'asc' },
      });
      const targetClass = targetClasses.find((item) => item._count.students < item.capacity);
      if (!targetClass) throw serviceError(409, 'No class in the requested grade and academic year has capacity.');

      enrolled = await assignStudentToClass(tx, {
        studentId: request.student_id,
        classId: targetClass.class_id,
        gradeLevel: request.target_grade,
        stream: request.target_stream,
        academicYear: request.target_academic_year,
        createdBy: actorId,
        reason: request.request_type === 'REPEAT' ? 'Principal-approved repeat enrollment' : 'Principal-approved promotion',
      });
      decisionSnapshot = {
        ...context.evaluated,
        rechecked_at: new Date().toISOString(),
        target_class_id: targetClass.class_id,
        target_academic_year: request.target_academic_year,
      };
    } else {
      const policy = await getSetting('promotion_policy');
      const student = await tx.student.findUnique({
        where: { student_id: request.student_id },
        include: { current_class: true },
      });
      if (student?.current_class) {
        const context = await loadEligibilityContext(tx, student, student.current_class, policy);
        decisionSnapshot = {
          ...context.evaluated,
          rechecked_at: new Date().toISOString(),
        };
      }
    }

    const changed = await tx.studentPromotionRequest.updateMany({
      where: {
        promotion_request_id: request.promotion_request_id,
        status: 'PENDING_APPROVAL',
      },
      data: {
        status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        reviewed_by: actorId,
        reviewed_at: new Date(),
        decision_reason: cleanReason || null,
        decision_snapshot: decisionSnapshot,
        target_class_id: enrolled?.class_id || null,
        enrollment_history_id: enrolled?.history_id || null,
      },
    });
    if (changed.count !== 1) throw serviceError(409, 'This request was already reviewed.');
    await writeAuditLog({
      client: tx,
      req,
      action: decision === 'APPROVE' ? 'STUDENT_RETURNING_REQUEST_APPROVED' : 'STUDENT_RETURNING_REQUEST_REJECTED',
      targetType: 'StudentPromotionRequest',
      targetId: request.promotion_request_id,
      details: {
        student_id: request.student_id,
        request_type: request.request_type,
        reason: cleanReason || null,
        target_class_id: enrolled?.class_id || null,
      },
    });
    return {
      request: { ...request, status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
      student: request.student,
      decisionSnapshot,
      targetClassId: enrolled?.class_id || null,
      historyId: enrolled?.history_id || null,
    };
  }, { isolationLevel: 'Serializable' });

  const recipients = [];
  if (updated.student?.user?.user_id) recipients.push({ userId: updated.student.user.user_id, studentId: updated.request.student_id });
  for (const relation of updated.student?.student_parents || []) {
    const parentUserId = relation.parent?.user_id;
    if (parentUserId) recipients.push({ userId: parentUserId, studentId: updated.request.student_id });
  }
  await notificationService.dispatchNotification({
    event: 'STUDENT_RETURNING_REQUEST_DECISION',
    recipients,
    actorId,
    data: {
      studentId: updated.request.student_id,
      title: updated.request.request_type === 'REPEAT' ? 'Repeat enrollment decision' : 'Promotion decision',
      content: `${updated.request.request_type === 'REPEAT' ? 'Repeat enrollment' : 'Promotion'} request ${updated.request.status.toLowerCase()}.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
      summary: 'The Principal reviewed the returning-student request.',
      sendEmail: false,
      linkPath: '/student/grades',
    },
    dedupeKey: `returning-request-${updated.request.promotion_request_id}-decision`,
  });
  return {
    promotion_request_id: updated.request.promotion_request_id,
    status: updated.request.status,
    reason: cleanReason || null,
    target_class_id: updated.targetClassId,
    enrollment_history_id: updated.historyId,
    decision_snapshot: updated.decisionSnapshot,
  };
}

module.exports = {
  evaluatePromotionEligibility,
  isSequentialPromotion,
  lookupReturningStudent,
  reviewPromotionRequest,
  submitPromotionRequest,
};
