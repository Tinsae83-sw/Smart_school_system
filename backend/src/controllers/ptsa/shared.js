const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');
const { sendMeetingInvitationEmail, isEmailConfigured } = require('../../config/mailer');

const reportsDir = path.join(__dirname, '../../../reports');
if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}


/**
 * Resolve the academic year that the PTSA pages must use.
 * Uses the current academic year, then the newest budget year, then the calendar year.
 */
async function resolveAcademicYear() {
  const currentYear = await prisma.academicYear.findFirst({
    where: { is_current: true }
  });
  if (currentYear?.year_name) return currentYear.year_name;

  const latestBudget = await prisma.budget.findFirst({
    orderBy: { academic_year: 'desc' }
  });
  if (latestBudget?.academic_year) return latestBudget.academic_year;

  const year = new Date().getFullYear();
  return `${year}-${year + 1}`;
}


/**
 * Find the SIP for the current year, or the newest SIP when none matches.
 */
async function resolveSIP() {
  const academicYear = await resolveAcademicYear();
  const current = await prisma.schoolImprovementPlan.findFirst({
    where: { academic_year: academicYear },
    orderBy: { created_at: 'desc' }
  });
  if (current) return current;

  return prisma.schoolImprovementPlan.findFirst({
    orderBy: { created_at: 'desc' }
  });
}


/**
 * Convert a "HH:MM" string into the Date value used by TIME columns.
 */
function toTimeValue(time) {
  const text = String(time || '00:00').trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      return new Date(Date.UTC(1970, 0, 1, date.getUTCHours(), date.getUTCMinutes(), 0));
    }
  }
  const [hours, minutes] = text.split(':').map((part) => Number(part));
  return new Date(Date.UTC(1970, 0, 1, hours || 0, minutes || 0, 0));
}


/**
 * Build a real, working online meeting room link (Jitsi Meet, no account needed).
 */
function buildMeetingLink() {
  const room = `SmartSchoolPTSA-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  return `https://meet.jit.si/${room}`;
}


/**
 * Format a TIME column value as "HH:MM".
 */
function formatTime(value) {
  if (!value) return '09:00';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 5);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}


/**
 * Build a PDF file from structured sections.
 * sections: [{ heading: string, lines: string[] }]
 * Returns the absolute file path.
 */
