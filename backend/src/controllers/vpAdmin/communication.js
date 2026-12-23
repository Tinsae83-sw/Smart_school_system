const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { notifyAudience } = require('../../utils/schoolCommunications');


// Announcements
exports.getAnnouncements = async (req, res) => {
  try {
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        orderBy: { created_at: 'desc' },
      }),
      prisma.urgentAlert.findMany({
        orderBy: { sent_at: 'desc' },
      }),
    ]);

    const creatorIds = [...new Set([
      ...announcements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true },
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const items = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        content: a.content,
        announcement_type: a.announcement_type,
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || `User ${a.created_by}`,
        created_at: a.created_at,
        is_active: a.status === 'PUBLISHED',
        kind: 'ANNOUNCEMENT',
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'URGENT',
        target_audience: a.target_audience,
        created_by: creatorMap.get(a.created_by) || 'System',
        created_at: a.sent_at,
        is_active: a.status === 'SENT',
        kind: 'URGENT_ALERT',
        severity: a.severity,
      })),
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at));

    res.json(items);
  } catch (error) {
    logError('Get announcements error:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};


exports.createAnnouncement = async (req, res) => {
  try {
    const cleanContent = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    if (!req.body.title || req.body.title.trim().length < 3 || !cleanContent || cleanContent.length < 5) {
      return res.status(400).json({ error: 'Title (>=3 chars) and content (>=5 chars) are required' });
    }

    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title: req.body.title.trim(),
        content: cleanContent,
        announcement_type: req.body.announcement_type || 'GENERAL',
        target_audience: req.body.target_audience || 'ALL',
        created_by: req.user_id || req.user?.user_id || 1,
        status: 'PUBLISHED',
        publish_date: new Date(),
      },
    });

    await notifyAudience(announcement.target_audience, {
      kind: 'ANNOUNCEMENT',
      title: announcement.title,
      content: cleanContent,
      refId: announcement.announcement_id,
    }, req.app.get('io'));

    res.status(201).json(announcement);
  } catch (error) {
    logError('Create announcement error:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
};


exports.toggleAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const announcementId = parseInt(id);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }
    const existing = await prisma.schoolAnnouncement.findUnique({
      where: { announcement_id: announcementId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    const nextStatus = existing.status === 'PUBLISHED' ? 'ARCHIVED' : 'PUBLISHED';
    const announcement = await prisma.schoolAnnouncement.update({
      where: { announcement_id: announcementId },
      data: {
        status: nextStatus,
        ...(nextStatus === 'PUBLISHED' ? { publish_date: new Date() } : {}),
      },
    });
    res.json(announcement);
  } catch (error) {
    logError('Toggle announcement error:', error);
    res.status(500).json({ error: 'Failed to toggle announcement' });
  }
};


exports.deleteAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const announcementId = parseInt(id);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }
    await prisma.schoolAnnouncement.delete({
      where: { announcement_id: announcementId },
    });
    res.status(204).send();
  } catch (error) {
    logError('Delete announcement error:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
};


// Messages
exports.getMessages = async (req, res) => {
  try {
    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { sender_id: req.user?.id || 1 },
          { receiver_id: req.user?.id || 1 },
        ],
      },
      include: {
        sender: {
          select: { full_name: true },
        },
        receiver: {
          select: { full_name: true },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const formatted = messages.map(m => ({
      message_id: m.message_id,
      sender_name: m.sender?.full_name || 'Unknown',
      receiver_name: m.receiver?.full_name || 'Unknown',
      content: m.content,
      timestamp: m.timestamp,
      is_read: m.is_read,
    }));

    res.json(formatted);
  } catch (error) {
    logError('Get messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};
