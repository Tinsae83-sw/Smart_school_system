const { prisma, logError, getVPAcademicId } = require('./shared');
const { createNotificationsForUsers } = require('../../utils/notificationEvents');

const REQUEST_INCLUDE = {
  teacher: {
    select: {
      teacher_id: true,
      department: true,
      user: { select: { user_id: true, full_name: true, email: true } },
    },
  },
  subject: { select: { subject_id: true, subject_name: true, subject_code: true, department: true } },
  school_class: {
    select: { class_id: true, class_name: true, academic_year: true, grade_level: true, stream: true },
  },
  class_subject: { select: { class_subject_id: true } },
};

async function recordAudit(userId, action, details, req) {
  try {
    await prisma.auditLog.create({
      data: {
        user_id: userId || null,
        action: String(action || 'COURSE_ASSIGNMENT').slice(0, 255),
        ip_address: req?.ip || null,
        details: details === undefined ? {} : details,
      },
    });
  } catch (err) {
    logError('Audit log write warning:', err);
  }
}

/**
 * List teacher-course assignment requests (UC-106)
 * GET /api/vp-academic/course-assignments?status=&academic_year=&search=&page=&limit=
 */
async function listCourseAssignmentRequests(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { status, academic_year, search } = req.query;

    const where = {};
    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(String(status).toUpperCase())) {
      where.status = String(status).toUpperCase();
    }
    if (academic_year) where.academic_year = String(academic_year);
    if (search) {
      const term = String(search).trim();
      where.OR = [
        { teacher: { user: { full_name: { contains: term, mode: 'insensitive' } } } },
        { subject: { subject_name: { contains: term, mode: 'insensitive' } } },
        { school_class: { class_name: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const [requests, total, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      prisma.courseAssignmentRequest.findMany({
        where,
        include: REQUEST_INCLUDE,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.courseAssignmentRequest.count({ where }),
      prisma.courseAssignmentRequest.count({ where: { status: 'PENDING' } }),
      prisma.courseAssignmentRequest.count({ where: { status: 'APPROVED' } }),
      prisma.courseAssignmentRequest.count({ where: { status: 'REJECTED' } }),
    ]);

    return res.json({
      requests,
      counts: { pending: pendingCount, approved: approvedCount, rejected: rejectedCount },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    logError('List course assignment requests error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Approve a pending teacher-course assignment (UC-106)
 * POST /api/vp-academic/course-assignments/:id/approve
 */
async function approveCourseAssignment(req, res) {
  try {
    const requestId = parseInt(req.params.id, 10);
    if (!requestId || Number.isNaN(requestId)) {
      return res.status(400).json({ error: 'Valid request id is required.' });
    }

    const request = await prisma.courseAssignmentRequest.findUnique({
      where: { request_id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!request) {
      return res.status(404).json({ error: 'Assignment request not found.' });
    }
    if (request.status !== 'PENDING') {
      return res.status(409).json({ error: `This request was already ${request.status.toLowerCase()}.` });
    }

    const reviewerId = await getVPAcademicId(req);

    const result = await prisma.$transaction(async (tx) => {
      // Ensure the class-subject offering does not already exist with another teacher.
      const existing = await tx.classSubject.findUnique({
        where: { class_id_subject_id: { class_id: request.class_id, subject_id: request.subject_id } },
      });
      if (existing && existing.teacher_id !== request.teacher_id) {
        const err = new Error('This class already has a different teacher assigned to this subject. Reassign it from class-subject management first.');
        err.statusCode = 409;
        throw err;
      }

      const classSubject = existing
        ? await tx.classSubject.update({
            where: { class_subject_id: existing.class_subject_id },
            data: { teacher_id: request.teacher_id, credit_hour: request.credit_hour },
          })
        : await tx.classSubject.create({
            data: {
              class_id: request.class_id,
              subject_id: request.subject_id,
              teacher_id: request.teacher_id,
              credit_hour: request.credit_hour,
            },
          });

      const updated = await tx.courseAssignmentRequest.update({
        where: { request_id: requestId },
        data: {
          status: 'APPROVED',
          class_subject_id: classSubject.class_subject_id,
          reviewed_by: reviewerId,
          reviewed_at: new Date(),
        },
        include: REQUEST_INCLUDE,
      });
      return { classSubject, updated };
    });

    // UC-99: notify the teacher that the assignment was approved.
    const teacherUserId = request.teacher?.user?.user_id;
    if (teacherUserId) {
      await createNotificationsForUsers(prisma, req.app?.get?.('io'), [teacherUserId], {
        type: 'ASSIGNMENT',
        title: 'Course assignment approved',
        content: `Your assignment to teach ${request.subject?.subject_name || 'a subject'} in ${request.school_class?.class_name || 'a class'} has been approved.`,
        metadata: {
          kind: 'COURSE_ASSIGNMENT_APPROVED',
          request_id: requestId,
          class_subject_id: result.classSubject.class_subject_id,
        },
      });
    }

    await recordAudit(reviewerId, 'COURSE_ASSIGNMENT_APPROVED', {
      request_id: requestId,
      teacher_id: request.teacher_id,
      class_id: request.class_id,
      subject_id: request.subject_id,
      class_subject_id: result.classSubject.class_subject_id,
    }, req);

    return res.json({ message: 'Assignment approved.', request: result.updated });
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json({ error: error.message });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'This class-subject combination already exists.' });
    }
    logError('Approve course assignment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Reject a pending teacher-course assignment (UC-106)
 * POST /api/vp-academic/course-assignments/:id/reject  { reason }
 */
async function rejectCourseAssignment(req, res) {
  try {
    const requestId = parseInt(req.params.id, 10);
    if (!requestId || Number.isNaN(requestId)) {
      return res.status(400).json({ error: 'Valid request id is required.' });
    }

    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'A rejection reason (min 3 characters) is required.' });
    }

    const request = await prisma.courseAssignmentRequest.findUnique({
      where: { request_id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!request) {
      return res.status(404).json({ error: 'Assignment request not found.' });
    }
    if (request.status !== 'PENDING') {
      return res.status(409).json({ error: `This request was already ${request.status.toLowerCase()}.` });
    }

    const reviewerId = await getVPAcademicId(req);

    const updated = await prisma.courseAssignmentRequest.update({
      where: { request_id: requestId },
      data: {
        status: 'REJECTED',
        review_reason: reason.slice(0, 1000),
        reviewed_by: reviewerId,
        reviewed_at: new Date(),
      },
      include: REQUEST_INCLUDE,
    });

    const departmentHeadUserId = request.requested_by;
    const proposedTeacherName = request.teacher?.user?.full_name || 'a teacher';
    const subjectName = request.subject?.subject_name || 'a subject';
    const className = request.school_class?.class_name || 'a class';
    const rejectionReason = reason.slice(0, 200);
    if (Number.isInteger(departmentHeadUserId)) {
      await createNotificationsForUsers(prisma, req.app?.get?.('io'), [departmentHeadUserId], {
        type: 'ASSIGNMENT',
        title: 'Alternative teacher needed / አማራጭ መምህር ያስፈልጋል',
        content: `Your proposed assignment of ${proposedTeacherName} to ${subjectName} in ${className} was rejected. Please propose an alternative for the same slot. Reason: ${rejectionReason}\n\nያቀረቡት የ${proposedTeacherName} ምደባ በ${className} ክፍል ውስጥ ${subjectName}ን እንዲያስተምር ውድቅ ተደርጓል። እባክዎ ለዚሁ ቦታ አማራጭ መምህር ያቅርቡ። ምክንያት፦ ${rejectionReason}`,
        link_url: `/department-head/courses?reassign_request_id=${requestId}`,
        metadata: {
          kind: 'COURSE_ASSIGNMENT_REJECTED',
          request_id: requestId,
        },
      });
    }

    const teacherUserId = request.teacher?.user?.user_id;
    if (teacherUserId) {
      await createNotificationsForUsers(prisma, req.app?.get?.('io'), [teacherUserId], {
        type: 'ASSIGNMENT',
        title: 'Course assignment proposal rejected / የኮርስ ምደባ ሀሳብ ውድቅ ተደርጓል',
        content: `A proposal to assign you to teach ${subjectName} in ${className} was rejected. You were not assigned. Reason: ${rejectionReason}\n\nበ${className} ክፍል ውስጥ ${subjectName}ን እንዲያስተምሩ የቀረበው ምደባ ውድቅ ተደርጓል። እርስዎ አልተመደቡም። ምክንያት፦ ${rejectionReason}`,
        metadata: {
          kind: 'COURSE_ASSIGNMENT_REJECTED',
          request_id: requestId,
        },
      });
    }

    await recordAudit(reviewerId, 'COURSE_ASSIGNMENT_REJECTED', {
      request_id: requestId,
      teacher_id: request.teacher_id,
      reason,
    }, req);

    return res.json({ message: 'Assignment rejected.', request: updated });
  } catch (error) {
    logError('Reject course assignment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  listCourseAssignmentRequests,
  approveCourseAssignment,
  rejectCourseAssignment,
};