function buildPdfFile({ title, subtitle, sections, fileName }) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(reportsDir, fileName);
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(18).fillColor('#1e3a5f').text(title, { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(11).fillColor('#475569').text(subtitle || '', { align: 'center' });
    doc.moveDown(1);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(1);

    for (const section of sections) {
      doc.fontSize(13).fillColor('#0f766e').text(section.heading);
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#334155');
      for (const line of section.lines) {
        doc.text(`• ${line}`);
      }
      doc.moveDown(0.8);
    }

    doc.moveDown(1);
    doc.fontSize(9).fillColor('#64748b')
      .text(`Generated on ${new Date().toLocaleString()} by Smart School Connect`, { align: 'center' });

    doc.end();
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

// ============================================================
// PTSA REPRESENTATIVE CONTROLLER
// ============================================================

const DEFAULT_PTSA_NOTIFICATION_PREFERENCES = {
  email_notifications: true,
  sms_notifications: false,
  in_app_notifications: true,
  meeting_reminders: true,
  announcement_alerts: true,
  grievance_updates: true
};


function isValidNotificationPreferences(value) {
  return value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(([key, preference]) =>
      Object.prototype.hasOwnProperty.call(DEFAULT_PTSA_NOTIFICATION_PREFERENCES, key) &&
      typeof preference === 'boolean'
    );
}


function normalizeNotificationPreferences(value) {
  return {
    ...DEFAULT_PTSA_NOTIFICATION_PREFERENCES,
    ...(isValidNotificationPreferences(value) ? value : {})
  };
}


// Helper function to get PTSA representative ID (with or without authentication)
async function getPtsaRepId(req) {
  // If authenticated, use the authenticated representative ID
  if (req.ptsaRepId) {
    return req.ptsaRepId;
  }
  
  // For development without authentication, use the first PTSA representative in the database
  const rep = await prisma.pTSARepresentative.findFirst({
    where: { user: { role: 'PTSA_REPRESENTATIVE' } },
    include: { user: true }
  });
  
  if (!rep) {
    throw new Error('No PTSA representative found in database');
  }
  
  return rep.ptsa_rep_id;
}


function getAcademicClassId(req, res) {
  if (req.query.class_id === undefined) {
    return null;
  }

  const classId = Number(req.query.class_id);
  if (!Number.isInteger(classId) || classId <= 0) {
    res.status(400).json({ error: 'class_id must be a positive integer' });
    return undefined;
  }

  return classId;
}


const AGENDA_MARKER = '\n\n---AGENDA---\n';
const DISCUSSION_MSG_PREFIX = (id) => `[PTSA_DISCUSSION:${id}] `;

function encodeMeetingDescription(description, agenda) {
  const cleanDesc = String(description || '').trim();
  const cleanAgenda = Array.isArray(agenda) ? agenda.map(i => String(i).trim()).filter(Boolean) : [];
  if (cleanAgenda.length === 0) return cleanDesc;
  return `${cleanDesc}${AGENDA_MARKER}${JSON.stringify(cleanAgenda)}`;
}


function decodeMeetingDescription(raw) {
  const text = String(raw || '');
  const idx = text.indexOf(AGENDA_MARKER);
  if (idx === -1) return { description: text, agenda: [] };
  const description = text.slice(0, idx);
  try {
    const parsed = JSON.parse(text.slice(idx + AGENDA_MARKER.length));
    return { description, agenda: Array.isArray(parsed) ? parsed : [] };
  } catch {
    return { description: text, agenda: [] };
  }
}


async function buildSchoolPerformanceContent() {
  const currentYear = new Date().getFullYear();
  const fiscalYear = `${currentYear}-${currentYear + 1}`;
  const generatedAt = new Date();

  // --- Gather real data ---
    const [students, classes, attendance, marks, grades, examResults] = await Promise.all([
      prisma.student.count(),
      prisma.schoolClass.findMany({
        select: { class_name: true, grade_level: true, academic_year: true, _count: { select: { students: true } } },
        orderBy: { class_id: 'asc' }
      }),
      prisma.attendanceRecord.groupBy({
        by: ['status'],
        _count: { _all: true }
      }),
      prisma.studentMark.findMany({
        select: { score: true, class_subject: { select: { subject: { select: { subject_name: true } } } } }
      }),
      prisma.grade.findMany({
        select: {
          score: true,
          submission: {
            select: {
              assignment: {
                select: {
                  max_score: true,
                  class_subject: { select: { subject: { select: { subject_name: true } } } }
                }
              }
            }
          }
        }
      }),
      prisma.examResult.findMany({
        select: {
          score: true,
          exam: {
            select: {
              total_marks: true,
              class_subject: { select: { subject: { select: { subject_name: true } } } }
            }
          }
        }
      })
    ]);

    const attendanceTotal = attendance.reduce((s, a) => s + a._count._all, 0);
    const present = attendance.find(a => a.status === 'PRESENT')?._count._all || 0;
    const attendanceRate = attendanceTotal > 0 ? ((present / attendanceTotal) * 100).toFixed(1) : '0.0';

    const marksBySubject = {};
    const addScore = (name, pct) => {
      marksBySubject[name] = marksBySubject[name] || { total: 0, count: 0 };
      marksBySubject[name].total += pct;
      marksBySubject[name].count += 1;
    };
    for (const m of marks) {
      addScore(m.class_subject?.subject?.subject_name || 'Unknown', Number(m.score));
    }
    for (const g of grades) {
      const max = Number(g.submission?.assignment?.max_score) || 0;
      const raw = Number(g.score);
      addScore(
        g.submission?.assignment?.class_subject?.subject?.subject_name || 'Unknown',
        max > 0 ? (raw / max) * 100 : raw
      );
    }
    for (const r of examResults) {
      const max = Number(r.exam?.total_marks) || 0;
      const raw = Number(r.score);
      addScore(
        r.exam?.class_subject?.subject?.subject_name || 'Unknown',
        max > 0 ? (raw / max) * 100 : raw
      );
    }
    const subjectLines = Object.entries(marksBySubject)
      .map(([name, v]) => `${name}: avg ${(v.total / v.count).toFixed(1)} (${v.count} marks)`)
      .sort();

    const classLines = classes.map(c =>
      `${c.class_name} (${c.academic_year}) — Grade ${c.grade_level ?? 'N/A'}: ${c._count.students} students`
    );

    return {
      title: 'School Performance Report',
      filePrefix: 'school-performance',
      fiscalYear,
      generatedAt,
      sections: [
        {
          heading: 'Enrollment Overview',
          lines: [
            `Total students: ${students}`,
            `Total classes: ${classes.length}`,
            ...classLines.slice(0, 30)
          ]
        },
        {
          heading: 'Attendance Summary',
          lines: [
            `Overall attendance rate: ${attendanceRate}%`,
            `Total attendance records: ${attendanceTotal}`,
            ...attendance.map(a => `${a.status}: ${a._count._all} records`)
          ]
        },
        {
          heading: 'Academic Performance',
          lines: subjectLines.length > 0
            ? subjectLines
            : ['No marks recorded yet.']
        }
      ],
      summary: { students, classes: classes.length, attendance_rate: attendanceRate }
    };
}


async function buildPTSAActivityContent() {
  const currentYear = new Date().getFullYear();
  const fiscalYear = `${currentYear}-${currentYear + 1}`;
  const generatedAt = new Date();

  // --- Gather real data ---
    const [meetings, feedback, transactions, announcements] = await Promise.all([
      prisma.pTSAMeeting.findMany({
        orderBy: { scheduled_date: 'desc' },
        take: 25,
        include: { _count: { select: { attendees: true } } }
      }),
      prisma.pTSAFeedback.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.pTSAFundTransaction.findMany({ orderBy: { transaction_date: 'desc' } }),
      prisma.pTSAAnnouncement.count({ where: { is_active: true } })
    ]);

    const contributions = transactions.filter(t => t.transaction_type === 'CONTRIBUTION').reduce((s, t) => s + Number(t.amount), 0);
    const expenses = transactions.filter(t => t.transaction_type === 'EXPENSE').reduce((s, t) => s + Number(t.amount), 0);
    const balance = contributions - expenses;

    const meetingLines = meetings.map(m =>
      `${m.scheduled_date.toISOString().slice(0, 10)} — ${m.title} (${m.status}, ${m._count.attendees} attendees)`
    );

    const feedbackLines = feedback.map(f => `${f.status}: ${f._count._all} items`);

    const txLines = transactions.slice(0, 25).map(t =>
      `${t.transaction_date.toISOString().slice(0, 10)} — ${t.transaction_type}: ${Number(t.amount).toFixed(2)} — ${t.description.slice(0, 80)}`
    );

    return {
      title: 'PTSA Activity Report',
      filePrefix: 'ptsa-activity',
      fiscalYear,
      generatedAt,
      sections: [
        {
          heading: 'Meetings',
          lines: meetingLines.length > 0 ? meetingLines : ['No meetings recorded.']
        },
        {
          heading: 'Parent Feedback',
          lines: feedbackLines.length > 0 ? feedbackLines : ['No feedback submitted.']
        },
        {
          heading: 'Fund Summary',
          lines: [
            `Total contributions: ${contributions.toFixed(2)}`,
            `Total expenses: ${expenses.toFixed(2)}`,
            `Balance: ${balance.toFixed(2)}`,
            `Transactions recorded: ${transactions.length}`,
            `Active announcements: ${announcements}`
          ]
        },
        {
          heading: 'Recent Transactions',
          lines: txLines.length > 0 ? txLines : ['No transactions recorded.']
        }
      ],
      summary: {
        meetings: meetings.length,
        contributions,
        expenses,
        balance,
        announcements
      }
    };
}


/**
 * Get Feedback Items
 * GET /api/ptsa/feedback
 */
function normalizeFeedbackStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'REVIEWED') return 'Reviewed';
  if (s === 'RESPONDED') return 'Responded';
  if (s === 'RESOLVED') return 'Resolved';
  return 'Pending';
}


