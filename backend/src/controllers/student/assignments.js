const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Assignments
 * GET /api/student/assignments
 */
async function getStudentAssignments(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Use raw SQL to avoid Prisma ORM nested-filter timeout on Neon/pg.
    // Single JOIN query is far faster than ORM's multi-round-trip approach.
    const rows = await prisma.$queryRaw`
      SELECT
        a.assignment_id,
        a.title,
        a.description,
        a.due_date,
        a.max_score::float AS max_score,
        a.attachments,
        a.student_id       AS individual_student_id,
        a.allow_resubmission,
        a.resubmission_deadline,
        a.max_resubmissions,
        subj.subject_name,
        sc.class_id,
        -- latest submission for this student
        sub.submission_id,
        sub.file_url,
        sub.submitted_at,
        sub.is_late,
        g.score::float     AS grade_score,
        g.letter_grade,
        g.feedback
      FROM assignments a
      JOIN class_subject cs ON cs.class_subject_id = a.class_subject_id
      JOIN subjects      subj ON subj.subject_id   = cs.subject_id
      JOIN school_classes sc  ON sc.class_id        = cs.class_id
      -- Only the student's latest submission (highest resubmission_number)
      LEFT JOIN LATERAL (
        SELECT s2.submission_id, s2.file_url, s2.submitted_at, s2.is_late, s2.resubmission_number
        FROM   submissions s2
        WHERE  s2.assignment_id = a.assignment_id
          AND  s2.student_id    = ${studentId}
        ORDER BY s2.resubmission_number DESC
        LIMIT 1
      ) sub ON true
      LEFT JOIN grades g ON g.submission_id = sub.submission_id
      WHERE cs.class_id = (
              SELECT current_class_id FROM students WHERE student_id = ${studentId}
            )
        AND (a.student_id IS NULL OR a.student_id = ${studentId})
      ORDER BY a.due_date DESC
    `;

    const now = new Date();
    const formattedAssignments = rows.map(row => {
      let status = 'OPEN';
      if (row.submission_id) {
        status = row.grade_score !== null ? 'GRADED' : 'SUBMITTED';
      } else if (now > new Date(row.due_date)) {
        status = 'OVERDUE';
      }

      return {
        assignment_id:        row.assignment_id,
        title:                row.title,
        description:          row.description,
        due_date:             row.due_date,
        max_score:            row.max_score,
        attachments:          row.attachments ?? [],
        subject:              row.subject_name,
        class_id:             row.class_id,
        is_individual:        row.individual_student_id !== null,
        allow_resubmission:   row.allow_resubmission,
        resubmission_deadline:row.resubmission_deadline,
        max_resubmissions:    row.max_resubmissions,
        status,
        submission: row.submission_id ? {
          submission_id: row.submission_id,
          file_url:      row.file_url,
          submitted_at:  row.submitted_at,
          is_late:       row.is_late,
          score:         row.grade_score,
          grade:         row.letter_grade,
          feedback:      row.feedback
        } : null
      };
    });

    res.json(formattedAssignments);
  } catch (error) {
    logError('Error fetching student assignments:', error);
    res.status(500).json({ error: 'Failed to fetch assignments' });
  }
}


/**
 * Submit Assignment
 * POST /api/student/assignments/:assignmentId/submit
 */
async function submitAssignment(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { assignmentId } = req.params;
    const { file_name, file_size, file_type } = req.body;
    const uploadedFile = req.file;

    const assignment = await prisma.assignment.findUnique({
      where: { assignment_id: parseInt(assignmentId) },
      include: {
        class_subject: true
      }
    });

    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    if (student.current_class_id !== assignment.class_subject.class_id) {
      return res.status(403).json({ error: 'Access denied to this assignment' });
    }

    if (assignment.student_id && assignment.student_id !== studentId) {
      return res.status(403).json({ error: 'Access denied: this assignment is designated for another student' });
    }

    const now = new Date();
    const dueDate = new Date(assignment.due_date);
    const isLate = now > dueDate;

    const existingSubmission = await prisma.submission.findFirst({
      where: {
        assignment_id: parseInt(assignmentId),
        student_id: studentId
      },
      orderBy: { resubmission_number: 'desc' }
    });

    let resubmissionNumber = 0;
    if (existingSubmission) {
      if (!assignment.allow_resubmission) {
        return res.status(400).json({ error: 'Resubmission not allowed for this assignment' });
      }
      if (assignment.resubmission_deadline && now > new Date(assignment.resubmission_deadline)) {
        return res.status(400).json({ error: 'Resubmission deadline has passed' });
      }
      if (existingSubmission.resubmission_number >= assignment.max_resubmissions) {
        return res.status(400).json({ error: 'Maximum resubmissions reached' });
      }
      resubmissionNumber = existingSubmission.resubmission_number + 1;
    }

    const safeName = (file_name || uploadedFile?.originalname || 'submission').replace(/[^\w.\- ]/g, '_');
    const fileUrl = uploadedFile
      ? `/uploads/assignments/${uploadedFile.filename}`
      : `/uploads/assignments/${studentId}_${assignmentId}_${Date.now()}_${safeName}`;

    const submission = await prisma.submission.create({
      data: {
        assignment_id: parseInt(assignmentId),
        student_id: studentId,
        file_url: fileUrl,
        is_late: isLate,
        resubmission_number: resubmissionNumber,
        parent_submission_id: existingSubmission?.submission_id || null
      },
      include: {
        grade: true
      }
    });

    res.status(201).json({
      submission_id: submission.submission_id,
      file_url: submission.file_url,
      submitted_at: submission.submitted_at,
      is_late: submission.is_late
    });
  } catch (error) {
    logError('Error submitting assignment:', error);
    res.status(500).json({ error: 'Failed to submit assignment' });
  }
}

module.exports = {
  getStudentAssignments,
  submitAssignment,
};
