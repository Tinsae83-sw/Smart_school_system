const { prisma, logError, notifyAudience, validateEmail, parseValidDate, parseTimeOrDate, normalizeTrimmedString, isFlexiblePhoneValid, getPrincipalId } = require('./shared');


// ==================== EXTERNAL RELATIONS ====================

/**
 * Create School Event
 * POST /api/principal/events
 */
async function createSchoolEvent(req, res) {
  try {
    const { event_name, event_type, description, event_date, start_time, end_time, location } = req.body;
    const cleanName = normalizeTrimmedString(event_name);
    const cleanType = normalizeTrimmedString(event_type).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);
    const cleanLocation = normalizeTrimmedString(location);

    if (!cleanName || cleanName.length < 3 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Event name must be between 3 and 200 characters.' });
    }
    const validEventTypes = ['OPEN_DAY', 'SPORTS', 'CULTURAL', 'EXAM', 'PARENT_TEACHER', 'OTHER'];
    if (!cleanType || !validEventTypes.includes(cleanType)) {
      return res.status(400).json({ error: `Event type must be one of: ${validEventTypes.join(', ')}.` });
    }

    const parsedEventDate = parseValidDate(event_date);
    const parsedStartTime = parseTimeOrDate(start_time);
    const parsedEndTime = parseTimeOrDate(end_time);

    if (!parsedEventDate) {
      return res.status(400).json({ error: 'Valid event_date is required.' });
    }
    if (!parsedStartTime || !parsedEndTime) {
      return res.status(400).json({ error: 'Valid start_time and end_time are required.' });
    }
    if (parsedEndTime <= parsedStartTime) {
      return res.status(400).json({ error: 'Event end time must be after start time.' });
    }

    const event = await prisma.schoolEvent.create({
      data: {
        event_name: cleanName,
        event_type: cleanType,
        description: cleanDesc || null,
        event_date: parsedEventDate,
        start_time: parsedStartTime,
        end_time: parsedEndTime,
        location: cleanLocation || null,
        organized_by: await getPrincipalId(req)
      }
    });

    // School events are school-wide — notify every user
    const formatTime = (d) => {
      if (!d) return '';
      const date = new Date(d);
      return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
    };
    const eventDateStr = parsedEventDate.toISOString().split('T')[0];
    await notifyAudience('ALL', {
      kind: 'SCHOOL_EVENT',
      title: `Event: ${cleanName}`,
      content: [
        cleanDesc || cleanName,
        `${eventDateStr} ${formatTime(parsedStartTime)}-${formatTime(parsedEndTime)}`,
        cleanLocation ? `@ ${cleanLocation}` : null,
      ].filter(Boolean).join(' — '),
      refId: event.event_id,
    }, req.app.get('io'));

    return res.status(201).json(event);
  } catch (error) {
    logError('Create school event error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get School Events
 * GET /api/principal/events
 */
async function getSchoolEvents(req, res) {
  try {
    const { status } = req.query;

    const events = await prisma.schoolEvent.findMany({
      where: { status: status || undefined },
      orderBy: { event_date: 'asc' }
    });

    return res.json(events);
  } catch (error) {
    logError('Get school events error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Create School Partnership
 * POST /api/principal/partnerships
 */
async function createSchoolPartnership(req, res) {
  try {
    const { partner_name, partner_type, partnership_type, description, start_date, contact_person, contact_email, contact_phone } = req.body;
    const cleanName = normalizeTrimmedString(partner_name);
    const cleanPartnerType = normalizeTrimmedString(partner_type).toUpperCase();
    const cleanPartnershipType = normalizeTrimmedString(partnership_type).toUpperCase();
    const cleanDesc = normalizeTrimmedString(description);
    const cleanPerson = normalizeTrimmedString(contact_person);
    const cleanEmail = normalizeTrimmedString(contact_email).toLowerCase();
    const cleanPhone = normalizeTrimmedString(contact_phone);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 200) {
      return res.status(400).json({ error: 'Partner name must be between 2 and 200 characters.' });
    }
    const validPartnerTypes = ['NGO', 'UNIVERSITY', 'GOVERNMENT', 'PRIVATE_COMPANY', 'OTHER'];
    if (!cleanPartnerType || !validPartnerTypes.includes(cleanPartnerType)) {
      return res.status(400).json({ error: `Partner type must be one of: ${validPartnerTypes.join(', ')}.` });
    }
    const validPartnershipTypes = ['ACADEMIC', 'FINANCIAL', 'TECHNICAL', 'COMMUNITY', 'OTHER'];
    if (!cleanPartnershipType || !validPartnershipTypes.includes(cleanPartnershipType)) {
      return res.status(400).json({ error: `Partnership type must be one of: ${validPartnershipTypes.join(', ')}.` });
    }
    if (!cleanDesc || cleanDesc.length < 5) {
      return res.status(400).json({ error: 'Description must be at least 5 characters.' });
    }
    const parsedStartDate = parseValidDate(start_date);
    if (!parsedStartDate) {
      return res.status(400).json({ error: 'Valid start_date is required.' });
    }
    if (cleanEmail && !validateEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid contact_email format.' });
    }
    if (cleanPhone && (!isFlexiblePhoneValid(cleanPhone) || cleanPhone.length > 20)) {
      return res.status(400).json({ error: 'Invalid contact_phone format (max 20 chars).' });
    }

    const partnership = await prisma.schoolPartnership.create({
      data: {
        partner_name: cleanName,
        partner_type: cleanPartnerType,
        partnership_type: cleanPartnershipType,
        description: cleanDesc,
        start_date: parsedStartDate,
        contact_person: cleanPerson || null,
        contact_email: cleanEmail || null,
        contact_phone: cleanPhone || null
      }
    });

    await notifyAudience('STAFF', {
      kind: 'PARTNERSHIP',
      title: `New Partnership: ${cleanName}`,
      content: [
        cleanDesc,
        `Type: ${cleanPartnershipType} • Partner: ${cleanPartnerType}`,
        cleanPerson ? `Contact: ${cleanPerson}` : null,
      ].filter(Boolean).join(' — '),
      refId: partnership.partnership_id,
    }, req.app.get('io'));

    return res.status(201).json(partnership);
  } catch (error) {
    logError('Create school partnership error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get School Partnerships
 * GET /api/principal/partnerships
 */
async function getSchoolPartnerships(req, res) {
  try {
    const partnerships = await prisma.schoolPartnership.findMany({
      orderBy: { start_date: 'desc' }
    });

    return res.json(partnerships);
  } catch (error) {
    logError('Get school partnerships error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  createSchoolEvent,
  getSchoolEvents,
  createSchoolPartnership,
  getSchoolPartnerships,
};
