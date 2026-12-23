const { prisma, logError, isValidNotificationPreferences, normalizeNotificationPreferences, getPtsaRepId } = require('./shared');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone, validateEmail } = require('../../middleware/validators');


/**
 * Get PTSA Dashboard
 * GET /api/ptsa/dashboard
 */
async function getPtsaDashboard(req, res) {
  try {
    // Get total students
    const totalStudents = await prisma.student.count();

    // Get upcoming PTSA meetings (exclude online discussion threads)
    const upcomingMeetings = await prisma.pTSAMeeting.count({
      where: {
        scheduled_date: { gte: new Date() },
        status: 'SCHEDULED',
        meeting_type: { not: 'DISCUSSION' },
        OR: [{ location: null }, { location: { not: 'Online Discussion' } }]
      }
    });

    // Get pending PTSA feedback
    const pendingFeedback = await prisma.pTSAFeedback.count({
      where: { status: 'PENDING' }
    });

    // Get active discussions
    const activeDiscussions = await prisma.pTSAMeeting.count({
      where: {
        status: 'SCHEDULED',
        OR: [{ meeting_type: 'DISCUSSION' }, { location: 'Online Discussion' }]
      }
    });

    // Parent participation: % of students linked to at least one parent
    const [linkedStudents, totalStudentsCount] = await Promise.all([
      prisma.studentParent.groupBy({ by: ['student_id'] }).then(r => r.length),
      prisma.student.count()
    ]);
    const parentParticipation = totalStudentsCount > 0
      ? Math.round((linkedStudents / totalStudentsCount) * 100)
      : 0;

    // School progress score: average of attendance rate and feedback resolution rate
    const [attendanceGroups, feedbackGroups] = await Promise.all([
      prisma.attendanceRecord.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.pTSAFeedback.groupBy({ by: ['status'], _count: { _all: true } })
    ]);
    const attendanceTotal = attendanceGroups.reduce((s, a) => s + a._count._all, 0);
    const present = attendanceGroups.find(a => a.status === 'PRESENT')?._count._all || 0;
    const attendanceRate = attendanceTotal > 0 ? (present / attendanceTotal) * 100 : 0;
    const feedbackTotal = feedbackGroups.reduce((s, f) => s + f._count._all, 0);
    const feedbackResolved = feedbackGroups
      .filter(f => ['RESPONDED', 'RESOLVED'].includes(f.status))
      .reduce((s, f) => s + f._count._all, 0);
    const feedbackRate = feedbackTotal > 0 ? (feedbackResolved / feedbackTotal) * 100 : 100;
    const schoolProgressScore = Math.round((attendanceRate + feedbackRate) / 2);

    res.json({
      total_students: totalStudents,
      upcoming_meetings: upcomingMeetings,
      pending_feedback: pendingFeedback,
      active_discussions: activeDiscussions,
      school_progress_score: schoolProgressScore,
      parent_participation: parentParticipation
    });
  } catch (error) {
    logError('Error fetching PTSA dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard' });
  }
}


/**
 * Get PTSA Meetings
 * GET /api/ptsa/meetings
 */
