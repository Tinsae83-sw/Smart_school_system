const { logError, fetchCalendarRange } = require('./shared');


/**
 * Get Calendar Events
 * GET /api/ptsa/calendar
 */
async function getCalendarEvents(req, res) {
  try {
    const now = new Date();
    const rawYear = parseInt(req.query.year, 10);
    const rawMonth = parseInt(req.query.month, 10);
    const year = Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : now.getUTCFullYear();
    const month = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : now.getUTCMonth() + 1;

    const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const events = await fetchCalendarRange(startDate, endDate);
    res.json(events);
  } catch (error) {
    logError('Error fetching calendar events:', error);
    res.status(500).json({ error: 'Failed to fetch calendar events' });
  }
}


/**
 * Get Upcoming Calendar Events (across upcoming 90 days)
 * GET /api/ptsa/calendar/upcoming
 */
async function getUpcomingCalendarEvents(req, res) {
  try {
    const now = new Date();
    const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const endDate = new Date(startDate.getTime() + 90 * 24 * 60 * 60 * 1000);

    const events = await fetchCalendarRange(startDate, endDate);
    res.json(events.slice(0, 15));
  } catch (error) {
    logError('Error fetching upcoming calendar events:', error);
    res.status(500).json({ error: 'Failed to fetch upcoming events' });
  }
}

module.exports = {
  getCalendarEvents,
  getUpcomingCalendarEvents,
};
