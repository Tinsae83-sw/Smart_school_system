const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const prisma = require('../config/prisma');
const { averageOf, markToPercentage, toPercentage } = require('../utils/scores');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function makeSerialNumber() {
  return `TR-${new Date().getFullYear()}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

async function buildTranscriptSnapshot(studentId) {
  const student = await prisma.student.findUnique({
    where: { student_id: studentId },
    include: {
      user: { select: { full_name: true, email: true } },
      current_class: { include: { class_subjects: { include: { subject: true } } } },
    },
  });
  if (!student) throw httpError(404, 'Student not found.');

  const classSubjects = student.current_class?.class_subjects || [];
  const subjectIds = classSubjects.map((item) => item.class_subject_id);

  const [studentMarks, examResults, attendance] = await Promise.all([
    prisma.studentMark.findMany({
      where: { student_id: studentId, ...(subjectIds.length ? { class_subject_id: { in: subjectIds } } : {}) },
      include: { class_subject: { include: { subject: true } } },
      orderBy: { graded_at: 'asc' },
    }),
    prisma.examResult.findMany({
      where: {
        student_id: studentId,
        exam: { status: { in: ['APPROVED', 'COMPLETED'] } },
      },
      include: { exam: { include: { class_subject: { include: { subject: true } } } } },
      orderBy: { graded_at: 'asc' },
    }),
    prisma.attendanceRecord.findMany({ where: { student_id: studentId } }),
  ]);

  const missingItems = [];
  const markedSubjectIds = new Set(studentMarks.map((mark) => mark.class_subject_id));
  for (const classSubject of classSubjects) {
    if (!markedSubjectIds.has(classSubject.class_subject_id)) {
      missingItems.push({ type: 'STUDENT_MARK', subject: classSubject.subject?.subject_name || 'Subject' });
    }
  }

  const approvedExamIds = await prisma.exam.findMany({
    where: {
      status: { in: ['APPROVED', 'COMPLETED'] },
      ...(subjectIds.length ? { class_subject_id: { in: subjectIds } } : {}),
    },
    select: { exam_id: true, title: true },
  });
  const resultExamIds = new Set(examResults.map((result) => result.exam_id));
  for (const exam of approvedExamIds) {
    if (!resultExamIds.has(exam.exam_id)) {
      missingItems.push({ type: 'EXAM_RESULT', exam: exam.title });
    }
  }

  const assignmentSubmissions = subjectIds.length
    ? await prisma.submission.findMany({
        where: { student_id: studentId, assignment: { class_subject_id: { in: subjectIds } } },
        include: { grade: true, assignment: { include: { class_subject: { include: { subject: true } } } } },
      })
    : [];
  for (const submission of assignmentSubmissions) {
    if (!submission.grade) {
      missingItems.push({
        type: 'ASSIGNMENT_GRADE',
        subject: submission.assignment?.class_subject?.subject?.subject_name || 'Subject',
        assignment: submission.assignment?.title || 'Assignment',
      });
    }
  }

  // Everything is turned into a percentage first: a midterm of 27 out of 30 and
  // an assignment of 45 out of 50 are both 90%, not 27 and 45.
  const subjectScores = {};
  for (const mark of studentMarks) {
    const name = mark.class_subject?.subject?.subject_name || 'General';
    subjectScores[name] ||= [];
    subjectScores[name].push(markToPercentage(mark));
  }
  for (const result of examResults) {
    const name = result.exam?.class_subject?.subject?.subject_name || 'General';
    subjectScores[name] ||= [];
    subjectScores[name].push(toPercentage(result.score, result.exam?.total_marks));
  }
  for (const submission of assignmentSubmissions) {
    if (!submission.grade) continue;
    const name = submission.assignment?.class_subject?.subject?.subject_name || 'General';
    subjectScores[name] ||= [];
    subjectScores[name].push(toPercentage(submission.grade.score, submission.assignment?.max_score));
  }

  const subjects = Object.entries(subjectScores).flatMap(([subjectName, scores]) => {
    const average = averageOf(scores);
    if (average === null) return [];
    return {
      subject_name: subjectName,
      average_score: Number(average.toFixed(2)),
      letter_grade: average >= 90 ? 'A' : average >= 80 ? 'B' : average >= 70 ? 'C' : average >= 50 ? 'D' : 'F',
      assessments: scores.filter((score) => score !== null).length,
    };
  });
  const present = attendance.filter((record) => record.status === 'PRESENT').length;
  const attendanceRate = attendance.length ? Number(((present / attendance.length) * 100).toFixed(1)) : 0;
  const overallAverage = subjects.length
    ? Number((subjects.reduce((sum, subject) => sum + subject.average_score, 0) / subjects.length).toFixed(2))
    : 0;

  return {
    student: {
      student_id: student.student_id,
      student_number: student.student_number,
      name: student.user.full_name,
      class_name: student.current_class?.class_name || 'Unassigned',
    },
    subjects,
    overall_average: overallAverage,
    attendance_rate: attendanceRate,
    missing_items: missingItems,
    compiled_at: new Date().toISOString(),
  };
}

async function generateOfficialTranscript({ studentId, actorId }) {
  const snapshot = await buildTranscriptSnapshot(studentId);
  const serialNumber = makeSerialNumber();
  const issuedAt = new Date();
  const canonical = JSON.stringify({ serial_number: serialNumber, issued_at: issuedAt.toISOString(), snapshot });
  const contentHash = crypto.createHash('sha256').update(canonical).digest('hex');

  const transcript = await prisma.transcript.create({
    data: {
      student_id: studentId,
      generated_by: actorId,
      issuer_user_id: actorId,
      serial_number: serialNumber,
      issued_at: issuedAt,
      content_hash: contentHash,
      snapshot,
      missing_items: snapshot.missing_items,
      data: snapshot,
    },
  });

  const dir = path.resolve(__dirname, '../../private-documents/transcripts');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const pdfPath = path.join(dir, `${serialNumber}.pdf`);
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(pdfPath, { mode: 0o600 });
    doc.pipe(stream);
    doc.fontSize(20).text('Official Student Transcript', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Serial: ${serialNumber}`);
    doc.text(`Issued: ${issuedAt.toISOString().slice(0, 10)}`);
    doc.text(`Student: ${snapshot.student.name}`);
    doc.text(`Student number: ${snapshot.student.student_number}`);
    doc.text(`Class: ${snapshot.student.class_name}`);
    doc.moveDown();
    doc.text(`Overall average: ${snapshot.overall_average}`);
    doc.text(`Attendance rate: ${snapshot.attendance_rate}%`);
    doc.moveDown();
    doc.text('Subjects');
    for (const subject of snapshot.subjects) {
      doc.text(`${subject.subject_name}: ${subject.average_score} (${subject.letter_grade})`);
    }
    if (snapshot.missing_items.length) {
      doc.moveDown();
      doc.text('Missing or unapproved items');
      for (const item of snapshot.missing_items) doc.text(`- ${item.type}: ${item.subject || item.exam || item.assignment || ''}`);
    }
    doc.moveDown();
    doc.fontSize(9).text(`Content hash: ${contentHash}`);
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
  const pdfUrl = `/private-documents/transcripts/${serialNumber}.pdf`;
  await prisma.transcript.update({ where: { transcript_id: transcript.transcript_id }, data: { pdf_url: pdfUrl } });
  return { ...transcript, pdf_url: pdfUrl, issued_at: issuedAt, snapshot, missing_items: snapshot.missing_items };
}

async function revokeTranscript(transcriptId, reason, actorId) {
  if (!reason || reason.trim().length < 3) throw httpError(400, 'A revocation reason is required.');
  return prisma.transcript.update({
    where: { transcript_id: transcriptId },
    data: { revoked_at: new Date(), revocation_reason: reason.trim(), issuer_user_id: actorId },
  });
}

async function verifyTranscriptBySerial(serialNumber) {
  const transcript = await prisma.transcript.findUnique({
    where: { serial_number: serialNumber },
    select: { serial_number: true, issued_at: true, generated_at: true, revoked_at: true, revocation_reason: true },
  });
  if (!transcript) return null;
  return {
    serial_number: transcript.serial_number,
    issued_at: transcript.issued_at || transcript.generated_at,
    valid: !transcript.revoked_at,
    revoked: Boolean(transcript.revoked_at),
    revocation_reason: transcript.revoked_at ? transcript.revocation_reason : null,
  };
}

module.exports = {
  buildTranscriptSnapshot,
  generateOfficialTranscript,
  revokeTranscript,
  verifyTranscriptBySerial,
};
