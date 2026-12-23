const { prisma, logError } = require('./shared');

// ============================================
// 10. VIEW ANNOUNCEMENTS & NOTICES (READ-ONLY)
// ============================================

exports.getSchoolAnnouncements = async (req, res) => {
  try {
    const { target, limit = 20 } = req.query;

    const whereClause = {
      is_active: true
    };

    if (target && target !== 'ALL') {
      whereClause.OR = [
        { target_roles: 'ALL' },
        { target_roles: { contains: target } }
      ];
    } else {
      whereClause.OR = [
        { target_roles: 'ALL' },
        { target_roles: { contains: 'PARENT' } }
      ];
    }

    const announcements = await prisma.announcement.findMany({
      where: whereClause,
      orderBy: { published_at: 'desc' },
      take: parseInt(limit)
    });

    // Principal/school-wide announcements targeted at ALL or PARENTS
    const audienceMap = { PARENT: 'PARENTS', PARENTS: 'PARENTS', STUDENT: 'STUDENTS', STUDENTS: 'STUDENTS', TEACHER: 'TEACHERS', TEACHERS: 'TEACHERS', STAFF: 'STAFF' };
    const targetKey = target ? String(target).toUpperCase() : '';
    const mappedAudience = audienceMap[targetKey] || targetKey;
    const schoolAudience = target && target !== 'ALL' ? ['ALL', mappedAudience] : ['ALL', 'PARENTS'];
    const schoolAnnouncements = await prisma.schoolAnnouncement.findMany({
      where: {
        status: 'PUBLISHED',
        target_audience: { in: schoolAudience },
        OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
      },
      orderBy: { created_at: 'desc' },
      take: parseInt(limit)
    });

    const combined = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        message: a.message,
        created_by: 'Principal',
        published_at: a.published_at,
        target_roles: a.target_roles.split(','),
        is_active: a.is_active
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        message: a.content,
        created_by: 'School',
        published_at: a.publish_date || a.created_at,
        target_roles: [a.target_audience],
        is_active: true,
        is_urgent: a.is_urgent,
        announcement_type: a.announcement_type
      }))
    ].sort((x, y) => new Date(y.published_at) - new Date(x.published_at)).slice(0, parseInt(limit));

    res.json({ announcements: combined });
  } catch (error) {
    logError('Error in getSchoolAnnouncements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};

exports.getParentSpecificAnnouncements = async (req, res) => {
  try {
    const [announcements, schoolAnnouncements] = await Promise.all([
      prisma.announcement.findMany({
        where: {
          is_active: true,
          target_roles: { contains: 'PARENT' }
        },
        orderBy: { published_at: 'desc' }
      }),
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
        },
        orderBy: { created_at: 'desc' }
      })
    ]);

    const combined = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        message: a.message,
        published_at: a.published_at
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        message: a.content,
        published_at: a.publish_date || a.created_at,
        is_urgent: a.is_urgent
      }))
    ].sort((x, y) => new Date(y.published_at) - new Date(x.published_at));

    res.json({ announcements: combined });
  } catch (error) {
    logError('Error in getParentSpecificAnnouncements:', error);
    res.status(500).json({ error: 'Failed to fetch parent-specific announcements' });
  }
};

exports.getPTSAAnnouncements = async (req, res) => {
  try {
    const ptsaAnnouncements = await prisma.pTSAAnnouncement.findMany({
      where: {
        is_active: true
      },
      orderBy: { created_at: 'desc' },
      take: 10
    });

    res.json({
      announcements: ptsaAnnouncements.map(a => ({
        announcement_id: a.ptsa_announcement_id,
        title: a.title,
        message: a.content,
        published_at: a.created_at
      }))
    });
  } catch (error) {
    logError('Error in getPTSAAnnouncements:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA announcements' });
  }
};

exports.getUrgentNotices = async (req, res) => {
  try {
    const alerts = await prisma.urgentAlert.findMany({
      where: {
        status: 'SENT',
        target_audience: { in: ['ALL', 'PARENTS'] },
        OR: [{ expires_at: null }, { expires_at: { gte: new Date() } }]
      },
      orderBy: { sent_at: 'desc' },
      take: 10
    });

    res.json({
      notices: alerts.map(a => ({
        notice_id: `alert-${a.alert_id}`,
        title: a.title,
        message: a.message,
        type: a.alert_type || 'URGENT',
        severity: a.severity,
        published_at: a.sent_at
      }))
    });
  } catch (error) {
    logError('Error in getUrgentNotices:', error);
    res.status(500).json({ error: 'Failed to fetch urgent notices' });
  }
};

exports.getEventCalendar = async (req, res) => {
  try {
    const { month = new Date().getMonth() + 1, year = new Date().getFullYear() } = req.query;
    const monthNum = parseInt(month, 10);
    const yearNum = parseInt(year, 10);

    const startDate = new Date(Date.UTC(yearNum, monthNum - 1, 1));
    const endDate = new Date(Date.UTC(yearNum, monthNum, 0));

    const schoolEvents = await prisma.schoolEvent.findMany({
      where: {
        event_date: { gte: startDate, lte: endDate },
        status: { not: 'CANCELLED' }
      },
      orderBy: { event_date: 'asc' }
    });

    const formatTime = (d) => {
      if (!d) return '';
      const date = new Date(d);
      return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
    };

    res.json({
      events: schoolEvents.map(e => ({
        event_id: e.event_id,
        title: e.event_name,
        date: e.event_date.toISOString().split('T')[0],
        time: `${formatTime(e.start_time)}-${formatTime(e.end_time)}`,
        location: e.location || 'School',
        description: e.description || '',
        event_type: e.event_type
      }))
    });
  } catch (error) {
    logError('Error in getEventCalendar:', error);
    res.status(500).json({ error: 'Failed to fetch event calendar' });
  }
};
