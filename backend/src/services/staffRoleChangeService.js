const prisma = require('../config/prisma');
const { generateEmployeeId } = require('../utils/employeeId');
const { revokeAllSessions } = require('../utils/authSession');
const notificationService = require('./notificationService');
const { writeAuditLog } = require('../utils/auditLog');
const { getSetting } = require('../utils/systemSettings');
const {
  assertActivePositionAvailable,
  requireActiveDepartment,
  assignDepartmentHead,
} = require('./staffIntegrity');

const ALLOWED_TRANSITIONS = Object.freeze({
  TEACHER: ['DEPARTMENT_HEAD', 'VP_ACADEMIC', 'VP_ADMINISTRATION'],
  DEPARTMENT_HEAD: ['TEACHER', 'VP_ACADEMIC', 'VP_ADMINISTRATION'],
  VP_ACADEMIC: ['DEPARTMENT_HEAD', 'VP_ADMINISTRATION'],
  VP_ADMINISTRATION: ['DEPARTMENT_HEAD', 'VP_ACADEMIC'],
  NON_ACADEMIC_STAFF: ['REGISTRAR', 'FINANCIAL_OFFICER'],
  REGISTRAR: ['NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER'],
  FINANCIAL_OFFICER: ['NON_ACADEMIC_STAFF', 'REGISTRAR'],
});

function serviceError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

function isAllowedTransition(fromRole, toRole) {
  return Boolean(ALLOWED_TRANSITIONS[fromRole]?.includes(toRole));
}

