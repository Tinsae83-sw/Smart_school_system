const { prisma, logError, notifyAudience, parsePositiveInt, parseValidDate, normalizeTrimmedString, getPrincipalId } = require('./shared');


// ==================== COMMUNICATION ====================

/**
 * Create School Announcement
 * POST /api/principal/communications/announcements
 */
async function createAnnouncement(req, res) {
  try {
    const { title, content, announcement_type, target_audience, is_urgent, attachment_url, expire_date } = req.body;
    const cleanTitle = normalizeTrimmedString(title);
    const cleanContent = normalizeTrimmedString(content);
    const cleanAudience = normalizeTrimmedString(target_audience || 'ALL').toUpperCase();

    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Title must be between 3 and 200 characters.' });
    }
    if (!cleanContent || cleanContent.length < 5) {
      return res.status(400).json({ error: 'Announcement content must be at least 5 characters.' });
    }
    const validAudiences = ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF'];
    if (!validAudiences.includes(cleanAudience)) {
      return res.status(400).json({ error: `Target audience must be one of: ${validAudiences.join(', ')}.` });
    }

    let parsedExpireDate = null;
    if (expire_date) {
      parsedExpireDate = parseValidDate(expire_date);
      if (!parsedExpireDate) {
        return res.status(400).json({ error: 'Invalid expire_date format.' });
      }
    }

    const principalId = await getPrincipalId(req);
    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: cleanTitle,
        content: cleanContent,
        announcement_type: normalizeTrimmedString(announcement_type || 'GENERAL').toUpperCase(),
        target_audience: cleanAudience,
        created_by: principalId,
        is_urgent: Boolean(is_urgent),
        attachment_url: normalizeTrimmedString(attachment_url) || null,
        status: 'PUBLISHED',
        publish_date: new Date(),
        expire_date: parsedExpireDate
      }
    });

    // Fan out to every user in the target audience, then log to communication log
    const delivery = await notifyAudience(cleanAudience, {
      kind: 'ANNOUNCEMENT',
      title: cleanTitle,
      content: cleanContent,
      refId: announcement.announcement_id,
    }, req.app.get('io'));

    await prisma.communicationLog.create({
      data: {
        communication_type: 'ANNOUNCEMENT',
        title: cleanTitle,
        recipient_count: delivery.delivered,
        sent_by: principalId,
        status: 'SENT',
        details: { target_audience: cleanAudience }
      }
    });

    return res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get School Announcements
 * GET /api/principal/communications/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const announcements = await prisma.schoolAnnouncement.findMany({
      orderBy: { created_at: 'desc' }
    });
    const creatorIds = [...new Set(announcements.map(announcement => announcement.created_by))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorsById = new Map(creators.map(user => [user.user_id, user]));

    // Format announcements for frontend
    const formattedAnnouncements = announcements.map(ann => ({
      announcement_id: ann.announcement_id,
      title: ann.title,
      content: ann.content,
      created_by: creatorsById.get(ann.created_by)?.full_name || 'Unknown',
      created_at: ann.created_at,
      target_audience: ann.target_audience,
      status: ann.status,
      announcement_type: ann.announcement_type,
      is_urgent: ann.is_urgent,
      attachment_url: ann.attachment_url,
      expire_date: ann.expire_date
    }));

    return res.json(formattedAnnouncements);
  } catch (error) {
    logError('Get announcements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Announcement
 * DELETE /api/principal/communications/announcements/:id
 */
async function deleteAnnouncement(req, res) {
  try {
    const announcementId = parsePositiveInt(req.params.id);
    if (!announcementId) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }

    const existing = await prisma.schoolAnnouncement.findUnique({ where: { announcement_id: announcementId } });
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    await prisma.schoolAnnouncement.delete({
      where: { announcement_id: announcementId }
    });

    return res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    logError('Delete announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Send Urgent Alert
 * POST /api/principal/communications/alerts
 */
async function sendUrgentAlert(req, res) {
  try {
    const { alert_type, title, message, severity, target_audience, delivery_method } = req.body;
    const cleanType = normalizeTrimmedString(alert_type).toUpperCase();
    const cleanTitle = normalizeTrimmedString(title);
    const cleanMessage = normalizeTrimmedString(message);
    const cleanSeverity = normalizeTrimmedString(severity || 'HIGH').toUpperCase();
    const cleanAudience = normalizeTrimmedString(target_audience || 'ALL').toUpperCase();
    const cleanMethod = normalizeTrimmedString(delivery_method || 'SMS_EMAIL').toUpperCase();

    const validTypes = ['SCHOOL_CLOSURE', 'SECURITY', 'WEATHER', 'HEALTH', 'GENERAL'];
    if (!cleanType || !validTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Alert type must be one of: ${validTypes.join(', ')}.` });
    }
    if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Alert title must be between 3 and 200 characters.' });
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      return res.status(400).json({ error: 'Alert message must be at least 5 characters.' });
    }
    const validSeverities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    if (!validSeverities.includes(cleanSeverity)) {
      return res.status(400).json({ error: `Severity must be one of: ${validSeverities.join(', ')}.` });
    }
    const validMethods = ['SMS', 'EMAIL', 'SMS_EMAIL', 'IN_APP'];
    if (!validMethods.includes(cleanMethod)) {
      return res.status(400).json({ error: `Delivery method must be one of: ${validMethods.join(', ')}.` });
    }

    const principalId = await getPrincipalId(req);
    const alert = await prisma.urgentAlert.create({
      data: {
        alert_type: cleanType,
        title: cleanTitle,
        message: cleanMessage,
        severity: cleanSeverity,
        created_by: principalId,
        target_audience: cleanAudience,
        delivery_method: cleanMethod,
        status: 'SENT'
      }
    });

    // Fan out to every user in the target audience, then log to communication log
    const delivery = await notifyAudience(cleanAudience, {
      kind: 'URGENT_ALERT',
      title: `[${cleanSeverity}] ${cleanTitle}`,
      content: cleanMessage,
      refId: alert.alert_id,
    }, req.app.get('io'));

    await prisma.communicationLog.create({
      data: {
        communication_type: 'ALERT',
        title: cleanTitle,
        recipient_count: delivery.delivered,
        sent_by: principalId,
        status: 'SENT',
        details: { alert_type: cleanType, severity: cleanSeverity, target_audience: cleanAudience }
      }
    });

    return res.status(201).json(alert);
  } catch (error) {
    logError('Send urgent alert error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Urgent Alerts
 * GET /api/principal/communications/alerts
 */
async function getUrgentAlerts(req, res) {
  try {
    const alerts = await prisma.urgentAlert.findMany({
      orderBy: { sent_at: 'desc' }
    });
    return res.json(alerts);
  } catch (error) {
    logError('Get urgent alerts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Communication Log
 * GET /api/principal/communications/log
 */
async function getCommunicationLog(req, res) {
  try {
    const logs = await prisma.communicationLog.findMany({
      orderBy: { sent_at: 'desc' }
    });
    return res.json(logs);
  } catch (error) {
    logError('Get communication log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  createAnnouncement,
  getAnnouncements,
  deleteAnnouncement,
  sendUrgentAlert,
  getUrgentAlerts,
  getCommunicationLog,
};
