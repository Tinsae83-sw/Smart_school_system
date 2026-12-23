const { prisma, logError, resolvePtsaUserId, parseDiscussionCategory, DISCUSSION_MSG_PREFIX } = require('./shared');


/**
 * Get Discussions
 * GET /api/ptsa/discussions
 */
async function getDiscussions(req, res) {
  try {
    const currentUserId = req.user?.user_id || null;
    const discussions = await prisma.pTSAMeeting.findMany({
      where: {
        OR: [{ meeting_type: 'DISCUSSION' }, { location: 'Online Discussion' }]
      },
      orderBy: { created_at: 'desc' },
      take: 30,
      include: {
        created_by_user: { select: { user_id: true, full_name: true } },
        attendees: { select: { user_id: true } }
      }
    });

    const discussionMessages = discussions.length > 0
      ? await prisma.message.findMany({
          where: {
            OR: discussions.map(d => ({
              content: { startsWith: DISCUSSION_MSG_PREFIX(d.meeting_id) }
            }))
          },
          select: { content: true, sender_id: true }
        })
      : [];

    const statsMap = new Map();
    discussions.forEach(d => {
      const participants = new Set(d.attendees.map(a => a.user_id));
      if (d.created_by) participants.add(d.created_by);
      statsMap.set(d.meeting_id, { count: 0, participants });
    });

    discussionMessages.forEach(msg => {
      const match = msg.content.match(/^\[PTSA_DISCUSSION:(\d+)\]\s/);
      if (match) {
        const dId = parseInt(match[1], 10);
        const stat = statsMap.get(dId);
        if (stat) {
          stat.count += 1;
          stat.participants.add(msg.sender_id);
        }
      }
    });

    const result = discussions.map(d => {
      const stat = statsMap.get(d.meeting_id) || { count: 0, participants: new Set() };
      return {
        discussion_id: d.meeting_id,
        title: d.title,
        description: d.description || 'PTSA discussion',
        created_by: d.created_by_user?.full_name || 'PTSA Representative',
        can_manage: currentUserId !== null && d.created_by === currentUserId,
        created_at: d.created_at,
        category: parseDiscussionCategory(d),
        status: d.status === 'COMPLETED' || d.status === 'CANCELLED' ? 'Closed' : 'Active',
        participant_count: stat.participants.size,
        message_count: stat.count
      };
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching discussions:', error);
    res.status(500).json({ error: 'Failed to fetch discussions' });
  }
}


/**
 * Get Discussion Messages
 * GET /api/ptsa/discussions/:id/messages
 */
async function getDiscussionMessages(req, res) {
  try {
    const discussionId = parseInt(req.params.id, 10);
    if (Number.isNaN(discussionId)) {
      return res.status(400).json({ error: 'Invalid discussion ID' });
    }

    const discussion = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: discussionId }
    });
    if (!discussion) {
      return res.status(404).json({ error: 'Discussion not found' });
    }

    const prefix = DISCUSSION_MSG_PREFIX(discussionId);
    const messages = await prisma.message.findMany({
      where: {
        content: { startsWith: prefix }
      },
      orderBy: { timestamp: 'asc' },
      take: 100,
      include: {
        sender: { select: { user_id: true, full_name: true, role: true } }
      }
    });

    const currentUserId = req.user?.user_id || null;
    const result = messages.map(m => ({
      message_id: m.message_id,
      discussion_id: discussionId,
      sender_id: m.sender_id,
      sender_name: m.sender?.full_name || 'PTSA Member',
      sender_role: m.sender?.role || 'PTSA_REPRESENTATIVE',
      content: m.content.startsWith(prefix) ? m.content.slice(prefix.length) : m.content,
      timestamp: m.timestamp,
      is_own: currentUserId !== null && m.sender_id === currentUserId
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching discussion messages:', error);
    res.status(500).json({ error: 'Failed to fetch discussion messages' });
  }
}


/**
 * Create Discussion
 * POST /api/ptsa/discussions
 */
async function createDiscussion(req, res) {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim()
      : 'General';

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const created = await prisma.pTSAMeeting.create({
      data: {
        title,
        description,
        scheduled_date: new Date(),
        scheduled_time: new Date(),
        location: 'Online Discussion',
        meeting_type: 'DISCUSSION',
        meeting_link: `category:${category}`,
        created_by: userId,
        status: 'SCHEDULED'
      }
    });

    res.status(201).json({
      success: true,
      message: 'Discussion created successfully',
      discussion_id: created.meeting_id
    });
  } catch (error) {
    logError('Error creating discussion:', error);
    res.status(500).json({ error: 'Failed to create discussion' });
  }
}


/**
 * Send Discussion Message
 * POST /api/ptsa/discussions/:id/messages
 */
async function sendDiscussionMessage(req, res) {
  try {
    const discussionId = parseInt(req.params.id, 10);
    if (Number.isNaN(discussionId)) {
      return res.status(400).json({ error: 'Invalid discussion ID' });
    }

    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) {
      return res.status(400).json({ error: 'Message content is required' });
    }

    const discussion = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: discussionId }
    });
    if (!discussion) {
      return res.status(404).json({ error: 'Discussion not found' });
    }
    if (discussion.status === 'COMPLETED' || discussion.status === 'CANCELLED') {
      return res.status(400).json({ error: 'This discussion is closed' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const otherMember = await prisma.user.findFirst({
      where: {
        user_id: { not: userId },
        role: { in: ['PTSA_REPRESENTATIVE', 'PRINCIPAL', 'ADMIN'] },
        is_active: true
      },
      select: { user_id: true }
    });

    const created = await prisma.message.create({
      data: {
        sender_id: userId,
        receiver_id: otherMember?.user_id || userId,
        content: `${DISCUSSION_MSG_PREFIX(discussionId)}${content}`,
        timestamp: new Date()
      },
      include: {
        sender: { select: { full_name: true, role: true } }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: {
        message_id: created.message_id,
        discussion_id: discussionId,
        sender_id: created.sender_id,
        sender_name: created.sender?.full_name || 'PTSA Member',
        sender_role: created.sender?.role || 'PTSA_REPRESENTATIVE',
        content,
        timestamp: created.timestamp,
        is_own: true
      }
    });
  } catch (error) {
    logError('Error sending discussion message:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
}


/**
 * Update Discussion Status (Active / Closed)
 * PATCH /api/ptsa/discussions/:id/status
 */
async function updateDiscussionStatus(req, res) {
  try {
    const discussionId = parseInt(req.params.id, 10);
    if (Number.isNaN(discussionId)) {
      return res.status(400).json({ error: 'Invalid discussion ID' });
    }

    const discussion = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: discussionId }
    });
    if (!discussion) {
      return res.status(404).json({ error: 'Discussion not found' });
    }
    if (req.user?.user_id && discussion.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only update discussions you started' });
    }

    const target = String(req.body?.status || '').toLowerCase();
    const nextDbStatus = target === 'closed' || target === 'completed' ? 'COMPLETED' : 'SCHEDULED';

    await prisma.pTSAMeeting.update({
      where: { meeting_id: discussionId },
      data: { status: nextDbStatus }
    });

    res.json({
      success: true,
      status: nextDbStatus === 'COMPLETED' ? 'Closed' : 'Active'
    });
  } catch (error) {
    logError('Error updating discussion status:', error);
    res.status(500).json({ error: 'Failed to update discussion status' });
  }
}


/**
 * Delete Discussion
 * DELETE /api/ptsa/discussions/:id
 */
async function deleteDiscussion(req, res) {
  try {
    const discussionId = parseInt(req.params.id, 10);
    if (Number.isNaN(discussionId)) {
      return res.status(400).json({ error: 'Invalid discussion ID' });
    }

    const discussion = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: discussionId }
    });
    if (!discussion) {
      return res.status(404).json({ error: 'Discussion not found' });
    }
    if (req.user?.user_id && discussion.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete discussions you started' });
    }

    await prisma.message.deleteMany({
      where: { content: { startsWith: DISCUSSION_MSG_PREFIX(discussionId) } }
    });
    await prisma.pTSAMeeting.delete({ where: { meeting_id: discussionId } });

    res.json({ success: true, message: 'Discussion deleted successfully' });
  } catch (error) {
    logError('Error deleting discussion:', error);
    res.status(500).json({ error: 'Failed to delete discussion' });
  }
}

module.exports = {
  getDiscussions,
  getDiscussionMessages,
  createDiscussion,
  sendDiscussionMessage,
  updateDiscussionStatus,
  deleteDiscussion,
};
