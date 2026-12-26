const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');
const {
  createNotificationsForUsers,
} = require('../../utils/notificationEvents');
const { writeAuditLog } = require('../../utils/auditLog');
const { notifyDecision } = require('../../utils/communicationNotifications');
const { cancelPendingRepeatIfNowPassing } = require('../../services/studentPromotionService');

async function notifyApprovedGradeRecipients(req, metadata) {
  if (metadata.type !== 'GRADE_APPROVAL' || !Number.isInteger(Number(metadata.class_id))) return;
  try {
    const students = await prisma.student.findMany({
      where: { current_class_id: Number(metadata.class_id) },
      select: {
        user_id: true,
        student_parents: {
          select: { parent: { select: { user_id: true } } },
        },
      },
    });
    const userIds = students.flatMap((student) => [
      student.user_id,
      ...student.student_parents.map((relation) => relation.parent?.user_id),
    ]);
    const activeUsers = await prisma.user.findMany({
      where: { user_id: { in: userIds }, is_active: true },
      select: { user_id: true },
    });
    await createNotificationsForUsers(prisma, req.app.get('io'), activeUsers.map((user) => user.user_id), {
      type: 'GRADE',
      title: `Grades posted: ${metadata.class_name || 'Class'} - ${metadata.subject_name || 'Subject'}`,
      content: `${metadata.assessment_type || 'Grade'} results are available.`,
      metadata: {
        kind: 'GRADE_PUBLISHED',
        class_id: metadata.class_id,
        class_subject_id: metadata.class_subject_id,
      },
    });
  } catch (error) {
    logError('Published grade notification delivery failed:', error);
  }
}

// ==================== GRADE APPROVAL MANAGEMENT ====================

function calculateLetterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * Get Grade Approval Submissions for Department Head
 * GET /api/department-head/grade-approvals
 */
async function getGradeApprovalSubmissions(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { status } = req.query; // PENDING, APPROVED, REJECTED, ALL

    // Find all GRADE or ATTENDANCE notifications for this department head
    const notifs = await prisma.notification.findMany({
      where: {
        user_id,
        OR: [
          { type: 'GRADE' },
          { title: { contains: 'Approval' } },
          { content: { contains: 'approval' } }
        ]
      },
      orderBy: { sent_at: 'desc' }
    });

    const submissions = notifs.map(n => {
      const meta = n.metadata || {};
      const subStatus = meta.status || (meta.reviewed_at ? 'APPROVED' : 'PENDING');
      const assessmentType = meta.assessment_type || (meta.type === 'ATTENDANCE_MARKS_APPROVAL' ? 'ATTENDANCE' : 'EXAM/CA');

      return {
        id: n.notification_id,
        notification_id: n.notification_id,
        title: n.title,
        content: n.content,
        submitted_at: n.sent_at,
        class_id: meta.class_id,
        class_name: meta.class_name || (n.title.includes(':') ? n.title.split(':')[1].split('-')[0].trim() : 'Class'),
        subject_name: meta.subject_name || (n.title.includes('-') ? n.title.split('-')[1].trim() : 'Subject'),
        class_subject_id: meta.class_subject_id,
        teacher_id: meta.teacher_id,
        teacher_name: meta.teacher_name || 'Teacher',
        assessment_type: assessmentType,
        student_count: meta.student_count || 0,
        mark_value: meta.mark_value || 100,
        status: subStatus,
        review_comments: meta.review_comments || null,
        reviewed_at: meta.reviewed_at || null,
        reviewed_by: meta.reviewed_by || null
      };
    });

    const filtered = (status && status !== 'ALL')
      ? submissions.filter(s => s.status.toUpperCase() === status.toUpperCase())
      : submissions;

    res.json(filtered);
  } catch (error) {
    logError('Error getting grade approval submissions:', error);
    res.status(500).json({ error: 'Failed to get grade approval submissions' });
  }
}

/**
 * Get Student Scores Roster for a Grade Approval Submission
 * GET /api/department-head/grade-approvals/:id/roster
 */
