const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function clearanceForStudent(tx, studentId) {
  const student = await tx.student.findUnique({
    where: { student_id: studentId },
    include: {
      user: { select: { user_id: true, full_name: true } },
      current_class: {
        select: {
          class_id: true,
          class_name: true,
          class_subjects: {
            select: { class_subject_id: true, subject: { select: { subject_name: true } }, exams: { select: { exam_id: true, status: true } } },
          },
        },
      },
    },
  });
  if (!student) throw httpError(404, 'Student not found.');

  const blockers = [];
  const unpaid = await tx.payment.findMany({
    where: { student_id: studentId, status: { in: ['PENDING', 'FAILED'] } },
    select: { payment_id: true, amount: true, status: true },
  });
  if (unpaid.length) {
    blockers.push({ code: 'UNPAID_FEES', message: `${unpaid.length} unpaid or failed payment record(s)`, count: unpaid.length });
  }

  const now = new Date();
  const disciplinary = await tx.disciplinaryAction.findMany({
    where: {
      student_id: studentId,
      status: { in: ['APPROVED', 'ACTIVE'] },
      OR: [{ end_date: null }, { end_date: { gte: now } }],
    },
    select: { action_id: true, action_type: true, reason: true, status: true },
  });
  if (disciplinary.length) {
    blockers.push({ code: 'DISCIPLINARY_HOLD', message: `${disciplinary.length} active disciplinary hold(s)`, count: disciplinary.length });
  }

  const classSubjects = student.current_class?.class_subjects || [];
  const subjectIds = classSubjects.map((item) => item.class_subject_id);
  if (subjectIds.length) {
    const studentMarks = await tx.studentMark.findMany({
      where: { student_id: studentId, class_subject_id: { in: subjectIds } },
      select: { class_subject_id: true },
    });
    const markedIds = new Set(studentMarks.map((mark) => mark.class_subject_id));
    const missingMarks = classSubjects.filter((item) => !markedIds.has(item.class_subject_id));
    if (missingMarks.length) {
      blockers.push({
        code: 'INCOMPLETE_GRADES',
        message: `${missingMarks.length} subject(s) have incomplete grades`,
        subjects: missingMarks.map((item) => item.subject.subject_name),
      });
    }

    const submissions = await tx.submission.findMany({
      where: {
        student_id: studentId,
        assignment: { class_subject_id: { in: subjectIds } },
      },
      select: { submission_id: true, grade: { select: { grade_id: true } } },
    });
    const ungradedSubmissions = submissions.filter((submission) => !submission.grade);
    if (ungradedSubmissions.length) {
      blockers.push({
        code: 'INCOMPLETE_GRADES',
        message: `${ungradedSubmissions.length} submitted assignment(s) lack grades`,
        count: ungradedSubmissions.length,
      });
    }

    const approvedExams = classSubjects.flatMap((item) =>
      item.exams.filter((exam) => ['APPROVED', 'COMPLETED'].includes(exam.status))
        .map((exam) => exam.exam_id)
    );
    if (approvedExams.length) {
      const examResults = await tx.examResult.findMany({
        where: { student_id: studentId, exam_id: { in: approvedExams } },
        select: { exam_id: true },
      });
      const resultIds = new Set(examResults.map((result) => result.exam_id));
      const missingExamIds = approvedExams.filter((examId) => !resultIds.has(examId));
      if (missingExamIds.length) {
        blockers.push({
          code: 'INCOMPLETE_GRADES',
          message: `${missingExamIds.length} approved/completed exam(s) lack results`,
          count: missingExamIds.length,
        });
      }
    }
  }

  return { student, blockers };
}

async function generateCertificatePdf(student, transfer) {
  const dir = path.resolve(__dirname, '../../private-documents/transfers');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const fileName = `${transfer.certificate_number}.pdf`;
  const filePath = path.join(dir, fileName);
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath, { mode: 0o600 });
    doc.pipe(stream);
    doc.fontSize(20).text('Student Transfer Certificate', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Certificate number: ${transfer.certificate_number}`);
    doc.text(`Student: ${student.user.full_name}`);
    doc.text(`Student number: ${student.student_number || 'Not issued'}`);
    doc.text(`From class: ${transfer.from_class_name || 'Unassigned'}`);
    doc.text(`Destination school: ${transfer.to_school || 'Outside school'}`);
    doc.text(`Transfer date: ${transfer.transfer_date.toISOString().slice(0, 10)}`);
    doc.text(`Reason: ${transfer.reason}`);
    if (transfer.override_reason) doc.text(`Principal override reason: ${transfer.override_reason}`);
    doc.moveDown();
    doc.text('Issued by: Registrar');
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
  return `/private-documents/transfers/${fileName}`;
}

async function transferOutOfSchool(tx, {
  studentId,
  toSchool,
  reason,
  transferDate,
  overrideRequested,
  overrideReason,
  actor,
}) {
  if (await tx.studentTransfer.findFirst({ where: { student_id: studentId, status: 'COMPLETED' } })) {
    throw httpError(409, 'This student has already been transferred out of school.');
  }

  const clearance = await clearanceForStudent(tx, studentId);
  if (clearance.blockers.length && !overrideRequested) {
    const error = httpError(409, 'Student clearance has blockers.');
    error.blockers = clearance.blockers;
    throw error;
  }
  if (overrideRequested) {
    if (!actor || actor.role !== 'PRINCIPAL') throw httpError(403, 'Only the Principal can approve a clearance override.');
    if (!overrideReason || overrideReason.trim().length < 3) throw httpError(400, 'A Principal override reason is required.');
  }

  const certificateNumber = `TRF-${new Date(transferDate).getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

  await tx.studentEnrollmentHistory.updateMany({
    where: { student_id: studentId, status: 'ACTIVE' },
    data: { status: 'ENDED', reason: 'Transferred out of school', end_date: new Date(transferDate), created_by: actor?.user_id || null },
  });
  await tx.student.update({
    where: { student_id: studentId },
    data: { current_class_id: null },
  });
  await tx.user.update({
    where: { user_id: clearance.student.user_id },
    data: { is_active: false },
  });

  const transfer = await tx.studentTransfer.create({
    data: {
      student_id: studentId,
      certificate_number: certificateNumber,
      from_class_id: clearance.student.current_class?.class_id || null,
      to_school: toSchool || null,
      reason: reason.trim(),
      transfer_date: new Date(transferDate),
      status: 'COMPLETED',
      override_requested: Boolean(overrideRequested),
      override_reason: overrideRequested ? overrideReason.trim() : null,
      override_approved_by: overrideRequested ? actor.user_id : null,
      override_approved_at: overrideRequested ? new Date() : null,
      created_by: actor?.user_id || null,
    },
  });
  const pdfUrl = await generateCertificatePdf(clearance.student, {
    certificate_number: transfer.certificate_number,
    to_school: transfer.to_school,
    transfer_date: transfer.transfer_date,
    reason: transfer.reason,
    override_reason: transfer.override_reason,
    from_class_name: clearance.student.current_class?.class_name,
  });
  await tx.studentTransfer.update({ where: { transfer_id: transfer.transfer_id }, data: { pdf_url: pdfUrl } });
  return { ...transfer, pdf_url: pdfUrl, from_class_name: clearance.student.current_class?.class_name };
}

module.exports = {
  clearanceForStudent,
  generateCertificatePdf,
  transferOutOfSchool,
};
