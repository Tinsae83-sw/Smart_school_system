const { prisma, logError, parsePositiveInt, parseValidDate, normalizeTrimmedString, buildNormalizedTerms, parseTimeToMinutes } = require('./shared');


// ==================== SEMESTER EVENTS MANAGEMENT ====================

/**
 * Get All Semester Events
 * GET /api/vp-academic/semester-events
 */
async function getSemesterEvents(req, res) {
  try {
    const events = await prisma.semesterEvent.findMany({
      orderBy: { event_date: 'asc' }
    }).catch(() => []);

    const currentYear = await prisma.academicYear.findFirst({ where: { is_current: true } });
    const terms = buildNormalizedTerms(currentYear);

    const enriched = events.map((ev) => {
      const evIso = ev.event_date ? new Date(ev.event_date).toISOString().split('T')[0] : '';
      let termNumber = 1;
      const desc = ev.description || '';
      if (desc.startsWith('[Term 2]')) termNumber = 2;
      else if (desc.startsWith('[Term 1]')) termNumber = 1;
      else if (evIso && terms[1]?.start_date && evIso >= terms[1].start_date) termNumber = 2;

      return {
        ...ev,
        term_number: termNumber,
        term_name: terms[termNumber - 1]?.name || `Term ${termNumber}`,
      };
    });

    return res.json(enriched);
  } catch (error) {
    logError('Get semester events error:', error);
    return res.json([]);
  }
}


/**
 * Create Semester Event (linked to Principal's 2-Term Academic Calendar)
 * POST /api/vp-academic/semester-events
 */
async function createSemesterEvent(req, res) {
  try {
    const {
      event_type,
      title,
      description,
      event_date,
      start_time,
      end_time,
      class_name,
      subject_name,
      location,
      term_number
    } = req.body;

    const cleanTitle = normalizeTrimmedString(title);
    const cleanType = normalizeTrimmedString(event_type);
    const parsedDate = parseValidDate(event_date);
    const startMin = parseTimeToMinutes(start_time);
    const endMin = parseTimeToMinutes(end_time);

    if (!cleanTitle || cleanTitle.length < 2 || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Event title must be between 2 and 200 characters.' });
    }
    if (!cleanType) {
      return res.status(400).json({ error: 'Event type is required.' });
    }
    if (!parsedDate) {
      return res.status(400).json({ error: 'A valid event_date is required.' });
    }
    if (startMin === null || endMin === null) {
      return res.status(400).json({ error: 'Valid start_time and end_time (HH:MM) are required.' });
    }
    if (endMin <= startMin) {
      return res.status(400).json({ error: 'Event end time must be after start time.' });
    }

    let cleanDesc = normalizeTrimmedString(description);
    const chosenTermNum = term_number !== undefined && term_number !== null && term_number !== ''
      ? Number(term_number)
      : null;

    if (chosenTermNum !== null) {
      if (![1, 2].includes(chosenTermNum)) {
        return res.status(400).json({ error: 'Term must be Term 1 or Term 2.' });
      }
      const currentYear = await prisma.academicYear.findFirst({ where: { is_current: true } });
      if (currentYear) {
        const terms = buildNormalizedTerms(currentYear);
        const term = terms[chosenTermNum - 1];
        const evStr = parsedDate.toISOString().split('T')[0];
        if (term?.start_date && term?.end_date && (evStr < term.start_date || evStr > term.end_date)) {
          return res.status(400).json({
            error: `Event date (${evStr}) must fall within Principal's ${term.name} dates (${term.start_date} to ${term.end_date}).`
          });
        }
      }
      const tag = `[Term ${chosenTermNum}]`;
      if (!cleanDesc.startsWith('[Term ')) {
        cleanDesc = cleanDesc ? `${tag} ${cleanDesc}` : tag;
      }
    }

    const event = await prisma.semesterEvent.create({
      data: {
        event_type: cleanType,
        title: cleanTitle,
        description: cleanDesc || null,
        event_date: parsedDate,
        start_time: start_time.trim(),
        end_time: end_time.trim(),
        class_name: normalizeTrimmedString(class_name) || null,
        subject_name: normalizeTrimmedString(subject_name) || null,
        location: normalizeTrimmedString(location) || null,
        is_active: true
      }
    });

    return res.status(201).json({
      ...event,
      term_number: chosenTermNum || 1,
    });
  } catch (error) {
    logError('Create semester event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Delete Semester Event
 * DELETE /api/vp-academic/semester-events/:id
 */
async function deleteSemesterEvent(req, res) {
  try {
    const eventId = parsePositiveInt(req.params.id);
    if (!eventId) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }

    await prisma.semesterEvent.delete({
      where: { event_id: eventId }
    });

    return res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    logError('Delete semester event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getSemesterEvents,
  createSemesterEvent,
  deleteSemesterEvent,
};