/**
 * Get Announcements
 * GET /api/ptsa/announcements
 */
async function resolvePtsaUserId(req) {
  if (req.user?.user_id) return req.user.user_id;
  const rep = await prisma.pTSARepresentative.findFirst({
    where: { user: { role: 'PTSA_REPRESENTATIVE' } }
  });
  return rep?.user_id || null;
}


/**
 * Get Calendar Events
 * GET /api/ptsa/calendar
 */
function toUtcDateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}


function normalizeCalendarEventType(rawType) {
  const t = String(rawType || '').toUpperCase();
  if (t.includes('EXAM') || t === 'MIDTERM' || t === 'FINAL' || t === 'QUIZ' || t === 'TEST') return 'Exam';
  if (t.includes('HOLIDAY') || t.includes('BREAK') || t.includes('VACATION')) return 'Holiday';
  if (t.includes('MEETING') || t === 'PTSA' || t === 'SIC' || t === 'PARENT_TEACHER') return 'Meeting';
  return 'Event';
}


async function fetchCalendarRange(startDate, endDate) {
  const [schoolEvents, ptsaMeetings, sicMeetings, conferences, exams] = await Promise.all([
    prisma.schoolEvent.findMany({
      where: {
        event_date: { gte: startDate, lte: endDate },
        status: { not: 'CANCELLED' }
      },
      orderBy: { event_date: 'asc' }
    }),
    prisma.pTSAMeeting.findMany({
      where: {
        scheduled_date: { gte: startDate, lte: endDate },
        status: { not: 'CANCELLED' },
        meeting_type: { not: 'DISCUSSION' },
        OR: [{ location: null }, { location: { not: 'Online Discussion' } }]
      },
      orderBy: { scheduled_date: 'asc' }
    }),
    prisma.sICMeeting.findMany({
      where: {
        scheduled_date: { gte: startDate, lte: endDate },
        status: { not: 'CANCELLED' }
      },
      orderBy: { scheduled_date: 'asc' }
    }),
    prisma.parentTeacherConference.findMany({
      where: {
        conference_date: { gte: startDate, lte: endDate },
        status: { not: 'CANCELLED' }
      },
      orderBy: { conference_date: 'asc' }
    }),
    prisma.exam.findMany({
      where: {
        exam_date: { gte: startDate, lte: endDate },
        status: { in: ['APPROVED', 'COMPLETED'] }
      },
      include: {
        class_subject: {
          include: {
            subject: { select: { subject_name: true } },
            school_class: { select: { class_name: true } }
          }
        }
      },
      orderBy: { exam_date: 'asc' }
    })
  ]);

  const events = [];

  schoolEvents.forEach(event => {
    events.push({
      event_id: `school-${event.event_id}`,
      source: 'SCHOOL_EVENT',
      raw_type: event.event_type,
      title: event.event_name,
      description: event.description || event.event_type.replace(/_/g, ' '),
      event_type: normalizeCalendarEventType(event.event_type),
      date_key: toUtcDateKey(event.event_date),
      start_date: event.event_date,
      end_date: event.event_date,
      start_time: formatTime(event.start_time),
      end_time: formatTime(event.end_time),
      location: event.location || '',
      status: event.status,
      is_all_day: false
    });
  });

  ptsaMeetings.forEach(meeting => {
    events.push({
      event_id: `ptsa-${meeting.meeting_id}`,
      source: 'PTSA_MEETING',
      raw_type: meeting.meeting_type || 'PTSA_MEETING',
      title: meeting.title,
      description: meeting.description || 'PTSA Meeting',
      event_type: 'Meeting',
      date_key: toUtcDateKey(meeting.scheduled_date),
      start_date: meeting.scheduled_date,
      end_date: meeting.scheduled_date,
      start_time: formatTime(meeting.scheduled_time),
      end_time: null,
      location: meeting.location || (meeting.meeting_type === 'ONLINE' ? 'Online' : 'Main Hall'),
      status: meeting.status,
      is_all_day: false
    });
  });

  sicMeetings.forEach(meeting => {
    events.push({
      event_id: `sic-${meeting.meeting_id}`,
      source: 'SIC_MEETING',
      raw_type: meeting.meeting_type || 'SIC_MEETING',
      title: `SIC: ${meeting.title}`,
      description: meeting.description || 'School Improvement Committee Meeting',
      event_type: 'Meeting',
      date_key: toUtcDateKey(meeting.scheduled_date),
      start_date: meeting.scheduled_date,
      end_date: meeting.scheduled_date,
      start_time: formatTime(meeting.scheduled_time),
      end_time: null,
      location: meeting.location || 'Conference Room',
      status: meeting.status,
      is_all_day: false
    });
  });

  conferences.forEach(conf => {
    events.push({
      event_id: `ptc-${conf.conference_id}`,
      source: 'CONFERENCE',
      raw_type: 'PARENT_TEACHER',
      title: conf.title,
      description: `Parent-Teacher Conference (${conf.term}, ${conf.academic_year})`,
      event_type: 'Meeting',
      date_key: toUtcDateKey(conf.conference_date),
      start_date: conf.conference_date,
      end_date: conf.conference_date,
      start_time: formatTime(conf.start_time),
      end_time: formatTime(conf.end_time),
      location: conf.location || '',
      status: conf.status,
      is_all_day: false
    });
  });

  exams.forEach(exam => {
    const className = exam.class_subject?.school_class?.class_name;
    const subjectName = exam.class_subject?.subject?.subject_name;
    const context = [className, subjectName].filter(Boolean).join(' • ');
    events.push({
      event_id: `exam-${exam.exam_id}`,
      source: 'EXAM',
      raw_type: exam.exam_type,
      title: exam.title,
      description: context ? `${exam.exam_type} (${context})` : exam.exam_type,
      event_type: 'Exam',
      date_key: toUtcDateKey(exam.exam_date),
      start_date: exam.exam_date,
      end_date: exam.exam_date,
      start_time: exam.exam_time ? formatTime(exam.exam_time) : null,
      end_time: null,
      location: exam.room || '',
      status: exam.status,
      is_all_day: !exam.exam_time
    });
  });

  return events.sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
}