async function getPtsaMeetings(req, res) {
  try {
    const meetings = await prisma.pTSAMeeting.findMany({
      where: {
        scheduled_date: { gte: new Date() },
        meeting_type: { not: 'DISCUSSION' },
        OR: [{ location: null }, { location: { not: 'Online Discussion' } }]
      },
      orderBy: { scheduled_date: 'asc' },
      take: 10
    });

    res.json(meetings.map(m => ({
      meeting_id: m.meeting_id,
      title: m.title,
      date: m.scheduled_date,
      location: m.location || 'Main Hall',
      meeting_type: m.meeting_type || 'IN_PERSON',
      meeting_link: m.meeting_link || null,
      status: m.status === 'SCHEDULED' ? 'Upcoming' : 'Completed'
    })));
  } catch (error) {
    logError('Error fetching PTSA meetings:', error);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
}


/**
 * Get PTSA Feedback
 * GET /api/ptsa/feedback
 */
async function getPtsaFeedback(req, res) {
  try {
    const feedback = await prisma.pTSAFeedback.findMany({
      where: { status: 'PENDING' },
      orderBy: { submitted_at: 'desc' },
      take: 10
    });

    res.json(feedback.map(f => ({
      feedback_id: f.feedback_id,
      subject: f.subject,
      category: f.category || 'General',
      status: f.status,
      submitted_date: f.submitted_at
    })));
  } catch (error) {
    logError('Error fetching PTSA feedback:', error);
    res.status(500).json({ error: 'Failed to fetch feedback' });
  }
}


/**
 * Get PTSA Profile
 * GET /api/ptsa/profile
 */
async function getPtsaProfile(req, res) {
  try {
    const repId = await getPtsaRepId(req);

    const rep = await prisma.pTSARepresentative.findUnique({
      where: { ptsa_rep_id: repId },
      include: {
        user: {
          select: {
            user_id: true,
            full_name: true,
            first_name: true,
            middle_name: true,
            last_name: true,
            email: true,
            phone_number: true,
            profile_picture_url: true
          }
        }
      }
    });

    if (!rep) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    res.json({
      representative_id: rep.ptsa_rep_id,
      full_name: rep.user.full_name,
      first_name: rep.user.first_name,
      middle_name: rep.user.middle_name,
      last_name: rep.user.last_name,
      email: rep.user.email,
      phone_number: rep.user.phone_number,
      profile_picture_url: rep.user.profile_picture_url,
      position: rep.position || 'Representative'
    });
  } catch (error) {
    logError('Error fetching PTSA profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
}


async function getPtsaSettingsProfile(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: {
        user_id: true,
        full_name: true,
        first_name: true,
        middle_name: true,
        last_name: true,
        email: true,
        phone_number: true,
        profile_picture_url: true,
        preferred_language: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    res.json(user);
  } catch (error) {
    logError('Error fetching PTSA settings profile:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA settings profile' });
  }
}


async function updatePtsaSettingsProfile(req, res) {
  try {
    const { full_name, first_name, middle_name, last_name, email, phone_number, preferred_language } = req.body;
    if (
      full_name !== undefined ||
      !validateSplitName({ first_name, middle_name, last_name }) ||
      typeof email !== 'string' || !validateEmail(email.trim()) ||
      (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') ||
      (preferred_language !== undefined && typeof preferred_language !== 'string')
    ) {
      return res.status(400).json({ error: 'Invalid profile data' });
    }

    const currentUser = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: { phone_number: true }
    });
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : currentUser?.phone_number;
    if (phone_number !== undefined && cleanPhone !== currentUser?.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const user = await prisma.user.update({
      where: { user_id: req.user.user_id },
      data: {
        full_name: buildFullName({ first_name, middle_name, last_name }),
        first_name: normalizeNamePart(first_name),
        middle_name: normalizeNamePart(middle_name),
        last_name: normalizeNamePart(last_name),
        email: email.trim(),
        ...(phone_number !== undefined && { phone_number }),
        ...(preferred_language !== undefined && { preferred_language })
      },
      select: {
        user_id: true,
        full_name: true,
        first_name: true,
        middle_name: true,
        last_name: true,
        email: true,
        phone_number: true,
        profile_picture_url: true,
        preferred_language: true
      }
    });

    res.json(user);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Email is already in use' });
    }
    logError('Error updating PTSA settings profile:', error);
    res.status(500).json({ error: 'Failed to update PTSA settings profile' });
  }
}


async function getPtsaSettingsPTSAProfile(req, res) {
  try {
    const rep = await prisma.pTSARepresentative.findUnique({
      where: { user_id: req.user.user_id },
      select: {
        ptsa_rep_id: true,
        position: true,
        term_start: true,
        term_end: true,
        notification_preferences: true
      }
    });

    if (!rep) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    res.json({
      ...rep,
      position: rep.position || '',
      notification_preferences: normalizeNotificationPreferences(rep.notification_preferences)
    });
  } catch (error) {
    logError('Error fetching PTSA group profile:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA group profile' });
  }
}


async function updatePtsaSettingsPTSAProfile(req, res) {
  try {
    const { position, term_start, term_end, notification_preferences } = req.body;
    const parseDate = (value) => {
      if (value === undefined) return undefined;
      if (value === null || value === '') return null;
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? false : date;
    };
    const startDate = parseDate(term_start);
    const endDate = parseDate(term_end);

    if (
      (position !== undefined && typeof position !== 'string') ||
      startDate === false ||
      endDate === false ||
      (startDate && endDate && endDate < startDate) ||
      (notification_preferences !== undefined && !isValidNotificationPreferences(notification_preferences))
    ) {
      return res.status(400).json({ error: 'Invalid PTSA profile data or term date range' });
    }

    const currentProfile = notification_preferences === undefined
      ? null
      : await prisma.pTSARepresentative.findUnique({
        where: { user_id: req.user.user_id },
        select: { notification_preferences: true }
      });

    const rep = await prisma.pTSARepresentative.update({
      where: { user_id: req.user.user_id },
      data: {
        ...(position !== undefined && { position: position.trim() }),
        ...(startDate !== undefined && { term_start: startDate }),
        ...(endDate !== undefined && { term_end: endDate }),
        ...(notification_preferences !== undefined && {
          notification_preferences: {
            ...normalizeNotificationPreferences(currentProfile?.notification_preferences),
            ...notification_preferences
          }
        })
      },
      select: {
        ptsa_rep_id: true,
        position: true,
        term_start: true,
        term_end: true,
        notification_preferences: true
      }
    });

    res.json({
      ...rep,
      position: rep.position || '',
      notification_preferences: normalizeNotificationPreferences(rep.notification_preferences)
    });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }
    logError('Error updating PTSA group profile:', error);
    res.status(500).json({ error: 'Failed to update PTSA group profile' });
  }
}

module.exports = {
  getPtsaDashboard,
  getPtsaMeetings,
  getPtsaFeedback,
  getPtsaProfile,
  getPtsaSettingsProfile,
  updatePtsaSettingsProfile,
  getPtsaSettingsPTSAProfile,
  updatePtsaSettingsPTSAProfile,
};
