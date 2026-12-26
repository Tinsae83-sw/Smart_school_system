const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { getStudentId } = require('./shared');


/**
 * Get Student Announcements
 * GET /api/student/announcements
 */
async function getStudentAnnouncements(req, res) {
  try {
    const studentId = await getStudentId(req);

    // Get student's current class
    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { current_class_id: true }
    });

    // Get announcements for student's class or general announcements
    const now = new Date();
    const [announcements, schoolAnnouncements, alerts] = await Promise.all([
      prisma.announcement.findMany({
        where: {
          OR: [
            { target_class_id: student?.current_class_id },
            { target_class_id: null }
          ],
          is_active: true,
          published_at: { lte: now }
        },
        orderBy: { published_at: 'desc' },
        take: 20
      }),
      // Principal/school-wide announcements targeted at ALL or STUDENTS
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'STUDENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: now } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      // Urgent alerts targeted at ALL or STUDENTS
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'STUDENTS'] },
          OR: [{ expires_at: null }, { expires_at: { gte: now } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      }),
    ]);

    const items = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        body: a.message,
        created_at: a.published_at,
        kind: 'ANNOUNCEMENT'
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `school-${a.announcement_id}`,
        title: a.title,
        body: a.content,
        created_at: a.publish_date || a.created_at,
        kind: 'ANNOUNCEMENT',
        is_urgent: a.is_urgent,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        body: a.message,
        created_at: a.sent_at,
        kind: 'URGENT_ALERT',
        severity: a.severity,
        alert_type: a.alert_type
      })),
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 30);

    res.json(items);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}


/**
 * Get Student Notifications
 * GET /api/student/notifications
 */
async function getStudentNotifications(req, res) {
  try {
    const studentId = await getStudentId(req);

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const notifications = await prisma.notification.findMany({
      where: { user_id: student.user_id },
      orderBy: { sent_at: 'desc' },
      take: 50
    });

    res.json(notifications.map(n => ({
      id: n.notification_id,
      title: n.title || n.metadata?.title || (n.type === 'ASSIGNMENT' ? 'New Assignment' : n.type === 'GRADE' ? 'New Grade Posted' : n.type === 'ATTENDANCE' ? 'Attendance Update' : n.type),
      body: n.content,
      type: n.type,
      read: Boolean(n.is_read),
      created_at: n.sent_at,
      link_url: n.link_url,
      metadata: n.metadata,
    })));
  } catch (error) {
    logError('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
}


/**
 * Mark Notification as Read
 * POST /api/student/notifications/read
 */
async function markNotificationRead(req, res) {
  try {
    const studentId = await getStudentId(req);
    const { notificationId } = req.body;

    const student = await prisma.student.findUnique({
      where: { student_id: studentId },
      select: { user_id: true }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    if (notificationId === 'all' || !notificationId) {
      await prisma.notification.updateMany({
        where: { user_id: student.user_id, is_read: false },
        data: { is_read: true }
      });
      return res.json({ success: true });
    }

    const notification = await prisma.notification.findFirst({
      where: {
        notification_id: parseInt(notificationId),
        user_id: student.user_id
      }
    });

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    await prisma.notification.update({
      where: { notification_id: parseInt(notificationId) },
      data: { is_read: true }
    });

    res.json({ success: true });
  } catch (error) {
    logError('Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
}

module.exports = {
  getStudentAnnouncements,
  getStudentNotifications,
  markNotificationRead,
};
