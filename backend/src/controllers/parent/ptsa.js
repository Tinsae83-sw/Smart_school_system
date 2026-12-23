const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 15. PTSA ENGAGEMENT (ADVISORY/PARTICIPATORY)
// ============================================

exports.getPTSADashboard = async (req, res) => {
  try {
    // Mock PTSA dashboard
    const dashboard = {
      upcoming_meetings: [
        {
          meeting_id: 1,
          title: 'PTSA Monthly Meeting',
          date: '2025-10-20',
          time: '18:00-20:00',
          location: 'School Auditorium'
        }
      ],
      recent_announcements: [],
      member_status: 'ACTIVE_MEMBER'
    };

    res.json({ dashboard });
  } catch (error) {
    logError('Error in getPTSADashboard:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA dashboard' });
  }
};

exports.getPTSAMeetingSchedule = async (req, res) => {
  try {
    const meetings = await prisma.pTSAMeeting.findMany({
      where: {
        scheduled_date: {
          gte: new Date()
        }
      },
      orderBy: { scheduled_date: 'asc' }
    });

    res.json({
      meetings: meetings.map(m => ({
        meeting_id: m.ptsa_meeting_id,
        title: m.title,
        date: m.scheduled_date.toISOString().split('T')[0],
        time: `${m.scheduled_time.toTimeString().slice(0, 5)}`,
        location: m.location,
        agenda: m.description
      }))
    });
  } catch (error) {
    logError('Error in getPTSAMeetingSchedule:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA meeting schedule' });
  }
};

exports.getPTSAMeetingMinutes = async (req, res) => {
  try {
    const { meetingId } = req.params;

    const meeting = await prisma.pTSAMeeting.findUnique({
      where: { ptsa_meeting_id: parseInt(meetingId) },
      include: {
        minutes: true
      }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    res.json({
      minutes: {
        meeting_id: meeting.ptsa_meeting_id,
        title: meeting.title,
        date: meeting.scheduled_date.toISOString().split('T')[0],
        content: meeting.minutes?.content || 'Minutes not yet available',
        action_items: meeting.minutes?.action_items || [],
        created_at: meeting.minutes?.created_at || null
      }
    });
  } catch (error) {
    logError('Error in getPTSAMeetingMinutes:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA meeting minutes' });
  }
};

exports.submitPTSAFeedback = async (req, res) => {
  try {
    const { subject, content, category } = req.body;
    const parentId = await getParentId(req);
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });

    const feedback = await prisma.pTSAFeedback.create({
      data: {
        submitted_by: parent.user_id,
        subject,
        content,
        category: category || 'GENERAL'
      }
    });

    res.json({
      feedback_id: feedback.ptsa_feedback_id,
      status: 'SUBMITTED',
      submitted_at: feedback.submitted_at
    });
  } catch (error) {
    logError('Error in submitPTSAFeedback:', error);
    res.status(500).json({ error: 'Failed to submit PTSA feedback' });
  }
};

exports.getPTSAAnnouncementsRoute = async (req, res) => {
  try {
    const announcements = await prisma.pTSAAnnouncement.findMany({
      where: {
        is_active: true
      },
      orderBy: { created_at: 'desc' },
      take: 10
    });

    res.json({
      announcements: announcements.map(a => ({
        announcement_id: a.ptsa_announcement_id,
        title: a.title,
        message: a.content,
        published_at: a.created_at
      }))
    });
  } catch (error) {
    logError('Error in getPTSAAnnouncementsRoute:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA announcements' });
  }
};

exports.getPTSAElectionInformation = async (req, res) => {
  try {
    // Mock election information
    const election = {
      election_id: 1,
      title: 'PTSA Executive Committee Election 2025',
      status: 'OPEN',
      closing_date: '2025-10-30',
      candidates: [
        {
          candidate_id: 1,
          name: 'John Doe',
          position: 'President',
          bio: 'Experienced parent volunteer...'
        }
      ],
      has_voted: false
    };

    res.json({ election });
  } catch (error) {
    logError('Error in getPTSAElectionInformation:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA election information' });
  }
};

exports.submitPTSAElectionVote = async (req, res) => {
  try {
    const { electionId } = req.params;
    const { candidate_id, position } = req.body;

    // Mock vote recording
    res.json({
      status: 'VOTE_RECORDED',
      voted_at: new Date()
    });
  } catch (error) {
    logError('Error in submitPTSAElectionVote:', error);
    res.status(500).json({ error: 'Failed to submit PTSA election vote' });
  }
};
