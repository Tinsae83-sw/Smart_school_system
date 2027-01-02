const { prisma, logError, notifyAudience, normalizeTrimmedString, getVPAcademicId } = require('./shared');
const { emitNewNotifications } = require('../../utils/notificationEvents');


// ==================== PARENT-TEACHER COMMUNICATION ====================

/**
 * View Parent Feedback
 * GET /api/vp-academic/parent-feedback
 */
async function getParentFeedback(req, res) {
  try {
    const parentSurveys = await prisma.parentSurveyResponse.findMany({
      include: {
        parent: {
          include: {
            user: true
          }
        }
      }
    });

    return res.json(parentSurveys);
  } catch (error) {
    logError('Get parent feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Schedule Parent-Teacher Conferences
 * POST /api/vp-academic/conferences
 */
async function scheduleConference(req, res) {
  try {
    const { title, description, scheduled_date, scheduled_time, location } = req.body;

    const meeting = await prisma.departmentMeeting.create({
      data: {
        department: 'ALL',
        title,
        description,
        scheduled_date: new Date(scheduled_date),
        scheduled_time,
        location,
        created_by: await getVPAcademicId(req),
        status: 'SCHEDULED'
      }
    });

    return res.json(meeting);
  } catch (error) {
    logError('Schedule conference error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Send Academic Alerts to Parents
 * POST /api/vp-academic/parent-alerts
 */
async function sendParentAlert(req, res) {
  try {
    const { title, message, student_id, student_ids, alert_type, target_audience } = req.body;

    const cleanTitle = normalizeTrimmedString(title);
    const cleanMessage = normalizeTrimmedString(message);
    if (!cleanTitle || cleanTitle.length < 3) {
      return res.status(400).json({ error: 'Alert title must be at least 3 characters.' });
    }
    if (!cleanMessage || cleanMessage.length < 3) {
      return res.status(400).json({ error: 'Alert message must be at least 3 characters.' });
    }

    // Resolve target student IDs (single student_id or array)
    let targetStudentIds = [];
    if (Array.isArray(student_ids)) {
      targetStudentIds = student_ids.map((id) => parseInt(id)).filter((id) => !isNaN(id));
    } else if (student_id) {
      const parsed = parseInt(student_id);
      if (!isNaN(parsed)) targetStudentIds = [parsed];
    }

    let delivered = 0;
    if (targetStudentIds.length > 0) {
      // Notify the parents linked to the target students
      const links = await prisma.studentParent.findMany({
        where: { student_id: { in: targetStudentIds } },
        include: { parent: { select: { user_id: true } } }
      });
      const parentUserIds = [...new Set(links.map((l) => l.parent?.user_id).filter(Boolean))];
      if (parentUserIds.length > 0) {
        await prisma.notification.createMany({
          data: parentUserIds.map((user_id) => ({
            user_id,
            type: 'SYSTEM',
            title: cleanTitle,
            content: cleanMessage.slice(0, 500),
            is_read: false,
            is_sent: false,
            metadata: { kind: 'ALERT', alert_type: alert_type || 'ACADEMIC', student_ids: targetStudentIds },
            link_url: '/parent/notifications',
          }))
        });
        emitNewNotifications(req.app.get('io'), parentUserIds);
        delivered = parentUserIds.length;
      }
    } else {
      // No specific students — broadcast to the requested audience (default PARENTS)
      const audience = target_audience || 'PARENTS';
      const result = await notifyAudience(audience, {
        kind: 'ALERT',
        title: cleanTitle,
        content: cleanMessage,
        refId: null
      }, req.app.get('io'));
      delivered = result.delivered;
    }

    if (delivered === 0) {
      return res.status(400).json({ error: 'No recipients found for this alert.' });
    }

    return res.json({ message: 'Parent alerts sent successfully', delivered });
  } catch (error) {
    logError('Send parent alert error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


// ==================== COMMUNICATION & ANNOUNCEMENTS ====================

/**
 * Post Academic Announcements
 * POST /api/vp-academic/announcements
 */
async function createAnnouncement(req, res) {
  try {
    const { title, content, message, target_audience, target_roles, is_urgent } = req.body;
    const cleanTitle = normalizeTrimmedString(title);
    const cleanContent = normalizeTrimmedString(content || message);
    const cleanAudience = normalizeTrimmedString(target_audience || target_roles || 'ALL').toUpperCase();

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

    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: cleanTitle,
        content: cleanContent,
        announcement_type: 'ACADEMIC',
        target_audience: cleanAudience,
        created_by: await getVPAcademicId(req),
        status: 'PUBLISHED',
        publish_date: new Date(),
        is_urgent: Boolean(is_urgent)
      }
    });

    await notifyAudience(cleanAudience, {
      kind: 'ANNOUNCEMENT',
      title: cleanTitle,
      content: cleanContent,
      refId: announcement.announcement_id,
    }, req.app.get('io'));

    return res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Academic Announcements
 * GET /api/vp-academic/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const [schoolAnnouncements, legacy] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { created_at: 'desc' },
        take: 50
      }),
      prisma.announcement.findMany({
        where: { is_active: true },
        orderBy: { published_at: 'desc' },
        take: 20
      })
    ]);

    const creatorIds = [...new Set(schoolAnnouncements.map(a => a.created_by).filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...schoolAnnouncements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        content: a.content,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        status: a.status,
        is_urgent: a.is_urgent,
        created_at: a.publish_date || a.created_at,
        source: 'SCHOOL'
      })),
      ...legacy.map(a => ({
        announcement_id: `legacy-${a.announcement_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'GENERAL',
        target_audience: a.target_roles,
        created_by: 'Academic Office',
        created_at: a.published_at,
        source: 'ACADEMIC'
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    return res.json(items);
  } catch (error) {
    logError('Get announcements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getParentFeedback,
  scheduleConference,
  sendParentAlert,
  createAnnouncement,
  getAnnouncements,
};
