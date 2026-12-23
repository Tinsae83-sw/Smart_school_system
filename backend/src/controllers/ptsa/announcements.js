const { prisma, logError, resolvePtsaUserId } = require('./shared');


async function getAnnouncements(req, res) {
  try {
    const currentUserId = req.user?.user_id || null;
    const [announcements, schoolAnnouncements, alerts] = await Promise.all([
      prisma.pTSAAnnouncement.findMany({
        include: {
          created_by_user: true
        },
        orderBy: { published_at: 'desc' },
        take: 30
      }),
      // Principal/school announcements targeted at ALL or PARENTS
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
        },
        orderBy: { created_at: 'desc' },
        take: 25
      }),
      // Urgent alerts targeted at ALL or PARENTS
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expires_at: null }, { expires_at: { gte: new Date() } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 15
      })
    ]);

    const creatorIds = [...new Set([
      ...schoolAnnouncements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = creatorIds.length > 0
      ? await prisma.user.findMany({
          where: { user_id: { in: creatorIds } },
          select: { user_id: true, full_name: true, role: true }
        })
      : [];
    const creatorMap = new Map(creators.map(u => [u.user_id, u]));

    const result = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        raw_id: a.announcement_id,
        source: 'PTSA',
        title: a.title,
        message: a.content,
        created_by: a.created_by_user?.full_name || 'PTSA Representative',
        created_by_role: 'PTSA',
        created_at: a.published_at,
        target_audience: 'ALL',
        priority: 'General',
        is_active: a.is_active,
        can_manage: currentUserId !== null && a.created_by === currentUserId
      })),
      ...schoolAnnouncements.map(a => {
        const creator = creatorMap.get(a.created_by);
        const priority = a.is_urgent
          ? 'Urgent'
          : (a.announcement_type === 'ACADEMIC' || a.announcement_type === 'ADMINISTRATIVE' ? 'Important' : 'General');
        return {
          announcement_id: `sa-${a.announcement_id}`,
          raw_id: a.announcement_id,
          source: 'SCHOOL',
          title: a.title,
          message: a.content,
          created_by: creator?.full_name || 'School Administration',
          created_by_role: 'School',
          created_at: a.publish_date || a.created_at,
          target_audience: a.target_audience,
          priority,
          is_active: true,
          can_manage: false
        };
      }),
      ...alerts.map(a => {
        const creator = creatorMap.get(a.created_by);
        const priority = a.severity === 'CRITICAL' || a.severity === 'HIGH'
          ? 'Urgent'
          : (a.severity === 'MEDIUM' ? 'Important' : 'General');
        return {
          announcement_id: `alert-${a.alert_id}`,
          raw_id: a.alert_id,
          source: 'ALERT',
          title: a.title,
          message: a.message,
          created_by: creator?.full_name || 'School Administration',
          created_by_role: 'School Alert',
          created_at: a.sent_at,
          target_audience: a.target_audience,
          priority,
          is_active: true,
          can_manage: false
        };
      })
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 50);

    res.json(result);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}


/**
 * Post Announcement
 * POST /api/ptsa/announcements
 */
async function postAnnouncement(req, res) {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const created = await prisma.pTSAAnnouncement.create({
      data: {
        title,
        content: message,
        created_by: userId
      },
      include: {
        created_by_user: { select: { full_name: true } }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Announcement posted successfully',
      announcement: {
        announcement_id: created.announcement_id,
        raw_id: created.announcement_id,
        source: 'PTSA',
        title: created.title,
        message: created.content,
        created_by: created.created_by_user?.full_name || 'PTSA Representative',
        created_by_role: 'PTSA',
        created_at: created.published_at,
        target_audience: 'ALL',
        priority: 'General',
        is_active: created.is_active,
        can_manage: true
      }
    });
  } catch (error) {
    logError('Error posting announcement:', error);
    res.status(500).json({ error: 'Failed to post announcement' });
  }
}


/**
 * Update Announcement
 * PUT /api/ptsa/announcements/:id
 */
