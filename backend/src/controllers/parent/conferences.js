const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 14. PARENT-TEACHER CONFERENCE SCHEDULING
// ============================================

exports.getConferenceSchedule = async (req, res) => {
  try {
    // Mock conference schedule
    const conferences = [
      {
        conference_id: 1,
        title: 'Parent-Teacher Conference - Semester 1',
        date: '2025-10-25',
        time_slots: [
          { time: '09:00-09:30', available: true },
          { time: '09:30-10:00', available: false },
          { time: '10:00-10:30', available: true }
        ],
        location: 'Main Hall',
        teachers_available: ['Alicia Gomez', 'Mr. Johnson']
      }
    ];

    res.json({ conferences });
  } catch (error) {
    logError('Error in getConferenceSchedule:', error);
    res.status(500).json({ error: 'Failed to fetch conference schedule' });
  }
};

exports.bookConferenceSlot = async (req, res) => {
  try {
    const { conference_id, time_slot, teacher_id, student_id } = req.body;

    // Verify parent has access to this student
    const parentId = await getParentId(req);
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(student_id)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied to this student' });
    }

    // Create booking (using message for simplicity)
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const message = await prisma.message.create({
      data: {
        sender_id: parent.user_id,
        receiver_id: parseInt(teacher_id),
        content: `[CONFERENCE BOOKING] Conference ID: ${conference_id}, Time: ${time_slot}, Student: ${student_id}`
      }
    });

    res.json({
      booking_id: message.message_id,
      status: 'CONFIRMED',
      conference_date: '2025-10-25',
      time_slot,
      teacher: 'Alicia Gomez',
      booked_at: message.timestamp
    });
  } catch (error) {
    logError('Error in bookConferenceSlot:', error);
    res.status(500).json({ error: 'Failed to book conference slot' });
  }
};

exports.getConferenceHistory = async (req, res) => {
  try {
    // Mock conference history
    const history = [
      {
        booking_id: 5,
        conference_date: '2025-09-20',
        time_slot: '10:00-10:30',
        teacher: 'Alicia Gomez',
        student: 'Maya Patel',
        notes: 'Discussed academic progress in Mathematics',
        status: 'COMPLETED'
      }
    ];

    res.json({ history });
  } catch (error) {
    logError('Error in getConferenceHistory:', error);
    res.status(500).json({ error: 'Failed to fetch conference history' });
  }
};

exports.cancelConferenceBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;

    // Mock cancellation
    res.json({
      status: 'CANCELLED',
      cancelled_at: new Date()
    });
  } catch (error) {
    logError('Error in cancelConferenceBooking:', error);
    res.status(500).json({ error: 'Failed to cancel conference booking' });
  }
};

exports.rescheduleConferenceBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { new_time_slot, new_date } = req.body;

    // Mock rescheduling
    res.json({
      status: 'RESCHEDULED',
      new_date,
      new_time_slot,
      rescheduled_at: new Date()
    });
  } catch (error) {
    logError('Error in rescheduleConferenceBooking:', error);
    res.status(500).json({ error: 'Failed to reschedule conference booking' });
  }
};
