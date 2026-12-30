const prisma = require('../config/prisma');
const { writeAuditLog } = require('../utils/auditLog');
const { emitNewNotification } = require('../utils/notificationEvents');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function search(req, res) {
  const term = String(req.query.q || '').trim();
  if (term.length < 2) return res.status(400).json({ error: 'Search term must be at least 2 characters.' });
  try {
    const [parents, students] = await Promise.all([
      prisma.parent.findMany({
        where: { OR: [
          { user: { full_name: { contains: term, mode: 'insensitive' } } },
          { user: { email: { contains: term, mode: 'insensitive' } } },
        ] },
        take: 20,
        select: { parent_id: true, relationship: true, user: { select: { user_id: true, full_name: true, email: true } } },
      }),
      prisma.student.findMany({
        where: { OR: [
          { user: { full_name: { contains: term, mode: 'insensitive' } } },
          { student_number: { contains: term, mode: 'insensitive' } },
        ] },
        take: 20,
        select: { student_id: true, student_number: true, user: { select: { user_id: true, full_name: true, email: true } } },
      }),
    ]);
    res.json({ parents, students });
  } catch (error) {
    res.status(500).json({ error: 'Unable to search guardianship records.' });
  }
}

async function links(req, res) {
  const studentId = Number(req.params.studentId);
  if (!Number.isInteger(studentId) || studentId <= 0) return res.status(400).json({ error: 'Invalid student ID.' });
  try {
    const rows = await prisma.studentParent.findMany({
      where: { student_id: studentId },
      include: { parent: { include: { user: { select: { user_id: true, full_name: true, email: true } } } } },
      orderBy: { linked_at: 'desc' },
    });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Unable to list guardianship links.' });
  }
}

async function link(req, res) {
  const studentId = Number(req.body.student_id);
  const parentId = Number(req.body.parent_id);
  const isPrimary = Boolean(req.body.is_primary_contact);
  const relationship = String(req.body.relationship || '').trim();
  if (!Number.isInteger(studentId) || !Number.isInteger(parentId) || relationship.length < 2) {
    return res.status(400).json({ error: 'Valid student, parent, and relationship are required.' });
  }
  try {
    const link = await prisma.$transaction(async (tx) => {
      if (isPrimary) {
        await tx.studentParent.updateMany({
          where: { student_id: studentId, is_primary_contact: true },
          data: { is_primary_contact: false },
        });
      }
      const created = await tx.studentParent.upsert({
        where: { student_id_parent_id: { student_id: studentId, parent_id: parentId } },
        update: { relationship, is_primary_contact: isPrimary },
        create: { student_id: studentId, parent_id: parentId, relationship, is_primary_contact: isPrimary },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'GUARDIANSHIP_LINK_UPDATED',
        targetType: 'StudentParent',
        targetId: String(created.student_parent_id),
        details: { student_id: studentId, parent_id: parentId, relationship, is_primary_contact: isPrimary },
      });
      return created;
    });
    res.status(201).json(link);
  } catch (error) {
    res.status(error.code === 'P2002' ? 409 : 500).json({ error: error.code === 'P2002' ? 'A primary contact already exists for this student.' : 'Unable to link guardianship.' });
  }
}

async function unlink(req, res) {
  const linkId = Number(req.params.linkId);
  if (!Number.isInteger(linkId) || linkId <= 0) return res.status(400).json({ error: 'Invalid link ID.' });
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.studentParent.findUnique({ where: { student_parent_id: linkId } });
      if (!existing) throw httpError(404, 'Guardianship link not found.');
      await tx.studentParent.delete({ where: { student_parent_id: linkId } });
      await writeAuditLog({
        client: tx,
        req,
        action: 'GUARDIANSHIP_UNLINKED',
        targetType: 'StudentParent',
        targetId: String(linkId),
        details: { student_id: existing.student_id, parent_id: existing.parent_id },
      });
    });
    res.json({ unlinked: true });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to unlink guardianship.' });
  }
}

async function requests(req, res) {
  const status = String(req.query.status || 'PENDING').toUpperCase();
  try {
    const rows = await prisma.parentChildAssociationRequest.findMany({
      where: ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? { status } : undefined,
      orderBy: { requested_at: 'desc' },
    });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Unable to list association requests.' });
  }
}

async function review(req, res) {
  const requestId = Number(req.params.requestId);
  const action = String(req.params.action || '').toLowerCase();
  const reason = String(req.body?.reason || '').trim();
  if (!Number.isInteger(requestId) || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Invalid request or action.' });
  }
  if (action === 'reject' && reason.length < 3) return res.status(400).json({ error: 'A rejection reason is required.' });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const request = await tx.parentChildAssociationRequest.findUnique({ where: { request_id: requestId } });
      if (!request) throw httpError(404, 'Association request not found.');
      if (request.status !== 'PENDING') throw httpError(409, 'Association request has already been reviewed.');
      if (action === 'approve') {
        const existing = await tx.studentParent.findUnique({
          where: { student_id_parent_id: { student_id: request.student_id, parent_id: request.parent_id } },
        });
        if (existing) throw httpError(409, 'A guardianship link already exists.');
        await tx.studentParent.create({
          data: { student_id: request.student_id, parent_id: request.parent_id, relationship: request.relationship, is_primary_contact: false },
        });
      }
      const updated = await tx.parentChildAssociationRequest.update({
        where: { request_id: requestId },
        data: {
          status: action === 'approve' ? 'APPROVED' : 'REJECTED',
          reviewed_by: req.user.user_id,
          reviewed_at: new Date(),
          rejection_reason: action === 'reject' ? reason : null,
        },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: action === 'approve' ? 'GUARDIANSHIP_REQUEST_APPROVED' : 'GUARDIANSHIP_REQUEST_REJECTED',
        targetType: 'ParentChildAssociationRequest',
        targetId: String(requestId),
        details: { status: updated.status, reason: action === 'reject' ? reason : undefined },
      });
      return updated;
    });

    const parent = await prisma.parent.findUnique({ where: { parent_id: result.parent_id }, select: { user_id: true } });
    if (parent) {
      await prisma.notification.create({
        data: {
          user_id: parent.user_id,
          type: 'SYSTEM',
          title: action === 'approve' ? 'Child association approved' : 'Child association rejected',
          content: action === 'approve' ? 'Your child association request was approved.' : `Your child association request was rejected: ${reason}`,
          metadata: { kind: 'CHILD_ASSOCIATION', request_id: requestId },
          link_url: `/parent/child-association?highlight=${requestId}`,
        },
      });
      emitNewNotification(req.app.get('io'), { user_id: parent.user_id });
    }
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to review association request.' });
  }
}

module.exports = { search, links, link, unlink, requests, review };