async function getGradeApprovalRoster(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;

    const notif = await prisma.notification.findFirst({
      where: { notification_id: parseInt(id), user_id }
    });

    if (!notif) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const meta = notif.metadata || {};
    const classSubjectId = meta.class_subject_id;
    const assessmentType = meta.assessment_type || 'TEST';

    let classSubject = null;
    if (classSubjectId) {
      classSubject = await prisma.classSubject.findUnique({
        where: { class_subject_id: parseInt(classSubjectId) },
        include: {
          school_class: true,
          subject: true,
          teacher: { include: { user: true } }
        }
      });
    }

    const classId = classSubject?.class_id || meta.class_id;
    if (!classId) {
      return res.status(400).json({ error: 'Missing class details for this submission' });
    }

    // Get all students enrolled in this class
    const students = await prisma.student.findMany({
      where: { current_class_id: classId },
      include: { user: true },
      orderBy: { user: { full_name: 'asc' } }
    });

    // If ATTENDANCE marks
    if (meta.type === 'ATTENDANCE_MARKS_APPROVAL' || assessmentType === 'ATTENDANCE') {
      const attendanceDate = meta.date ? new Date(meta.date) : new Date();
      const records = await prisma.attendanceRecord.findMany({
        where: { class_id: classId, date: attendanceDate }
      });
      const studentMarks = classSubjectId ? await prisma.studentMark.findMany({
        where: { class_subject_id: parseInt(classSubjectId), type: 'ATTENDANCE' }
      }) : [];

      const roster = students.map(st => {
        const rec = records.find(r => r.student_id === st.student_id);
        const mark = studentMarks.find(m => m.student_id === st.student_id);
        return {
          student_id: st.student_id,
          student_name: st.user.full_name,
          student_number: st.student_number || `ID-${st.student_id}`,
          status: rec?.status || 'PRESENT',
          score: mark ? Number(mark.score) : (rec?.status === 'PRESENT' ? Number(meta.mark_value || 10) : 0),
          letter_grade: mark?.letter_grade || (rec?.status === 'PRESENT' ? 'A' : 'F'),
          remarks: rec?.remarks || ''
        };
      });

      return res.json({
        submission_id: notif.notification_id,
        class_name: classSubject?.school_class?.class_name || meta.class_name,
        subject_name: classSubject?.subject?.subject_name || meta.subject_name,
        teacher_name: classSubject?.teacher?.user?.full_name || meta.teacher_name,
        assessment_type: 'ATTENDANCE',
        date: meta.date,
        mark_value: meta.mark_value || 10,
        status: meta.status || 'PENDING',
        review_comments: meta.review_comments || null,
        roster
      });
    }

    // Otherwise standard StudentMarks
    const marks = classSubjectId ? await prisma.studentMark.findMany({
      where: {
        class_subject_id: parseInt(classSubjectId),
        type: String(assessmentType).toUpperCase()
      }
    }) : [];

    const roster = students.map(st => {
      const m = marks.find(mark => mark.student_id === st.student_id);
      return {
        student_id: st.student_id,
        student_name: st.user.full_name,
        student_number: st.student_number || `ID-${st.student_id}`,
        score: m ? Number(m.score) : null,
        letter_grade: m?.letter_grade || (m ? calculateLetterGrade(Number(m.score)) : '-'),
        remarks: ''
      };
    });

    res.json({
      submission_id: notif.notification_id,
      class_name: classSubject?.school_class?.class_name || meta.class_name,
      subject_name: classSubject?.subject?.subject_name || meta.subject_name,
      teacher_name: classSubject?.teacher?.user?.full_name || meta.teacher_name,
      assessment_type: assessmentType,
      status: meta.status || 'PENDING',
      review_comments: meta.review_comments || null,
      roster
    });
  } catch (error) {
    logError('Error getting grade approval roster:', error);
    res.status(500).json({ error: 'Failed to get grade approval roster' });
  }
}

/**
 * Review (Approve or Reject) a Grade Submission
 * PUT /api/department-head/grade-approvals/:id/review
 */
