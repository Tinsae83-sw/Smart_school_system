const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { writeAuditLog } = require('../../utils/auditLog');
const roleChangeService = require('../../services/staffRoleChangeService');
const {
  acknowledgeDuty,
  createRoleChangeRequest,
  rejectRoleChange,
  revokeRoleChangeSessions,
} = roleChangeService;

const privateDocsDir = process.env.PRIVATE_DOCUMENTS_DIR
  ? path.resolve(process.env.PRIVATE_DOCUMENTS_DIR)
  : path.resolve(__dirname, '../../../private-documents');
fs.mkdirSync(privateDocsDir, { recursive: true, mode: 0o700 });

async function uploadQualification(req, res) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) return res.status(400).json({ error: 'Valid staff user ID is required.' });
    const staff = await prisma.user.findUnique({ where: { user_id: userId }, select: { user_id: true } });
    if (!staff) return res.status(404).json({ error: 'Staff member not found.' });
    if (!req.file) return res.status(400).json({ error: 'A qualification document is required.' });

    const allowedMime = new Set(['application/pdf', 'image/jpeg', 'image/png']);
    const allowedExt = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!allowedMime.has(req.file.mimetype) || !allowedExt.has(ext)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Only PDF, JPG and PNG qualification documents are allowed.' });
    }
    if (req.file.size > 15 * 1024 * 1024) {
      fs.unlink(req.file.path, () => {});
      return res.status(413).json({ error: 'Qualification document must be 15 MB or smaller.' });
    }

    const evidenceDir = path.join(privateDocsDir, 'staff-qualifications');
    fs.mkdirSync(evidenceDir, { recursive: true, mode: 0o700 });
    const storageName = `qualification-${userId}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const destination = path.join(evidenceDir, storageName);
    fs.renameSync(req.file.path, destination);

    const title = String(req.body.title || '').trim();
    if (!title) {
      fs.unlink(destination, () => {});
      return res.status(400).json({ error: 'Qualification title is required.' });
    }

    const evidence = await prisma.$transaction(async (tx) => {
      const current = await tx.staffQualificationEvidence.findMany({
        where: { user_id: userId, is_current: true },
        select: { evidence_id: true },
      });
      const created = await tx.staffQualificationEvidence.create({
        data: {
          user_id: userId,
          document_type: String(req.body.document_type || 'QUALIFICATION').trim().slice(0, 50),
          title: title.slice(0, 200),
          field_of_study: req.body.field_of_study ? String(req.body.field_of_study).trim().slice(0, 150) : null,
          institution: req.body.institution ? String(req.body.institution).trim().slice(0, 200) : null,
          award_year: req.body.award_year ? Number(req.body.award_year) : null,
          storage_key: path.relative(privateDocsDir, destination).replace(/\\/g, '/'),
          file_name: req.file.originalname,
          mime_type: req.file.mimetype,
          file_size: req.file.size,
          notes: req.body.notes ? String(req.body.notes).trim().slice(0, 2000) : null,
          verification_status: 'PENDING',
        },
      });
      if (current.length) {
        await tx.staffQualificationEvidence.updateMany({
          where: { evidence_id: { in: current.map((item) => item.evidence_id) } },
          data: { is_current: false, replaced_by: created.evidence_id, replaced_at: new Date() },
        });
      }
      await writeAuditLog({
        client: tx,
        req,
        action: 'STAFF_QUALIFICATION_UPLOADED',
        targetType: 'StaffQualificationEvidence',
        targetId: String(created.evidence_id),
        details: { user_id: userId, document_type: created.document_type, title: created.title },
      });
      return created;
    });
    return res.status(201).json({ success: true, data: evidence });
  } catch (error) {
    logError('Upload staff qualification error:', error);
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to upload qualification document.' });
  }
}

async function listQualifications(req, res) {
  try {
    const userId = Number(req.params.id);
    const role = req.user.role;
    if (role !== 'PRINCIPAL' && req.user.user_id !== userId) return res.status(403).json({ error: 'Forbidden.' });
    const records = await prisma.staffQualificationEvidence.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      include: { verifier: { select: { full_name: true } } },
    });
    return res.json({
      success: true,
      data: records.map((record) => ({
        evidence_id: record.evidence_id,
        document_type: record.document_type,
        title: record.title,
        field_of_study: record.field_of_study,
        institution: record.institution,
        award_year: record.award_year,
        file_name: record.file_name,
        mime_type: record.mime_type,
        file_size: record.file_size,
        verification_status: record.verification_status,
        verified_by: record.verifier?.full_name || null,
        verified_at: record.verified_at,
        rejection_reason: record.rejection_reason,
        notes: record.notes,
        is_current: record.is_current,
        created_at: record.created_at,
      })),
    });
  } catch (error) {
    logError('List staff qualifications error:', error);
    return res.status(500).json({ error: 'Unable to list qualification documents.' });
  }
}

async function verifyQualification(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') return res.status(403).json({ error: 'Only the Principal can verify qualification documents.' });
    const evidenceId = Number(req.params.evidenceId);
    const status = String(req.body.status || '').toUpperCase();
    if (!['VERIFIED', 'REJECTED'].includes(status)) return res.status(400).json({ error: 'Status must be VERIFIED or REJECTED.' });
    if (status === 'REJECTED' && !String(req.body.reason || '').trim()) return res.status(400).json({ error: 'A rejection reason is required.' });

    const record = await prisma.$transaction(async (tx) => {
      const evidence = await tx.staffQualificationEvidence.findUnique({ where: { evidence_id: evidenceId } });
      if (!evidence) throw Object.assign(new Error('Qualification document not found.'), { status: 404 });
      const updated = await tx.staffQualificationEvidence.update({
        where: { evidence_id: evidenceId },
        data: {
          verification_status: status,
          verified_by: req.user.user_id,
          verified_at: new Date(),
          rejection_reason: status === 'REJECTED' ? String(req.body.reason).trim() : null,
          notes: req.body.notes ? String(req.body.notes).trim().slice(0, 2000) : evidence.notes,
        },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: `STAFF_QUALIFICATION_${status}`,
        targetType: 'StaffQualificationEvidence',
        targetId: String(evidenceId),
        details: { user_id: evidence.user_id, status, reason: status === 'REJECTED' ? String(req.body.reason).trim() : null },
      });
      return updated;
    });
    return res.json({ success: true, data: record });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Verify staff qualification error:', error);
    return res.status(500).json({ error: 'Unable to verify qualification document.' });
  }
}

async function downloadQualification(req, res) {
  try {
    const evidenceId = Number(req.params.evidenceId);
    const evidence = await prisma.staffQualificationEvidence.findUnique({ where: { evidence_id: evidenceId } });
    if (!evidence) return res.status(404).json({ error: 'Qualification document not found.' });
    if (req.user.role !== 'PRINCIPAL' && req.user.user_id !== evidence.user_id) return res.status(403).json({ error: 'Forbidden.' });
    const filePath = path.resolve(privateDocsDir, evidence.storage_key);
    if (!filePath.startsWith(path.resolve(privateDocsDir) + path.sep)) return res.status(403).json({ error: 'Forbidden.' });
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Qualification document file not found.' });
    res.setHeader('Content-Type', evidence.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${evidence.file_name.replace(/"/g, '')}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    logError('Download staff qualification error:', error);
    return res.status(500).json({ error: 'Unable to download qualification document.' });
  }
}

async function requestRoleChange(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') return res.status(403).json({ error: 'Only the Principal can request staff role changes.' });
    const change = await createRoleChangeRequest({
      req,
      userId: req.params.id,
      toRole: req.body.to_role,
      reason: req.body.reason,
      effectiveDate: req.body.effective_date,
      handoverNotes: req.body.handover_notes,
      exceptionReason: req.body.exception_reason,
      targetDepartment: req.body.target_department,
      dutyRecipients: req.body.duty_recipients,
    });
    return res.status(201).json({ success: true, data: change });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, ...(error.details ? { details: error.details } : {}) });
    logError('Request staff role change error:', error);
    return res.status(500).json({ error: 'Unable to request staff role change.' });
  }
}

async function acknowledgeRoleDuty(req, res) {
  try {
    const result = await acknowledgeDuty({
      req,
      roleChangeId: req.params.id,
      dutyId: req.params.dutyId,
      acknowledgement: req.body.acknowledgement,
    });
    return res.json({ success: true, data: result });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Acknowledge staff role duty error:', error);
    return res.status(500).json({ error: 'Unable to acknowledge handover duty.' });
  }
}

async function approveRoleChange(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') return res.status(403).json({ error: 'Only the Principal can approve staff role changes.' });
    const change = await roleChangeService.approveRoleChange({ req, roleChangeId: req.params.id });
    await revokeRoleChangeSessions(change.user_id);
    req.app.get('io')?.to(`user_${change.user_id}`).disconnectSockets(true);
    return res.json({ success: true, data: change });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Approve staff role change error:', error);
    return res.status(500).json({ error: 'Unable to approve staff role change.' });
  }
}

async function rejectRoleChangeRequest(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') return res.status(403).json({ error: 'Only the Principal can reject staff role changes.' });
    const change = await rejectRoleChange({ req, roleChangeId: req.params.id, reason: req.body.reason });
    return res.json({ success: true, data: change });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logError('Reject staff role change error:', error);
    return res.status(500).json({ error: 'Unable to reject staff role change.' });
  }
}

async function listRoleChanges(req, res) {
  try {
    if (req.user.role !== 'PRINCIPAL') return res.status(403).json({ error: 'Forbidden.' });
    const records = await prisma.staffRoleChangeRequest.findMany({
      include: {
        staff: { select: { user_id: true, full_name: true, email: true, role: true } },
        requester: { select: { full_name: true } },
        reviewer: { select: { full_name: true } },
        duties: { include: { recipient: { select: { user_id: true, full_name: true, role: true } } } },
      },
      orderBy: { submitted_at: 'desc' },
      take: 200,
    });
    return res.json({ success: true, data: records });
  } catch (error) {
    logError('List staff role changes error:', error);
    return res.status(500).json({ error: 'Unable to list staff role changes.' });
  }
}

async function getStaffIdCard(req, res) {
    try {
      const userId = Number(req.params.id);
      const staff = await prisma.user.findUnique({
        where: { user_id: userId },
        include: {
          vp_academic: true,
          vp_administration: true,
          department_head: true,
          teacher: true,
          non_academic_staff: true,
        },
      });
      if (!staff) return res.status(404).json({ error: 'Staff member not found.' });
      if (!staff.is_active) return res.status(409).json({ error: 'Staff ID cards are available only for active accounts.' });
      const cardRoles = ['VP_ACADEMIC', 'VP_ADMINISTRATION', 'FINANCIAL_OFFICER', 'DEPARTMENT_HEAD', 'REGISTRAR'];
      if (!cardRoles.includes(staff.role)) return res.status(403).json({ error: 'This role does not have a staff ID card.' });
      const profile = staff.vp_academic || staff.vp_administration || staff.department_head || staff.teacher || staff.non_academic_staff;
      return res.json({
        success: true,
        data: {
          staff: {
            user_id: staff.user_id,
            name: staff.full_name,
            employee_id: profile?.employee_id || null,
            role: staff.role,
            department: staff.department_head?.department || staff.non_academic_staff?.department || null,
            phone: staff.phone_number,
            photo_url: staff.profile_picture_url,
          },
        },
      });
    } catch (error) {
      logError('Get staff ID card error:', error);
      return res.status(500).json({ error: 'Unable to load staff ID card.' });
    }
}

module.exports = {
  acknowledgeRoleDuty,
  approveRoleChange,
  downloadQualification,
  getStaffIdCard,
  listQualifications,
  listRoleChanges,
  requestRoleChange,
  rejectRoleChangeRequest,
  uploadQualification,
  verifyQualification,
};