async function updateAnnouncement(req, res) {
  try {
    const announcementId = parseInt(req.params.id, 10);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }

    const announcement = await prisma.pTSAAnnouncement.findUnique({
      where: { announcement_id: announcementId }
    });

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    if (announcement.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only edit your own announcements' });
    }

    const data = {};
    if (typeof req.body?.title === 'string') {
      const trimmedTitle = req.body.title.trim();
      if (!trimmedTitle) return res.status(400).json({ error: 'Title cannot be empty' });
      data.title = trimmedTitle;
    }
    if (typeof req.body?.message === 'string') {
      const trimmedMessage = req.body.message.trim();
      if (!trimmedMessage) return res.status(400).json({ error: 'Message cannot be empty' });
      data.content = trimmedMessage;
    }
    if (typeof req.body?.is_active === 'boolean') {
      data.is_active = req.body.is_active;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided' });
    }

    const updated = await prisma.pTSAAnnouncement.update({
      where: { announcement_id: announcementId },
      data
    });

    res.json({ success: true, announcement_id: updated.announcement_id, is_active: updated.is_active });
  } catch (error) {
    logError('Error updating announcement:', error);
    res.status(500).json({ error: 'Failed to update announcement' });
  }
}


/**
 * Delete Announcement
 * DELETE /api/ptsa/announcements/:id
 */
async function deleteAnnouncement(req, res) {
  try {
    const announcementId = parseInt(req.params.id, 10);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ error: 'Invalid announcement ID' });
    }

    const announcement = await prisma.pTSAAnnouncement.findUnique({
      where: { announcement_id: announcementId }
    });

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    if (announcement.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete your own announcements' });
    }

    await prisma.pTSAAnnouncement.delete({ where: { announcement_id: announcementId } });

    res.json({ success: true, message: 'Announcement deleted successfully' });
  } catch (error) {
    logError('Error deleting announcement:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
}


/**
 * Get Grievances
 * GET /api/ptsa/grievances
 */
async function getGrievances(req, res) {
  try {
    const grievances = await prisma.grievance.findMany({
      include: {
        assigned_to_user: { select: { full_name: true, role: true } }
      },
      orderBy: { submitted_at: 'desc' },
      take: 50
    });

    const result = grievances.map(g => {
      const escalatedTarget = g.escalated_to_woreda
        ? 'Woreda Education Office'
        : g.status === 'ESCALATED'
        ? (g.assigned_to_user?.full_name ? `Principal (${g.assigned_to_user.full_name})` : 'Principal')
        : null;
      return {
        grievance_id: g.grievance_id,
        category: g.category,
        subject: g.subject,
        description: g.description,
        priority: g.priority,
        status: g.status,
        submitted_date: g.submitted_at,
        resolved_date: g.resolved_at,
        submitted_by: 'Parent/Student',
        anonymous: true,
        resolution_notes: g.resolution,
        escalated_to: escalatedTarget,
        escalated_date: g.escalation_date
      };
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching grievances:', error);
    res.status(500).json({ error: 'Failed to fetch grievances' });
  }
}


/**
 * Escalate Grievance
 * POST /api/ptsa/grievances/:id/escalate
 */
async function escalateGrievance(req, res) {
  try {
    const grievanceId = parseInt(req.params.id, 10);
    if (Number.isNaN(grievanceId)) {
      return res.status(400).json({ error: 'Invalid grievance ID' });
    }

    const escalated_to = typeof req.body?.escalated_to === 'string' ? req.body.escalated_to.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

    if (!escalated_to) {
      return res.status(400).json({ error: 'Escalation target is required' });
    }

    const grievance = await prisma.grievance.findUnique({
      where: { grievance_id: grievanceId }
    });

    if (!grievance) {
      return res.status(404).json({ error: 'Grievance not found' });
    }

    if (grievance.status === 'RESOLVED' || grievance.status === 'CLOSED') {
      return res.status(400).json({ error: 'Resolved or closed grievances cannot be escalated' });
    }

    const toWoreda = escalated_to.toLowerCase().includes('woreda');
    let principalUserId = grievance.assigned_to || null;
    if (!toWoreda) {
      const principal = await prisma.user.findFirst({
        where: { role: { in: ['PRINCIPAL', 'ADMIN', 'SUPER_ADMIN'] }, is_active: true },
        orderBy: { user_id: 'asc' },
        select: { user_id: true }
      });
      if (principal) principalUserId = principal.user_id;
    }

    await prisma.grievance.update({
      where: { grievance_id: grievanceId },
      data: {
        status: 'ESCALATED',
        escalated_to_woreda: toWoreda,
        assigned_to: principalUserId,
        escalation_date: new Date(),
        ...(notes ? { resolution: grievance.resolution ? `${grievance.resolution}\nEscalation note: ${notes}` : `Escalation note: ${notes}` } : {})
      }
    });

    res.json({ success: true, message: 'Grievance escalated successfully' });
  } catch (error) {
    logError('Error escalating grievance:', error);
    res.status(500).json({ error: 'Failed to escalate grievance' });
  }
}

module.exports = {
  getAnnouncements,
  postAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getGrievances,
  escalateGrievance,
};