async function reviewGradeApprovalSubmission(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { id } = req.params;
    const { status, review_comments } = req.body; // status: 'APPROVED' | 'REJECTED'

    if (!['APPROVED', 'REJECTED'].includes(String(status).toUpperCase())) {
      return res.status(400).json({ error: 'Status must be APPROVED or REJECTED' });
    }

    const notif = await prisma.notification.findFirst({
      where: { notification_id: parseInt(id), user_id }
    });

    if (!notif) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const deptHeadUser = await prisma.user.findUnique({
      where: { user_id }
    });

    const meta = notif.metadata || {};
    const newStatus = String(status).toUpperCase();
    const updatedMeta = {
      ...meta,
      status: newStatus,
      review_comments: review_comments || '',
      reviewed_at: new Date().toISOString(),
      reviewed_by: deptHeadUser?.full_name || 'Department Head'
    };

    await prisma.$transaction(async (tx) => {
      const subjectGradeIds = Array.isArray(meta.subject_final_grade_ids)
        ? meta.subject_final_grade_ids.map((value) => Number(value)).filter(Number.isInteger)
        : [];

      if (subjectGradeIds.length) {
        const submitted = await tx.subjectFinalGrade.findMany({
          where: {
            subject_final_grade_id: { in: subjectGradeIds },
            status: 'SUBMITTED',
          },
          select: { subject_final_grade_id: true, student_id: true, academic_year: true },
        });
        if (submitted.length !== subjectGradeIds.length) {
          throw Object.assign(new Error('One or more final-grade records were already reviewed or are no longer submitted.'), { status: 409 });
        }

        const reviewResult = await tx.subjectFinalGrade.updateMany({
          where: {
            subject_final_grade_id: { in: subjectGradeIds },
            status: 'SUBMITTED',
          },
          data: newStatus === 'APPROVED'
            ? {
                status: 'APPROVED',
                approved_by: user_id,
                approved_at: new Date(),
                reviewed_by: user_id,
                reviewed_at: new Date(),
                review_reason: review_comments || null,
              }
            : {
                status: 'REJECTED',
                reviewed_by: user_id,
                reviewed_at: new Date(),
                review_reason: review_comments || 'Returned for revision.',
              },
        });
        if (reviewResult.count !== subjectGradeIds.length) {
          throw Object.assign(new Error('Final-grade records changed during review.'), { status: 409 });
        }
        if (newStatus === 'APPROVED') {
          const correctedStudents = new Map();
          for (const grade of submitted) correctedStudents.set(grade.student_id, grade.academic_year);
          for (const [studentId, academicYear] of correctedStudents) {
            await cancelPendingRepeatIfNowPassing({
              client: tx,
              req,
              studentId,
              academicYear,
              actorId: user_id,
            });
          }
        }
      }

      await tx.notification.update({
        where: { notification_id: parseInt(id) },
        data: {
          is_read: true,
          metadata: updatedMeta,
        },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: newStatus === 'APPROVED'
          ? 'SUBJECT_FINAL_GRADES_APPROVED'
          : 'SUBJECT_FINAL_GRADES_REJECTED',
        targetType: 'ClassSubject',
        targetId: meta.class_subject_id || null,
        details: {
          academic_year: meta.academic_year || null,
          semester: meta.semester || null,
          subject_final_grade_ids: subjectGradeIds,
          review_comments: review_comments || null,
        },
      });
    }, { isolationLevel: 'Serializable' });

    // Notify the teacher
    if (meta.teacher_id) {
      const teacher = await prisma.teacher.findUnique({
        where: { teacher_id: parseInt(meta.teacher_id) },
        include: { user: true }
      });

      if (teacher?.user_id) {
        const isApproved = newStatus === 'APPROVED';
        await notifyDecision({
          recipientId: teacher.user_id,
          actorId: req.user?.user_id,
          event: isApproved ? 'GRADE_APPROVED' : 'GRADE_RETURNED',
          title: isApproved
            ? `Grade Submission Approved: ${meta.class_name || 'Class'} (${meta.subject_name || 'Subject'})`
            : `Grade Submission Returned for Revision: ${meta.class_name || 'Class'} (${meta.subject_name || 'Subject'})`,
          content: isApproved
            ? `Department Head ${deptHeadUser?.full_name || 'Department Head'} has approved your ${meta.assessment_type || 'grade'} submission for ${meta.class_name || 'Class'} - ${meta.subject_name || 'Subject'}.${review_comments ? ` Notes: "${review_comments}"` : ''}`
            : `Department Head ${deptHeadUser?.full_name || 'Department Head'} has requested revisions for your ${meta.assessment_type || 'grade'} submission for ${meta.class_name || 'Class'} - ${meta.subject_name || 'Subject'}.${review_comments ? ` Reason: "${review_comments}"` : ''}`,
          linkPath: '/teacher/grade',
          recordId: notif.notification_id,
        });
      }
    }

    if (newStatus === 'APPROVED') {
      await notifyApprovedGradeRecipients(req, meta);
    }

    res.json({
      message: `Grade submission successfully ${newStatus.toLowerCase()}!`,
      status: newStatus,
      reviewed_at: updatedMeta.reviewed_at
    });
  } catch (error) {
    logError('Error reviewing grade submission:', error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : 'Failed to review grade submission',
    });
  }
}

module.exports = {
  getGradeApprovalSubmissions,
  getGradeApprovalRoster,
  reviewGradeApprovalSubmission,
};