async function discoverDuties(tx, userId, fromRole) {
  const now = new Date();
  const duties = [];

  const teacher = await tx.teacher.findUnique({ where: { user_id: userId }, select: { teacher_id: true, department: true } });
  if (teacher) {
    const [classSubjects, homerooms, exams, invigilations, finalGrades, gradeNotifications] = await Promise.all([
      tx.classSubject.findMany({
        where: { teacher_id: teacher.teacher_id },
        include: { school_class: { select: { class_id: true, class_name: true, academic_year: true } }, subject: { select: { subject_name: true } } },
      }),
      tx.schoolClass.findMany({ where: { homeroom_teacher_id: teacher.teacher_id }, select: { class_id: true, class_name: true, academic_year: true } }),
      tx.exam.findMany({ where: { OR: [{ created_by: userId }, { status: { in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'] } }] }, select: { exam_id: true, title: true, exam_date: true, status: true, created_by: true } }),
      tx.examInvigilator.findMany({ where: { teacher_id: teacher.teacher_id }, include: { exam: { select: { exam_id: true, title: true, exam_date: true, status: true } } } }),
      tx.subjectFinalGrade.findMany({ where: { submitted_by: userId, status: 'SUBMITTED' }, select: { subject_final_grade_id: true, academic_year: true, semester: true } }),
      tx.notification.findMany({
        where: { user_id: userId, type: 'GRADE', is_read: false },
        select: { notification_id: true, title: true, content: true, metadata: true },
      }),
    ]);

    for (const assignment of classSubjects) {
      duties.push({ duty_category: 'CLASS_SUBJECT', duty_key: String(assignment.class_subject_id), description: `${assignment.subject.subject_name} — ${assignment.school_class.class_name} (${assignment.school_class.academic_year})` });
    }
    for (const homeroom of homerooms) {
      duties.push({ duty_category: 'HOMEROOM', duty_key: String(homeroom.class_id), description: `Homeroom — ${homeroom.class_name} (${homeroom.academic_year})` });
    }
    for (const exam of exams.filter((item) => item.created_by === userId && ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(item.status) && (!item.exam_date || new Date(item.exam_date) >= now))) {
      duties.push({ duty_category: 'EXAM', duty_key: String(exam.exam_id), description: `Exam: ${exam.title}` });
    }
    for (const invigilation of invigilations.filter((item) => item.exam?.exam_date && new Date(item.exam.exam_date) >= now && ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(item.exam.status))) {
      duties.push({ duty_category: 'INVIGILATION', duty_key: String(invigilation.exam.exam_id), description: `Invigilation: ${invigilation.exam.title}` });
    }
    for (const grade of finalGrades) {
      duties.push({ duty_category: 'FINAL_GRADE_APPROVAL', duty_key: String(grade.subject_final_grade_id), description: `Pending final grade — ${grade.academic_year}, semester ${grade.semester}` });
    }
    for (const notification of gradeNotifications) {
      const metadata = notification.metadata || {};
      if (!metadata.subject_final_grade_ids?.length) {
        duties.push({ duty_category: 'LEGACY_GRADE_REVIEW_METADATA', duty_key: String(notification.notification_id), description: `${notification.title} — source is notification metadata; manual verification required` });
      }
    }
  }

  const departmentHead = await tx.departmentHead.findUnique({ where: { user_id: userId } });
  if (departmentHead?.department) {
    duties.push({ duty_category: 'DEPARTMENT', duty_key: departmentHead.department, description: `Department Head duties — ${departmentHead.department}` });
  }

  if (fromRole === 'REGISTRAR') {
    const [admissions, transfers, transcripts, promotions] = await Promise.all([
      tx.admissionApplication.findMany({ where: { status: { in: ['INCOMPLETE', 'PENDING_APPROVAL'] } }, select: { application_id: true, application_number: true, status: true } }),
      tx.studentTransfer.findMany({ where: { status: { in: ['PENDING', 'COMPLETED'] } }, select: { transfer_id: true, certificate_number: true, status: true } }),
      tx.transcript.findMany({ where: { revoked_at: null }, select: { transcript_id: true, serial_number: true } }),
      tx.studentPromotionRequest.findMany({ where: { status: 'PENDING_APPROVAL' }, select: { promotion_request_id: true, source_academic_year: true } }),
    ]);
    if (admissions.length) duties.push({ duty_category: 'ADMISSIONS_QUEUE', duty_key: 'SHARED', description: `${admissions.length} pending admissions automatically move to the active Registrar role` });
    if (transfers.length) duties.push({ duty_category: 'TRANSFERS_QUEUE', duty_key: 'SHARED', description: `${transfers.length} transfer records require role-queue review` });
    if (transcripts.length) duties.push({ duty_category: 'TRANSCRIPTS', duty_key: 'SHARED', description: `${transcripts.length} active transcript records; completed records stay unchanged` });
    if (promotions.length) duties.push({ duty_category: 'PROMOTION_QUEUE', duty_key: 'SHARED', description: `${promotions.length} pending promotion requests` });
  }

  const [leave, purchases, grievances, discipline] = await Promise.all([
    tx.staffLeaveRequest.findMany({ where: { user_id: userId, status: 'PENDING' }, select: { leave_id: true, leave_type: true, start_date: true } }),
    tx.purchaseRequest.findMany({ where: { requested_by: userId, status: { in: ['PENDING', 'APPROVED', 'ORDERED'] } }, select: { purchase_id: true, name: true, status: true } }),
    tx.grievance.findMany({ where: { assigned_to: userId, status: { in: ['PENDING', 'UNDER_REVIEW', 'ESCALATED'] } }, select: { grievance_id: true, subject: true, status: true } }),
    tx.disciplinaryAction.findMany({ where: { OR: [{ recommended_by: userId }, { approved_by: userId }], status: { in: ['PENDING', 'ACTIVE'] } }, select: { action_id: true, action_type: true, status: true, recommended_by: true, approved_by: true } }),
  ]);
  for (const item of leave) duties.push({ duty_category: 'LEAVE', duty_key: String(item.leave_id), description: `${item.leave_type} leave — starts ${item.start_date.toISOString().slice(0, 10)}` });
  for (const item of purchases) duties.push({ duty_category: 'PURCHASE', duty_key: String(item.purchase_id), description: `${item.name} — ${item.status}` });
  for (const item of grievances) duties.push({ duty_category: 'GRIEVANCE', duty_key: String(item.grievance_id), description: `${item.subject} — ${item.status}` });
  for (const item of discipline) duties.push({ duty_category: 'DISCIPLINE', duty_key: String(item.action_id), description: `${item.action_type} — ${item.status}` });

  if (fromRole === 'FINANCIAL_OFFICER') {
    const [pendingPayments] = await Promise.all([
      tx.payment.findMany({ where: { status: 'PENDING' }, select: { payment_id: true, amount: true, status: true } }),
    ]);
    if (pendingPayments.length) duties.push({ duty_category: 'FINANCE_PAYMENTS', duty_key: 'SHARED', description: `${pendingPayments.length} pending payment records; assign named financial handler if needed` });
  }

  if (fromRole === 'NON_ACADEMIC_STAFF') {
    const staff = await tx.nonAcademicStaff.findUnique({ where: { user_id: userId }, select: { staff_id: true, role: true, department: true } });
    if (staff) duties.push({ duty_category: 'MANUAL_NON_ACADEMIC', duty_key: String(staff.staff_id), description: `Job duties for ${staff.role || 'NON_ACADEMIC_STAFF'}; assets must be listed in handover notes` });
  }

  return duties;
}

async function assessQualifications(tx, userId, targetRole) {
  const policy = await getSetting('staff_qualification_policy');
  const requirement = policy[targetRole];
  const user = await tx.user.findUnique({
    where: { user_id: userId },
    include: {
      teacher: true,
      department_head: true,
      staff_qualification_evidence: {
        where: { is_current: true, verification_status: 'VERIFIED' },
        orderBy: { verified_at: 'desc' },
      },
    },
  });
  if (!user) throw serviceError(404, 'Staff member not found.');
  if (!requirement) return { met: true, existing: true, checks: [], evidence: [] };

  const checks = [];
  const evidence = user.staff_qualification_evidence;
  const hasVerifiedEvidence = evidence.length > 0;
  checks.push({ check: 'verified_document', met: hasVerifiedEvidence, label: 'At least one current verified qualification document' });

  if (targetRole === 'TEACHER') {
    const degreeMet = ['BACHELOR', 'MASTER', 'PHD', 'DIPLOMA'].includes(user.teacher?.degree_level);
    checks.push({ check: 'teaching_degree', met: degreeMet, label: 'Bachelor or higher degree in subject or education' });
  }
  if (targetRole === 'DEPARTMENT_HEAD') {
    const degreeMet = ['BACHELOR', 'MASTER', 'PHD'].includes(user.teacher?.degree_level);
    checks.push({ check: 'department_degree', met: degreeMet, label: 'Bachelor or higher degree in the department field' });
    checks.push({ check: 'teaching_experience', met: (user.teacher?.experience_years || 0) >= 3, label: 'At least 3 years teaching' });
  }
  if (targetRole === 'VP_ACADEMIC') {
    checks.push({ check: 'leadership_degree', met: evidence.some((item) => /education|leadership|subject/i.test(`${item.field_of_study || ''} ${item.title}`)), label: 'Education, subject or educational leadership qualification' });
    checks.push({ check: 'teaching_experience', met: (user.teacher?.experience_years || 0) >= 5, label: 'At least 5 years teaching' });
  }
  if (targetRole === 'VP_ADMINISTRATION') {
    checks.push({ check: 'administration_degree', met: evidence.some((item) => /education|leadership|management|administration|public administration/i.test(`${item.field_of_study || ''} ${item.title}`)), label: 'Educational leadership, management or administration qualification' });
  }
  if (targetRole === 'REGISTRAR') {
    checks.push({ check: 'records_qualification', met: evidence.some((item) => /records|information|technology|management|office/i.test(`${item.field_of_study || ''} ${item.title}`)), label: 'Diploma or higher in records, IT, management or related field' });
  }
  if (targetRole === 'FINANCIAL_OFFICER') {
    checks.push({ check: 'finance_qualification', met: evidence.some((item) => /accounting|finance/i.test(`${item.field_of_study || ''} ${item.title}`)), label: 'Diploma or higher in accounting or finance' });
  }

  return {
    met: checks.every((check) => check.met),
    existing: true,
    checks,
    evidence: evidence.map((item) => ({ evidence_id: item.evidence_id, title: item.title, field_of_study: item.field_of_study, verified_at: item.verified_at })),
  };
}

async function createRoleChangeRequest({ req, userId, toRole, reason, effectiveDate, handoverNotes, exceptionReason, targetDepartment, dutyRecipients }) {
  if (!Number.isInteger(Number(userId)) || Number(userId) <= 0) throw serviceError(400, 'Valid staff user ID is required.');
  if (!reason?.trim()) throw serviceError(400, 'A reason is required for every role change.');
  if (!effectiveDate) throw serviceError(400, 'An effective date is required.');
  const effective = new Date(`${effectiveDate}T00:00:00.000Z`);
  if (Number.isNaN(effective.getTime())) throw serviceError(400, 'Invalid effective date.');
  const today = new Date();
  const isToday = effective.toISOString().slice(0, 10) === today.toISOString().slice(0, 10);
  if (!isToday) throw serviceError(400, 'Effective date must be today for now.');

  return prisma.$transaction(async (tx) => {
    const staff = await tx.user.findUnique({ where: { user_id: Number(userId) } });
    if (!staff) throw serviceError(404, 'Staff member not found.');
    if (!isAllowedTransition(staff.role, toRole)) {
      throw serviceError(400, `Transition ${staff.role} to ${toRole} is not allowed.`);
    }

    if (toRole === 'DEPARTMENT_HEAD') {
      if (!targetDepartment?.trim()) throw serviceError(400, 'A target department is required for Department Head.');
      const department = await tx.department.findUnique({ where: { name: targetDepartment.trim() } });
      if (!department || !department.is_active) throw serviceError(400, 'The target department must exist and be active.');
      if (department.head_of_department_id) throw serviceError(409, 'The target department already has a Department Head.');
    }

    if (toRole === 'TEACHER') {
      const teacherProfile = await tx.teacher.findUnique({ where: { user_id: Number(userId) } });
      if (!teacherProfile?.department) throw serviceError(400, 'An active department is required to move back to Teacher.');
      if (!staff.is_active) throw serviceError(409, 'The staff member must be active.');
    }

    const qualification = await assessQualifications(tx, Number(userId), toRole);
    if (!qualification.met) {
      throw serviceError(409, 'The staff member does not meet the target role qualification requirements. Supporting qualifications and verification are required; exceptions are not enabled.', { qualification });
    }

    const duties = await discoverDuties(tx, Number(userId), staff.role);
    const needsHandover = ['DEPARTMENT_HEAD', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'REGISTRAR', 'FINANCIAL_OFFICER'].includes(staff.role) ||
      duties.some((duty) => !['LEGACY_GRADE_REVIEW_METADATA', 'ADMISSIONS_QUEUE', 'TRANSCRIPTS_QUEUE', 'PROMOTION_QUEUE'].includes(duty.duty_category));

    if (needsHandover && !handoverNotes?.trim() && duties.length) {
      throw serviceError(400, 'Handover notes are required because this role has active duties.');
    }
    if (!handoverNotes?.trim() && duties.length === 0) {
      handoverNotes = 'No active duties';
    }

    const recipientMap = dutyRecipients && typeof dutyRecipients === 'object' ? dutyRecipients : {};
    const dutyRows = [];
    for (const duty of duties) {
      const explicitRecipient = recipientMap[duty.duty_category] ?? recipientMap[duty.duty_key];
      let recipientUserId = explicitRecipient ? Number(explicitRecipient) : null;
      if (!recipientUserId && duty.duty_category === 'SHARED') recipientUserId = null;
      if (recipientUserId) {
        if (recipientUserId === Number(userId)) throw serviceError(400, 'The leaving staff member cannot receive their own duties.');
        const recipient = await tx.user.findUnique({ where: { user_id: recipientUserId } });
        if (!recipient?.is_active) throw serviceError(400, 'Duty recipients must be active users.');
      }
      if (duty.duty_category === 'DEPARTMENT' && !recipientUserId && toRole !== 'DEPARTMENT_HEAD') {
        // Department vacancy is allowed only with a named temporary Principal handler.
        const principal = await tx.user.findFirst({ where: { role: 'PRINCIPAL', is_active: true }, select: { user_id: true } });
        recipientUserId = principal?.user_id || null;
      }
      dutyRows.push({
        duty_category: duty.duty_category,
        duty_key: duty.duty_key,
        description: duty.description,
        recipient_user_id: recipientUserId,
        status: recipientUserId ? 'PENDING_ACKNOWLEDGEMENT' : 'UNASSIGNED',
      });
    }

    const sharedCategories = new Set([
      'ADMISSIONS_QUEUE',
      'TRANSFERS_QUEUE',
      'TRANSCRIPTS',
      'PROMOTION_QUEUE',
      'FINANCE_PAYMENTS',
      'LEGACY_GRADE_REVIEW_METADATA',
      'MANUAL_NON_ACADEMIC',
    ]);
    const unassignedSpecificDuty = dutyRows.find((duty) => !duty.recipient_user_id && !sharedCategories.has(duty.duty_category));
    if (unassignedSpecificDuty) {
      throw serviceError(400, `A recipient is required for duty ${unassignedSpecificDuty.duty_category}.`, {
        duty_category: unassignedSpecificDuty.duty_category,
        duty_key: unassignedSpecificDuty.duty_key,
      });
    }

    const created = await tx.staffRoleChangeRequest.create({
      data: {
        user_id: Number(userId),
        from_role: staff.role,
        to_role: toRole,
        reason: reason.trim(),
        effective_date: effective,
        handover_notes: handoverNotes?.trim() || null,
        exception_reason: exceptionReason?.trim() || null,
        status: dutyRows.some((duty) => duty.recipient_user_id) ? 'PENDING_ACKNOWLEDGEMENT' : 'ACKNOWLEDGED',
        qualification_snapshot: qualification,
        duty_snapshot: duties,
        requested_by: req.user.user_id,
        target_department: targetDepartment?.trim() || null,
        duties: { create: dutyRows },
      },
      include: { duties: true },
    });
    await writeAuditLog({
      client: tx,
      req,
      action: 'STAFF_ROLE_CHANGE_REQUESTED',
      targetType: 'StaffRoleChangeRequest',
      targetId: String(created.role_change_id),
      details: { user_id: Number(userId), from_role: staff.role, to_role: toRole, effective_date: effectiveDate, duties: duties.length },
    });
    return created;
  }, { isolationLevel: 'Serializable', timeout: 30000 });
}

async function acknowledgeDuty({ req, roleChangeId, dutyId, acknowledgement }) {
  if (!acknowledgement?.trim()) throw serviceError(400, 'Acknowledgement notes are required.');
  return prisma.$transaction(async (tx) => {
    const duty = await tx.staffRoleChangeDuty.findUnique({
      where: { duty_id: Number(dutyId) },
      include: { role_change: true },
    });
    if (!duty || duty.role_change_id !== Number(roleChangeId)) throw serviceError(404, 'Handover duty not found.');
    if (duty.status === 'ACKNOWLEDGED') throw serviceError(409, 'Duty is already acknowledged.');
    if (duty.recipient_user_id !== req.user.user_id) throw serviceError(403, 'Only the named duty recipient can acknowledge this duty.');

    await tx.staffRoleChangeDuty.update({
      where: { duty_id: duty.duty_id },
      data: { status: 'ACKNOWLEDGED', acknowledged_at: new Date(), acknowledgement: acknowledgement.trim() },
    });
    const pending = await tx.staffRoleChangeDuty.count({
      where: { role_change_id: duty.role_change_id, status: 'PENDING_ACKNOWLEDGEMENT' },
    });
    if (pending === 0) {
      await tx.staffRoleChangeRequest.update({
        where: { role_change_id: duty.role_change_id },
        data: { status: 'ACKNOWLEDGED', acknowledged_at: new Date() },
      });
    }
    await writeAuditLog({
      client: tx,
      req,
      action: 'STAFF_HANDOVER_DUTY_ACKNOWLEDGED',
      targetType: 'StaffRoleChangeDuty',
      targetId: String(duty.duty_id),
      details: { role_change_id: duty.role_change_id, recipient_user_id: req.user.user_id, duty_category: duty.duty_category },
    });
    return { role_change_id: duty.role_change_id, duty_id: duty.duty_id, acknowledged: true };
  });
}

async function reassignDuties(tx, changeRequest) {
  const duties = await tx.staffRoleChangeDuty.findMany({ where: { role_change_id: changeRequest.role_change_id } });
  for (const duty of duties) {
    if (!duty.recipient_user_id) continue;
    const recipient = await tx.user.findUnique({ where: { user_id: duty.recipient_user_id } });
    if (!recipient?.is_active) throw serviceError(409, 'A duty recipient is no longer active.');

    if (duty.duty_category === 'CLASS_SUBJECT') {
      const recipientTeacher = await tx.teacher.findUnique({ where: { user_id: recipient.user_id } });
      if (recipientTeacher) await tx.classSubject.update({ where: { class_subject_id: Number(duty.duty_key) }, data: { teacher_id: recipientTeacher.teacher_id } }).catch(() => null);
    } else if (duty.duty_category === 'HOMEROOM') {
      const recipientTeacher = await tx.teacher.findUnique({ where: { user_id: recipient.user_id } });
      if (recipientTeacher) await tx.schoolClass.update({ where: { class_id: Number(duty.duty_key) }, data: { homeroom_teacher_id: recipientTeacher.teacher_id } }).catch(() => null);
    } else if (duty.duty_category === 'EXAM') {
      await tx.exam.update({ where: { exam_id: Number(duty.duty_key) }, data: { created_by: recipient.user_id } }).catch(() => null);
    } else if (duty.duty_category === 'INVIGILATION') {
      const recipientTeacher = await tx.teacher.findUnique({ where: { user_id: recipient.user_id } });
      if (recipientTeacher) await tx.examInvigilator.updateMany({ where: { exam_id: Number(duty.duty_key) }, data: { teacher_id: recipientTeacher.teacher_id } });
    } else if (duty.duty_category === 'PURCHASE') {
      await tx.purchaseRequest.update({ where: { purchase_id: Number(duty.duty_key) }, data: { requested_by: recipient.user_id } }).catch(() => null);
    } else if (duty.duty_category === 'LEAVE') {
      await tx.staffLeaveRequest.update({ where: { leave_id: Number(duty.duty_key) }, data: { user_id: recipient.user_id } }).catch(() => null);
    } else if (duty.duty_category === 'GRIEVANCE') {
      await tx.grievance.update({ where: { grievance_id: Number(duty.duty_key) }, data: { assigned_to: recipient.user_id } }).catch(() => null);
    } else if (duty.duty_category === 'DISCIPLINE') {
      await tx.disciplinaryAction.update({ where: { action_id: Number(duty.duty_key) }, data: { approved_by: recipient.user_id } }).catch(() => null);
    }
    await tx.staffRoleChangeDuty.update({
      where: { duty_id: duty.duty_id },
      data: { reassigned: true, status: 'RELEASED', reassignment_details: { recipient_user_id: recipient.user_id, reassigned_at: new Date().toISOString() } },
    });
  }
}

async function migrateRoleProfile(tx, changeRequest, actorId) {
  const staff = await tx.user.findUnique({ where: { user_id: changeRequest.user_id } });
  if (!staff) throw serviceError(404, 'Staff member not found.');
  const toRole = changeRequest.to_role;
  if (staff.is_active) await assertActivePositionAvailable(tx, toRole, staff.user_id);
  const employeeId = await generateEmployeeId(toRole, new Date(), tx);

  if (toRole === 'DEPARTMENT_HEAD') {
    if (!changeRequest.target_department) throw serviceError(400, 'Target department is required.');
    const department = await requireActiveDepartment(tx, changeRequest.target_department);
    const departmentHead = await tx.departmentHead.upsert({
      where: { user_id: changeRequest.user_id },
      update: { department: department.name, appointment_date: changeRequest.effective_date },
      create: { user_id: changeRequest.user_id, employee_id: employeeId, department: department.name, appointment_date: changeRequest.effective_date },
    });
    await tx.user.update({ where: { user_id: changeRequest.user_id }, data: { role: toRole } });
    await assignDepartmentHead(tx, {
      departmentId: department.department_id,
      deptHeadId: departmentHead.dept_head_id,
      assignedBy: actorId || null,
      replace: false,
    });
  } else if (toRole === 'VP_ACADEMIC') {
    await tx.vPAcademic.upsert({
      where: { user_id: changeRequest.user_id },
      update: { appointment_date: changeRequest.effective_date },
      create: { user_id: changeRequest.user_id, employee_id: employeeId, appointment_date: changeRequest.effective_date },
    });
  } else if (toRole === 'VP_ADMINISTRATION') {
    await tx.vPAdministration.upsert({
      where: { user_id: changeRequest.user_id },
      update: { appointment_date: changeRequest.effective_date },
      create: { user_id: changeRequest.user_id, employee_id: employeeId, appointment_date: changeRequest.effective_date },
    });
  } else if (toRole === 'TEACHER') {
    const existing = await tx.teacher.findUnique({ where: { user_id: changeRequest.user_id } });
    if (!existing) throw serviceError(409, 'A Teacher profile is required before moving back to TEACHER.');
  } else if (['REGISTRAR', 'FINANCIAL_OFFICER', 'NON_ACADEMIC_STAFF'].includes(toRole)) {
    await tx.nonAcademicStaff.upsert({
      where: { user_id: changeRequest.user_id },
      update: { role: toRole, is_active: true },
      create: { user_id: changeRequest.user_id, employee_id: employeeId, role: toRole, is_active: true },
    });
  }

  if (changeRequest.from_role === 'DEPARTMENT_HEAD') {
    const oldDepartment = await tx.departmentHead.findUnique({ where: { user_id: changeRequest.user_id } });
    if (oldDepartment?.department) {
      const department = await tx.department.findUnique({ where: { name: oldDepartment.department } });
      if (department?.head_of_department_id === oldDepartment.dept_head_id) {
        await tx.departmentHeadAssignment.updateMany({
          where: { department_id: department.department_id, status: 'ACTIVE' },
          data: { status: 'ENDED', end_date: new Date() },
        });
        await tx.department.update({ where: { department_id: department.department_id }, data: { head_of_department_id: null } });
      }
      await tx.departmentHead.update({
        where: { user_id: changeRequest.user_id },
        data: { department: null },
      });
    }
  }

  if (toRole !== 'DEPARTMENT_HEAD') {
    await tx.user.update({ where: { user_id: changeRequest.user_id }, data: { role: toRole } });
  }
}

async function approveRoleChange({ req, roleChangeId }) {
  return prisma.$transaction(async (tx) => {
    const change = await tx.staffRoleChangeRequest.findUnique({ where: { role_change_id: Number(roleChangeId) }, include: { duties: true } });
    if (!change) throw serviceError(404, 'Role-change request not found.');
    if (change.status !== 'ACKNOWLEDGED') throw serviceError(409, 'All handover duties must be acknowledged before approval.');
    if (change.status === 'COMPLETED') throw serviceError(409, 'Role change is already completed.');

    await reassignDuties(tx, change);
    await migrateRoleProfile(tx, change, req.user.user_id);
    await tx.staffRoleChangeRequest.update({
      where: { role_change_id: change.role_change_id },
      data: { status: 'COMPLETED', reviewed_by: req.user.user_id, reviewed_at: new Date(), completed_at: new Date() },
    });
    await writeAuditLog({
      client: tx,
      req,
      action: 'STAFF_ROLE_CHANGED',
      targetType: 'StaffRoleChangeRequest',
      targetId: String(change.role_change_id),
      details: { user_id: change.user_id, from_role: change.from_role, to_role: change.to_role, reason: change.reason, effective_date: change.effective_date, qualification_snapshot: change.qualification_snapshot, duty_snapshot: change.duty_snapshot },
    });
    return change;
  }, { isolationLevel: 'Serializable', timeout: 30000 });
}

async function rejectRoleChange({ req, roleChangeId, reason }) {
  if (!reason?.trim()) throw serviceError(400, 'A rejection reason is required.');
  return prisma.$transaction(async (tx) => {
    const change = await tx.staffRoleChangeRequest.findUnique({ where: { role_change_id: Number(roleChangeId) } });
    if (!change) throw serviceError(404, 'Role-change request not found.');
    if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(change.status)) throw serviceError(409, `Role-change request is already ${change.status.toLowerCase()}.`);
    const updated = await tx.staffRoleChangeRequest.update({
      where: { role_change_id: change.role_change_id },
      data: { status: 'REJECTED', reviewed_by: req.user.user_id, reviewed_at: new Date(), rejection_reason: reason.trim() },
    });
    await writeAuditLog({
      client: tx,
      req,
      action: 'STAFF_ROLE_CHANGE_REJECTED',
      targetType: 'StaffRoleChangeRequest',
      targetId: String(change.role_change_id),
      details: { user_id: change.user_id, reason: reason.trim() },
    });
    return updated;
  });
}

async function revokeRoleChangeSessions(userId) {
  await revokeAllSessions(userId);
  await notificationService.dispatchNotification({
    event: 'STAFF_ROLE_CHANGED',
    recipients: [{ userId: Number(userId) }],
    data: { title: 'Your staff role has changed', content: 'Your account permissions and active sessions have been updated.', sendEmail: false, linkPath: '/login' },
    dedupeKey: `staff-role-change-${userId}-${Date.now()}`,
  });
}

module.exports = {
  ALLOWED_TRANSITIONS,
  acknowledgeDuty,
  approveRoleChange,
  assessQualifications,
  createRoleChangeRequest,
  discoverDuties,
  isAllowedTransition,
  rejectRoleChange,
  revokeRoleChangeSessions,
};
