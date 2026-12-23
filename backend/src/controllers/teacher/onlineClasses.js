const { prisma, logError, getTeacherId } = require('./shared');


// ============================================================
// ONLINE CLASSES
// ============================================================

/**
 * Get Online Classes
 * GET /api/teacher/online-classes
 */
async function getOnlineClasses(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { classId, status } = req.query;

    const whereClause = {
      class_subject: { teacher_id: teacherId }
    };

    if (classId) {
      whereClause.class_subject.class_id = parseInt(classId);
    }

    const virtualClasses = await prisma.virtualClass.findMany({
      where: whereClause,
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        },
        live_sessions: {
          orderBy: { scheduled_start: 'desc' }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    const onlineClasses = virtualClasses.map(vc => {
      const session = vc.live_sessions[0];
      return {
        online_class_id: vc.virtual_class_id,
        virtual_class_id: vc.virtual_class_id,
        title: vc.title,
        description: vc.description,
        meeting_link: vc.meeting_link,
        scheduled_date: session?.scheduled_start || vc.created_at,
        scheduled_time: session?.scheduled_start || vc.created_at,
        duration_minutes: session ? Math.round((new Date(session.scheduled_end).getTime() - new Date(session.scheduled_start).getTime()) / 60000) : 60,
        status: session?.status || (vc.is_active ? 'SCHEDULED' : 'COMPLETED'),
        class_subject: vc.class_subject
      };
    });

    const filtered = status ? onlineClasses.filter(c => c.status === status) : onlineClasses;
    res.json(filtered);
  } catch (error) {
    logError('Error fetching online classes:', error);
    res.status(500).json({ error: 'Failed to fetch online classes' });
  }
}


/**
 * Create Online Class
 * POST /api/teacher/online-classes
 */
async function createOnlineClass(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const {
      class_subject_id,
      title,
      description,
      scheduled_start,
      scheduled_date,
      scheduled_time,
      duration_minutes
    } = req.body;

    // Verify teacher has access
    const classSubject = await prisma.classSubject.findUnique({
      where: {
        class_subject_id: parseInt(class_subject_id)
      }
    });

    if (!classSubject) {
      return res.status(404).json({ error: 'Class subject not found' });
    }

    if (classSubject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const startDate = new Date(scheduled_start || scheduled_date || scheduled_time || new Date());
    const duration = parseInt(duration_minutes) || 60;
    const endDate = new Date(startDate.getTime() + duration * 60000);

    const virtualClass = await prisma.virtualClass.create({
      data: {
        class_subject_id: parseInt(class_subject_id),
        title,
        description,
        meeting_link: 'https://meet.google.com/mock-live-session',
        created_by: teacherId,
        live_sessions: {
          create: {
            title,
            scheduled_start: startDate,
            scheduled_end: endDate,
            status: 'SCHEDULED'
          }
        }
      },
      include: {
        class_subject: {
          include: {
            school_class: true,
            subject: true
          }
        },
        live_sessions: true
      }
    });

    const created = {
      online_class_id: virtualClass.virtual_class_id,
      virtual_class_id: virtualClass.virtual_class_id,
      title: virtualClass.title,
      description: virtualClass.description,
      meeting_link: virtualClass.meeting_link,
      scheduled_date: startDate,
      scheduled_time: startDate,
      duration_minutes: duration,
      status: 'SCHEDULED',
      class_subject: virtualClass.class_subject
    };

    res.status(201).json(created);
  } catch (error) {
    logError('Error creating online class:', error);
    res.status(500).json({ error: 'Failed to create online class' });
  }
}


/**
 * Start Online Class
 * POST /api/teacher/online-classes/:onlineClassId/start
 */
async function startOnlineClass(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { onlineClassId } = req.params;
    const { meeting_link, meeting_password } = req.body;

    const virtualClass = await prisma.virtualClass.findUnique({
      where: { virtual_class_id: parseInt(onlineClassId) },
      include: {
        class_subject: true,
        live_sessions: { orderBy: { created_at: 'desc' }, take: 1 }
      }
    });

    if (!virtualClass || virtualClass.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updated = await prisma.virtualClass.update({
      where: { virtual_class_id: parseInt(onlineClassId) },
      data: {
        meeting_link: meeting_link || virtualClass.meeting_link,
        meeting_password: meeting_password || virtualClass.meeting_password,
        is_active: true
      }
    });

    if (virtualClass.live_sessions && virtualClass.live_sessions[0]) {
      await prisma.liveSession.update({
        where: { session_id: virtualClass.live_sessions[0].session_id },
        data: {
          status: 'LIVE',
          actual_start: new Date()
        }
      });
    }

    res.json({
      online_class_id: updated.virtual_class_id,
      status: 'IN_PROGRESS',
      meeting_link: updated.meeting_link
    });
  } catch (error) {
    logError('Error starting online class:', error);
    res.status(500).json({ error: 'Failed to start online class' });
  }
}


/**
 * End Online Class
 * POST /api/teacher/online-classes/:onlineClassId/end
 */
async function endOnlineClass(req, res) {
  try {
    const teacherId = await getTeacherId(req);
    const { onlineClassId } = req.params;
    const { recording_url } = req.body;

    const virtualClass = await prisma.virtualClass.findUnique({
      where: { virtual_class_id: parseInt(onlineClassId) },
      include: {
        class_subject: true,
        live_sessions: { orderBy: { created_at: 'desc' }, take: 1 }
      }
    });

    if (!virtualClass || virtualClass.class_subject.teacher_id !== teacherId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await prisma.virtualClass.update({
      where: { virtual_class_id: parseInt(onlineClassId) },
      data: { is_active: false }
    });

    if (virtualClass.live_sessions && virtualClass.live_sessions[0]) {
      await prisma.liveSession.update({
        where: { session_id: virtualClass.live_sessions[0].session_id },
        data: {
          status: 'ENDED',
          actual_end: new Date(),
          recording_url: recording_url || null
        }
      });
    }

    res.json({
      online_class_id: virtualClass.virtual_class_id,
      status: 'COMPLETED'
    });
  } catch (error) {
    logError('Error ending online class:', error);
    res.status(500).json({ error: 'Failed to end online class' });
  }
}

module.exports = {
  getOnlineClasses,
  createOnlineClass,
  startOnlineClass,
  endOnlineClass,
};
