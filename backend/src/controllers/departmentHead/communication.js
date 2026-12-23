const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getDepartmentHeadId } = require('./shared');

// ==================== COMMUNICATION ====================

/**
 * Get Department Meetings
 * GET /api/department-head/meetings
 */
async function getMeetings(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const meetings = await prisma.departmentMeeting.findMany({
      where: { department: deptHead.department },
      include: {
        creator: { select: { full_name: true } },
        meeting_attendees: {
          include: { user: { select: { full_name: true } } }
        },
        meeting_minutes: true
      },
      orderBy: { scheduled_date: 'desc' }
    });

    res.json(meetings);
  } catch (error) {
    logError('Error getting meetings:', error);
    res.status(500).json({ error: 'Failed to get meetings' });
  }
}

/**
 * Create Department Meeting
 * POST /api/department-head/meetings
 */
async function createMeeting(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, description, scheduled_date, scheduled_time, location, attendee_ids } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const meeting = await prisma.departmentMeeting.create({
      data: {
        department: deptHead.department,
        title,
        description,
        scheduled_date: new Date(scheduled_date),
        scheduled_time: new Date(scheduled_time),
        location,
        created_by: user_id
      }
    });

    // Add attendees
    if (attendee_ids && attendee_ids.length > 0) {
      await prisma.meetingAttendee.createMany({
        data: attendee_ids.map(uid => ({
          meeting_id: meeting.meeting_id,
          user_id: parseInt(uid)
        }))
      });
    }

    res.status(201).json({ message: 'Meeting created successfully', meeting });
  } catch (error) {
    logError('Error creating meeting:', error);
    res.status(500).json({ error: 'Failed to create meeting' });
  }
}

/**
 * Send Department Announcement
 * POST /api/department-head/announcements
 */
async function sendAnnouncement(req, res) {
  try {
    const user_id = await getDepartmentHeadId(req);
    const { title, message, target_class_id } = req.body;

    const deptHead = await prisma.departmentHead.findUnique({
      where: { user_id }
    });

    if (!deptHead) {
      return res.status(404).json({ error: 'Department Head not found' });
    }

    const announcement = await prisma.announcement.create({
      data: {
        title,
        message,
        created_by: user_id,
        target_roles: 'TEACHER,STUDENT',
        target_class_id: target_class_id ? parseInt(target_class_id) : null
      }
    });

    res.status(201).json({ message: 'Announcement sent successfully', announcement });
  } catch (error) {
    logError('Error sending announcement:', error);
    res.status(500).json({ error: 'Failed to send announcement' });
  }
}

/**
 * Get School Announcements & Urgent Alerts
 * GET /api/department-head/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const now = new Date();
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expire_date: null }, { expire_date: { gte: now } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expires_at: null }, { expires_at: { gte: now } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const creatorIds = [...new Set([
      ...announcements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...announcements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        content: a.content,
        kind: 'ANNOUNCEMENT',
        announcement_type: a.announcement_type,
        is_urgent: a.is_urgent,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.publish_date || a.created_at
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        kind: 'URGENT_ALERT',
        alert_type: a.alert_type,
        severity: a.severity,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_at: a.sent_at
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}

module.exports = {
  getMeetings,
  createMeeting,
  sendAnnouncement,
  getAnnouncements,
};
