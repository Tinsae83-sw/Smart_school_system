const { prisma, logError, sendMeetingInvitationEmail, isEmailConfigured, toTimeValue, buildMeetingLink, formatTime, encodeMeetingDescription, decodeMeetingDescription, resolvePtsaUserId } = require('./shared');
const { emitNewNotification } = require('../../utils/notificationEvents');

const ONLINE_LINK_MARKER = 'Online meeting link: ';


/**
 * Get All PTSA Meetings (Full Details)
 * GET /api/ptsa/meetings/all
 */
async function getPtsaMeetingsFull(req, res) {
  try {
    const meetings = await prisma.pTSAMeeting.findMany({
      where: {
        meeting_type: { not: 'DISCUSSION' },
        OR: [{ location: null }, { location: { not: 'Online Discussion' } }]
      },
      orderBy: { scheduled_date: 'desc' },
      take: 30
    });

    res.json(meetings.map(m => {
      const parsed = decodeMeetingDescription(m.description);
      return {
        meeting_id: m.meeting_id,
        title: m.title,
        description: parsed.description,
        date: m.scheduled_date,
        time: formatTime(m.scheduled_time),
        location: m.location || 'Main Hall',
        meeting_type: m.meeting_type || 'IN_PERSON',
        meeting_link: m.meeting_link || null,
        agenda: parsed.agenda,
        status: m.status === 'SCHEDULED' ? 'Upcoming' : m.status === 'COMPLETED' ? 'Completed' : m.status === 'CANCELLED' ? 'Cancelled' : m.status,
        created_at: m.created_at
      };
    }));
  } catch (error) {
    logError('Error fetching PTSA meetings:', error);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
}


/**
 * Get Meeting Minutes
 * GET /api/ptsa/meetings/minutes
 */
async function getMeetingMinutes(req, res) {
  try {
    const minutes = await prisma.pTSAMeetingMinutes.findMany({
      include: {
        meeting: true
      },
      orderBy: { created_at: 'desc' },
      take: 20
    });

    const result = minutes.map(m => ({
      minutes_id: m.minutes_id,
      meeting_id: m.meeting_id,
      meeting_title: m.meeting.title,
      content: m.content,
      action_items: m.action_items ? (Array.isArray(m.action_items) ? m.action_items : []) : [],
      created_at: m.created_at
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching meeting minutes:', error);
    res.status(500).json({ error: 'Failed to fetch meeting minutes' });
  }
}


/**
 * Get Meeting Attendance
 * GET /api/ptsa/meetings/attendance
 */
async function getMeetingAttendance(req, res) {
  try {
    const attendees = await prisma.pTSAMeetingAttendee.findMany({
      include: {
        meeting: true,
        user: true
      },
      orderBy: { meeting: { scheduled_date: 'desc' } }
    });

    const result = attendees.map(a => ({
      meeting_id: a.meeting_id,
      attendee_name: a.user.full_name,
      attended: a.attended,
      role: a.role || 'Member'
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching meeting attendance:', error);
    res.status(500).json({ error: 'Failed to fetch meeting attendance' });
  }
}


/**
 * Create New Meeting
 * POST /api/ptsa/meetings
 */
async function createMeeting(req, res) {
  try {
    const { title, description, date, time, location, agenda, meeting_type, meeting_link } = req.body;

    if (!title || !String(title).trim() || !date || !time) {
      return res.status(400).json({ error: 'Title, date, and time are required' });
    }

    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Invalid meeting date' });
    }

    // Older clients keep the online link at the end of the description.
    const rawDescription = String(description || '');
    const markerIdx = rawDescription.indexOf(ONLINE_LINK_MARKER);
    const markerLink = markerIdx === -1
      ? ''
      : (rawDescription.slice(markerIdx + ONLINE_LINK_MARKER.length).trim().split(/\s+/)[0] || '');
    const cleanDescription = markerIdx === -1 ? rawDescription : rawDescription.slice(0, markerIdx).trim();

    const meetingType = (meeting_type === 'ONLINE' || markerLink) ? 'ONLINE' : 'IN_PERSON';
    const link = meetingType === 'ONLINE'
      ? (String(meeting_link || '').trim() || markerLink || buildMeetingLink())
      : null;

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const meeting = await prisma.pTSAMeeting.create({
      data: {
        title: String(title).trim(),
        description: encodeMeetingDescription(cleanDescription, agenda),
        scheduled_date: parsedDate,
        scheduled_time: toTimeValue(time),
        location: meetingType === 'ONLINE' ? (location || 'Online') : (location || 'Main Hall'),
        meeting_type: meetingType,
        meeting_link: link,
        created_by: userId,
        status: 'SCHEDULED'
      }
    });

    res.status(201).json({ success: true, meeting_id: meeting.meeting_id, meeting_link: link });
  } catch (error) {
    logError('Error creating meeting:', error);
    const message = String(error?.message || '');
    const columnsMissing = error?.code === 'P2022'
      || /meeting_type|meeting_link/.test(message)
      || /column .* does not exist/i.test(message);
    if (columnsMissing) {
      return res.status(500).json({
        error: 'The meeting columns are missing in the database. Run npm run db:ptsa-meeting-mode on the server.'
      });
    }
    res.status(500).json({ error: 'Failed to create meeting' });
  }
}


/**
 * Update Meeting Status
 * PATCH /api/ptsa/meetings/:id/status
 */
async function updateMeetingStatus(req, res) {
  try {
    const meetingId = parseInt(req.params.id, 10);
    if (Number.isNaN(meetingId)) {
      return res.status(400).json({ error: 'Invalid meeting ID' });
    }

    const rawStatus = String(req.body?.status || '').toUpperCase();
    const allowed = ['SCHEDULED', 'COMPLETED', 'CANCELLED'];
    if (!allowed.includes(rawStatus)) {
      return res.status(400).json({ error: 'Invalid meeting status' });
    }

    const meeting = await prisma.pTSAMeeting.findUnique({ where: { meeting_id: meetingId } });
    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    await prisma.pTSAMeeting.update({
      where: { meeting_id: meetingId },
      data: { status: rawStatus }
    });

    res.json({ success: true, status: rawStatus });
  } catch (error) {
    logError('Error updating meeting status:', error);
    res.status(500).json({ error: 'Failed to update meeting status' });
  }
}


/**
 * Upload or Update Meeting Minutes
 * POST /api/ptsa/meetings/minutes
 */
async function uploadMeetingMinutes(req, res) {
  try {
    const meetingId = parseInt(req.body?.meeting_id, 10);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const action_items = Array.isArray(req.body?.action_items) ? req.body.action_items : [];

    if (Number.isNaN(meetingId) || !content) {
      return res.status(400).json({ error: 'Meeting ID and content are required' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.pTSAMeetingMinutes.upsert({
      where: { meeting_id: meetingId },
      create: {
        meeting_id: meetingId,
        content,
        action_items,
        created_by: userId
      },
      update: {
        content,
        action_items
      }
    });

    res.json({ success: true, message: 'Meeting minutes saved successfully' });
  } catch (error) {
    logError('Error uploading meeting minutes:', error);
    res.status(500).json({ error: 'Failed to upload meeting minutes' });
  }
}


/**
 * Send Meeting Invitations
 * POST /api/ptsa/meetings/:id/invite
 */
async function sendMeetingInvitations(req, res) {
  try {
    const { id } = req.params;

    const meeting = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: parseInt(id) }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const meetingLink = meeting.meeting_type === 'ONLINE' && !meeting.meeting_link
      ? buildMeetingLink()
      : meeting.meeting_link;

    if (meetingLink !== meeting.meeting_link) {
      await prisma.pTSAMeeting.update({
        where: { meeting_id: meeting.meeting_id },
        data: { meeting_link: meetingLink }
      });
    }

    // Recipients: invited attendees, or every PTSA member when nobody is listed yet.
    const attendees = await prisma.pTSAMeetingAttendee.findMany({
      where: { meeting_id: meeting.meeting_id },
      include: { user: { select: { user_id: true, email: true, full_name: true } } }
    });

    const recipients = attendees.length > 0
      ? attendees.map(a => a.user).filter(u => u?.email)
      : await prisma.user.findMany({
          where: {
            role: { in: ['PTSA_REPRESENTATIVE', 'SIC_MEMBER', 'PRINCIPAL'] },
            is_active: true
          },
          select: { user_id: true, email: true, full_name: true }
        });

    if (recipients.length === 0) {
      return res.status(400).json({ error: 'No members found to invite.' });
    }

    const dateText = new Date(meeting.scheduled_date).toISOString().split('T')[0];
    const timeText = formatTime(meeting.scheduled_time);
    const emailConfigured = isEmailConfigured();
    let sent = 0;
    const failures = [];

    for (const recipient of recipients) {
      if (emailConfigured && recipient.email) {
        try {
          await sendMeetingInvitationEmail(recipient.email, {
            title: meeting.title,
            date: dateText,
            time: timeText,
            location: meeting.location,
            meetingType: meeting.meeting_type,
            meetingLink,
            description: meeting.description
          });
          sent += 1;
        } catch (error) {
          failures.push(recipient.email);
        }
      }

      // Always post the invitation on the member's own page as a notification.
      try {
        const notification = await prisma.notification.create({
          data: {
            user_id: recipient.user_id,
            type: 'SYSTEM',
            title: `PTSA meeting: ${meeting.title}`.slice(0, 200),
            content: (`${dateText} at ${timeText}. ` +
              (meeting.meeting_type === 'ONLINE'
                ? `Join online: ${meetingLink}`
                : `Place: ${meeting.location || 'Main Hall'}`)).slice(0, 500),
            metadata: {
              meeting_id: meeting.meeting_id,
              meeting_type: meeting.meeting_type,
              meeting_link: meetingLink
            },
            link_url: `/parent/conferences?highlight=${meeting.meeting_id}`,
          }
        });
        emitNewNotification(req.app.get('io'), notification);
      } catch (error) {
        console.error('Failed to create meeting notification:', error.message);
      }
    }

    res.json({
      success: true,
      recipients: recipients.length,
      emails_sent: sent,
      email_failed: failures.length,
      email_configured: emailConfigured,
      meeting_link: meetingLink,
      message: emailConfigured
        ? `Invitations sent to ${sent} member(s).`
        : `Invitations posted to ${recipients.length} member page(s). No email was sent because SMTP is not set.`
    });
  } catch (error) {
    logError('Error sending invitations:', error);
    res.status(500).json({ error: 'Failed to send invitations' });
  }
}


/**
 * Delete Meeting
 * DELETE /api/ptsa/meetings/:id
 */
async function deleteMeeting(req, res) {
  try {
    const { id } = req.params;
    const meetingId = parseInt(id);

    const meeting = await prisma.pTSAMeeting.findUnique({
      where: { meeting_id: meetingId }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    // Delete related records first (minutes and attendees cascade via schema, but be explicit)
    await prisma.pTSAMeetingMinutes.deleteMany({ where: { meeting_id: meetingId } });
    await prisma.pTSAMeetingAttendee.deleteMany({ where: { meeting_id: meetingId } });
    await prisma.pTSAMeeting.delete({ where: { meeting_id: meetingId } });

    res.json({ success: true, message: 'Meeting deleted successfully' });
  } catch (error) {
    logError('Error deleting meeting:', error);
    res.status(500).json({ error: 'Failed to delete meeting' });
  }
}


/**
 * Delete Meeting Minutes
 * DELETE /api/ptsa/meetings/minutes/:id
 */
async function deleteMeetingMinutes(req, res) {
  try {
    const { id } = req.params;
    const minutesId = parseInt(id);

    const minutes = await prisma.pTSAMeetingMinutes.findUnique({
      where: { minutes_id: minutesId }
    });

    if (!minutes) {
      return res.status(404).json({ error: 'Meeting minutes not found' });
    }

    await prisma.pTSAMeetingMinutes.delete({ where: { minutes_id: minutesId } });

    res.json({ success: true, message: 'Meeting minutes deleted successfully' });
  } catch (error) {
    logError('Error deleting meeting minutes:', error);
    res.status(500).json({ error: 'Failed to delete meeting minutes' });
  }
}

module.exports = {
  getPtsaMeetingsFull,
  getMeetingMinutes,
  getMeetingAttendance,
  createMeeting,
  updateMeetingStatus,
  uploadMeetingMinutes,
  sendMeetingInvitations,
  deleteMeeting,
  deleteMeetingMinutes,
};