function normalizeSurveyQuestions(rawQuestions) {
  if (Array.isArray(rawQuestions)) {
    return rawQuestions.map((q, idx) => ({
      question_id: q?.question_id ?? idx + 1,
      question_text: q?.question || q?.question_text || `Question ${idx + 1}`,
      question_type: q?.type || q?.question_type || 'open_ended',
      options: Array.isArray(q?.options) ? q.options : undefined
    }));
  }
  if (rawQuestions && typeof rawQuestions === 'object' && Array.isArray(rawQuestions.items)) {
    return normalizeSurveyQuestions(rawQuestions.items);
  }
  return [];
}


function extractSurveyDescription(rawQuestions) {
  if (Array.isArray(rawQuestions) && rawQuestions[0]?.survey_description) {
    return String(rawQuestions[0].survey_description);
  }
  if (rawQuestions && typeof rawQuestions === 'object' && typeof rawQuestions.description === 'string') {
    return rawQuestions.description;
  }
  return 'Parent feedback survey';
}


function normalizeSurveyAnswers(rawAnswers) {
  const map = {};
  if (Array.isArray(rawAnswers)) {
    rawAnswers.forEach((entry, idx) => {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const key = String(entry.question || entry.question_text || entry.label || `Question ${idx + 1}`);
        const val = entry.answer ?? entry.value ?? entry.rating ?? entry.response ?? '';
        map[key] = typeof val === 'object' ? JSON.stringify(val) : String(val);
      } else {
        map[`Question ${idx + 1}`] = String(entry ?? '');
      }
    });
    return map;
  }
  if (rawAnswers && typeof rawAnswers === 'object') {
    Object.entries(rawAnswers).forEach(([k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const val = v.answer ?? v.value ?? v.rating ?? JSON.stringify(v);
        map[k] = String(val);
      } else if (Array.isArray(v)) {
        map[k] = v.join(', ');
      } else {
        map[k] = String(v ?? '');
      }
    });
  }
  return map;
}


function normalizeComplianceStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLIANT') return 'Compliant';
  if (s === 'NON_COMPLIANT') return 'Non-Compliant';
  if (s === 'PENDING_REVIEW') return 'Pending Review';
  if (s === 'SUBMITTED') return 'Submitted';
  return status || 'Pending';
}


function normalizeFindings(findings) {
  if (!Array.isArray(findings)) return [];
  return findings.map(f => {
    if (typeof f === 'string') return f;
    if (f && typeof f === 'object') {
      return f.summary || f.finding || f.description || f.title || JSON.stringify(f);
    }
    return String(f);
  });
}


function normalizeProposalStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'UNDER_REVIEW') return 'Under Review';
  if (s === 'ACCEPTED' || s === 'APPROVED') return 'Approved';
  if (s === 'IMPLEMENTED') return 'Implemented';
  if (s === 'REJECTED') return 'Rejected';
  return 'Pending';
}


function parseDiscussionCategory(meeting) {
  if (meeting.meeting_link && meeting.meeting_link.startsWith('category:')) {
    return meeting.meeting_link.slice('category:'.length) || 'General';
  }
  return 'General';
}

module.exports = {
  path,
  fs,
  crypto,
  PDFDocument,
  prisma,
  logError,
  sendMeetingInvitationEmail,
  isEmailConfigured,
  reportsDir,
  DEFAULT_PTSA_NOTIFICATION_PREFERENCES,
  resolveAcademicYear,
  resolveSIP,
  toTimeValue,
  buildMeetingLink,
  formatTime,
  buildPdfFile,
  isValidNotificationPreferences,
  normalizeNotificationPreferences,
  getPtsaRepId,
  getAcademicClassId,
  encodeMeetingDescription,
  decodeMeetingDescription,
  buildSchoolPerformanceContent,
  buildPTSAActivityContent,
  normalizeFeedbackStatus,
  resolvePtsaUserId,
  toUtcDateKey,
  normalizeCalendarEventType,
  fetchCalendarRange,
  normalizeSurveyQuestions,
  extractSurveyDescription,
  normalizeSurveyAnswers,
  normalizeComplianceStatus,
  normalizeFindings,
  normalizeProposalStatus,
  parseDiscussionCategory,
  AGENDA_MARKER,
  DISCUSSION_MSG_PREFIX,
};
