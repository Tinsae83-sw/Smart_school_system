const prisma = require('../config/prisma');
const { notifyAudience } = require('../utils/schoolCommunications');
const { writeAuditLog } = require('../utils/auditLog');

const ROLE_AUDIENCES = [
  'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD',
  'TEACHER', 'STUDENT', 'PARENT', 'PTSA_REPRESENTATIVE', 'SIC_MEMBER',
  'NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER', 'REGISTRAR',
];
const GROUP_AUDIENCES = ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF', 'NON_ACADEMIC_STAFF'];

function cleanText(value, max) {
  const text = String(value || '').trim();
  return text.length <= max ? text : text.slice(0, max);
}

async function createAnnouncement(req, res) {
  const title = cleanText(req.body?.title, 200);
  const content = cleanText(req.body?.content, 5000);
  const audience = String(req.body?.target_audience || 'ALL').trim().toUpperCase();
  const validAudiences = [...GROUP_AUDIENCES, ...ROLE_AUDIENCES];
  if (title.length < 3 || content.length < 5) return res.status(400).json({ error: 'Title and content are required.' });
  if (!validAudiences.includes(audience)) return res.status(400).json({ error: 'Invalid target audience.' });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const announcement = await tx.schoolAnnouncement.create({
        data: {
          title,
          content,
          announcement_type: String(req.body?.announcement_type || 'GENERAL').trim().toUpperCase(),
          target_audience: audience,
          created_by: req.user.user_id,
          status: 'PUBLISHED',
          publish_date: new Date(),
          expire_date: req.body?.expire_date ? new Date(req.body.expire_date) : null,
          is_urgent: Boolean(req.body?.is_urgent),
        },
      });
      const delivery = await notifyAudience(audience, {
        kind: 'ANNOUNCEMENT',
        title,
        content,
        refId: announcement.announcement_id,
      }, req.app.get('io'));
      await tx.communicationLog.create({
        data: {
          communication_type: 'ANNOUNCEMENT',
          title,
          recipient_count: delivery.delivered,
          sent_by: req.user.user_id,
          status: 'SENT',
          details: { target_audience: audience },
        },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'ANNOUNCEMENT_CREATED',
        targetType: 'SchoolAnnouncement',
        targetId: String(announcement.announcement_id),
        details: { target_audience: audience, recipient_count: delivery.delivered },
      });
      return { announcement, delivered: delivery.delivered };
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: 'Unable to create announcement.' });
  }
}

async function createAlert(req, res) {
  const title = cleanText(req.body?.title, 200);
  const message = cleanText(req.body?.message, 5000);
  const audience = String(req.body?.target_audience || 'ALL').trim().toUpperCase();
  const validAudiences = [...GROUP_AUDIENCES, ...ROLE_AUDIENCES];
  if (title.length < 3 || message.length < 5) return res.status(400).json({ error: 'Title and message are required.' });
  if (!validAudiences.includes(audience)) return res.status(400).json({ error: 'Invalid target audience.' });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const alert = await tx.urgentAlert.create({
        data: {
          alert_type: String(req.body?.alert_type || 'GENERAL').trim().toUpperCase(),
          title,
          message,
          severity: String(req.body?.severity || 'HIGH').trim().toUpperCase(),
          created_by: req.user.user_id,
          target_audience: audience,
          delivery_method: String(req.body?.delivery_method || 'IN_APP').trim().toUpperCase(),
          status: 'SENT',
          expires_at: req.body?.expires_at ? new Date(req.body.expires_at) : null,
        },
      });
      const delivery = await notifyAudience(audience, { kind: 'URGENT_ALERT', title, content: message, refId: alert.alert_id }, req.app.get('io'));
      await tx.communicationLog.create({
        data: {
          communication_type: 'ALERT',
          title,
          recipient_count: delivery.delivered,
          sent_by: req.user.user_id,
          status: 'SENT',
          details: { target_audience: audience },
        },
      });
      await writeAuditLog({
        client: tx,
        req,
        action: 'URGENT_ALERT_CREATED',
        targetType: 'UrgentAlert',
        targetId: String(alert.alert_id),
        details: { target_audience: audience, recipient_count: delivery.delivered },
      });
      return { alert, delivered: delivery.delivered };
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: 'Unable to create urgent alert.' });
  }
}

async function history(req, res) {
  try {
    const [announcements, alerts, logs] = await Promise.all([
      prisma.schoolAnnouncement.findMany({ orderBy: { created_at: 'desc' }, take: 100 }),
      prisma.urgentAlert.findMany({ orderBy: { sent_at: 'desc' }, take: 100 }),
      prisma.communicationLog.findMany({ orderBy: { sent_at: 'desc' }, take: 100 }),
    ]);
    res.json({ announcements, alerts, logs });
  } catch (error) {
    res.status(500).json({ error: 'Unable to load communication history.' });
  }
}

async function archiveAnnouncement(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid announcement ID.' });
  try {
    await prisma.$transaction(async (tx) => {
      await tx.schoolAnnouncement.update({ where: { announcement_id: id }, data: { status: 'ARCHIVED' } });
      await writeAuditLog({ client: tx, req, action: 'ANNOUNCEMENT_ARCHIVED', targetType: 'SchoolAnnouncement', targetId: String(id) });
    });
    res.json({ archived: true });
  } catch (error) {
    res.status(500).json({ error: 'Unable to archive announcement.' });
  }
}

async function cancelAlert(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid alert ID.' });
  try {
    await prisma.$transaction(async (tx) => {
      await tx.urgentAlert.update({ where: { alert_id: id }, data: { status: 'CANCELLED' } });
      await writeAuditLog({ client: tx, req, action: 'URGENT_ALERT_CANCELLED', targetType: 'UrgentAlert', targetId: String(id) });
    });
    res.json({ cancelled: true });
  } catch (error) {
    res.status(500).json({ error: 'Unable to cancel urgent alert.' });
  }
}

module.exports = { createAnnouncement, createAlert, history, archiveAnnouncement, cancelAlert };
