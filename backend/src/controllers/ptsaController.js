const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { sendMeetingInvitationEmail, isEmailConfigured } = require('../config/mailer');

const reportsDir = path.join(__dirname, '../../reports');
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
  const [hours, minutes] = String(time || '00:00').split(':').map((part) => Number(part));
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

/**
 * Get PTSA Dashboard
 * GET /api/ptsa/dashboard
 */
async function getPtsaDashboard(req, res) {
  try {
    // Get total students
    const totalStudents = await prisma.student.count();

    // Get upcoming PTSA meetings
    const upcomingMeetings = await prisma.pTSAMeeting.count({
      where: {
        scheduled_date: { gte: new Date() },
        status: 'SCHEDULED'
      }
    });

    // Get pending PTSA feedback
    const pendingFeedback = await prisma.pTSAFeedback.count({
      where: { status: 'PENDING' }
    });

    // Get active discussions
    const activeDiscussions = await prisma.discussion?.count
      ? await prisma.discussion.count({ where: { status: 'ACTIVE' } })
      : await prisma.pTSAMeeting.count({ where: { status: 'SCHEDULED' } });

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
        scheduled_date: { gte: new Date() }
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
    const { full_name, email, phone_number, preferred_language } = req.body;
    if (
      typeof full_name !== 'string' || !full_name.trim() ||
      typeof email !== 'string' || !email.includes('@') ||
      (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') ||
      (preferred_language !== undefined && typeof preferred_language !== 'string')
    ) {
      return res.status(400).json({ error: 'Invalid profile data' });
    }

    const user = await prisma.user.update({
      where: { user_id: req.user.user_id },
      data: {
        full_name: full_name.trim(),
        email: email.trim(),
        ...(phone_number !== undefined && { phone_number }),
        ...(preferred_language !== undefined && { preferred_language })
      },
      select: {
        user_id: true,
        full_name: true,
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
      (notification_preferences !== undefined && !isValidNotificationPreferences(notification_preferences))
    ) {
      return res.status(400).json({ error: 'Invalid PTSA profile data' });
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

/**
 * Get available academic classes
 * GET /api/ptsa/academic/classes
 */
async function getAcademicClasses(req, res) {
  try {
    const classes = await prisma.schoolClass.findMany({
      select: {
        class_id: true,
        class_name: true,
        grade_level: true,
        academic_year: true
      },
      orderBy: [
        { academic_year: 'desc' },
        { class_name: 'asc' }
      ]
    });

    res.json(classes);
  } catch (error) {
    logError('Error fetching academic classes:', error);
    res.status(500).json({ error: 'Failed to fetch academic classes' });
  }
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

/**
 * Get Academic Grade Summaries
 * GET /api/ptsa/academic/grade-summaries
 */
async function getAcademicGradeSummaries(req, res) {
  try {
    const classId = getAcademicClassId(req, res);
    if (classId === undefined) return;

    const grades = await prisma.studentMark.findMany({
      where: classId ? { class_subject: { class_id: classId } } : undefined,
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    const summaries = new Map();

    grades.forEach(mark => {
      const schoolClass = mark.class_subject.school_class;
      const gradeLevel = schoolClass.grade_level;
      const subjectName = mark.class_subject.subject.subject_name;
      const score = parseFloat(mark.score);
      const key = `${schoolClass.class_id}:${subjectName}`;

      const existing = summaries.get(key);
      if (existing) {
        existing.total_score += score;
        existing.count += 1;
        existing.students.add(mark.student_id);
      } else {
        summaries.set(key, {
          class_id: schoolClass.class_id,
          class_name: schoolClass.class_name,
          grade_level: gradeLevel,
          subject: subjectName,
          total_score: score,
          count: 1,
          students: new Set([mark.student_id])
        });
      }
    });

    const result = Array.from(summaries.values()).map(s => ({
      class_id: s.class_id,
      class_name: s.class_name,
      grade_level: s.grade_level,
      subject: s.subject,
      average_grade: s.count > 0 ? s.total_score / s.count : 0,
      student_count: s.students.size
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching grade summaries:', error);
    res.status(500).json({ error: 'Failed to fetch grade summaries' });
  }
}

/**
 * Get Grade Distributions
 * GET /api/ptsa/academic/grade-distributions
 */
async function getGradeDistributions(req, res) {
  try {
    const classId = getAcademicClassId(req, res);
    if (classId === undefined) return;

    const grades = await prisma.studentMark.findMany({
      where: classId ? { class_subject: { class_id: classId } } : undefined,
      include: { class_subject: { include: { school_class: true } } }
    });

    const distributions = new Map();

    grades.forEach(mark => {
      const schoolClass = mark.class_subject.school_class;
      const score = parseFloat(mark.score);
      let letterGrade = 'F';

      if (score >= 90) letterGrade = 'A';
      else if (score >= 80) letterGrade = 'B';
      else if (score >= 70) letterGrade = 'C';
      else if (score >= 60) letterGrade = 'D';

      if (!distributions.has(schoolClass.class_id)) {
        distributions.set(schoolClass.class_id, {
          class_id: schoolClass.class_id,
          class_name: schoolClass.class_name,
          grade_level: schoolClass.grade_level,
          a_count: 0,
          b_count: 0,
          c_count: 0,
          d_count: 0,
          f_count: 0
        });
      }

      const distribution = distributions.get(schoolClass.class_id);
      if (letterGrade === 'A') distribution.a_count++;
      else if (letterGrade === 'B') distribution.b_count++;
      else if (letterGrade === 'C') distribution.c_count++;
      else if (letterGrade === 'D') distribution.d_count++;
      else distribution.f_count++;
    });

    res.json(Array.from(distributions.values()));
  } catch (error) {
    logError('Error fetching grade distributions:', error);
    res.status(500).json({ error: 'Failed to fetch grade distributions' });
  }
}

/**
 * Get Attendance Summaries
 * GET /api/ptsa/academic/attendance-summaries
 */
async function getAttendanceSummaries(req, res) {
  try {
    const classId = getAcademicClassId(req, res);
    if (classId === undefined) return;

    const attendance = await prisma.attendanceRecord.findMany({
      where: classId ? { class_id: classId } : undefined,
      include: {
        student: true,
        school_class: true
      }
    });

    const summaries = new Map();

    attendance.forEach(record => {
      const schoolClass = record.school_class;
      if (!summaries.has(schoolClass.class_id)) {
        summaries.set(schoolClass.class_id, {
          class_id: schoolClass.class_id,
          class_name: schoolClass.class_name,
          grade_level: schoolClass.grade_level,
          present: 0,
          total: 0,
          students: new Set()
        });
      }
      const summary = summaries.get(schoolClass.class_id);
      summary.total++;
      if (record.status === 'PRESENT') {
        summary.present++;
      }
      summary.students.add(record.student.student_id);
    });

    const result = Array.from(summaries.values()).map(data => ({
      class_id: data.class_id,
      class_name: data.class_name,
      grade_level: data.grade_level,
      attendance_rate: data.total > 0 ? (data.present / data.total) * 100 : 0,
      total_students: data.students.size
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching attendance summaries:', error);
    res.status(500).json({ error: 'Failed to fetch attendance summaries' });
  }
}

/**
 * Get Conduct Summaries
 * GET /api/ptsa/academic/conduct-summaries
 */
async function getConductSummaries(req, res) {
  try {
    const classId = getAcademicClassId(req, res);
    if (classId === undefined) return;

    const conduct = await prisma.conductGrade.findMany({
      where: classId ? { student: { is: { current_class_id: classId } } } : undefined,
      include: {
        student: { include: { current_class: true } }
      }
    });

    const summaries = new Map();

    conduct.forEach(record => {
      const schoolClass = record.student?.current_class;
      const grade = typeof record.grade === 'string' ? record.grade.trim().toUpperCase() : '';

      if (!schoolClass || !grade) return;

      if (!summaries.has(schoolClass.class_id)) {
        summaries.set(schoolClass.class_id, {
          class_id: schoolClass.class_id,
          class_name: schoolClass.class_name,
          grade_level: schoolClass.grade_level,
          excellent_count: 0,
          good_count: 0,
          needs_improvement_count: 0
        });
      }
      const summary = summaries.get(schoolClass.class_id);

      if (grade === 'EXCELLENT') summary.excellent_count++;
      else if (grade === 'GOOD' || grade === 'SATISFACTORY') summary.good_count++;
      else summary.needs_improvement_count++;
    });

    res.json(Array.from(summaries.values()));
  } catch (error) {
    logError('Error fetching conduct summaries:', error);
    res.status(500).json({ error: 'Failed to fetch conduct summaries' });
  }
}

/**
 * Get National Exam Results
 * GET /api/ptsa/academic/national-exam-results
 */
async function getNationalExamResults(req, res) {
  try {
    const examResults = await prisma.nationalExamResult.findMany({
      orderBy: { exam_year: 'desc' },
      select: {
        exam_type: true,
        exam_year: true,
        percentage: true
      }
    });

    const summaries = new Map();
    examResults.forEach(exam => {
      const key = `${exam.exam_type}:${exam.exam_year}`;
      const summary = summaries.get(key) || {
        exam_type: exam.exam_type,
        year: exam.exam_year,
        total_percentage: 0,
        student_count: 0,
        passing_count: 0
      };
      const percentage = exam.percentage === null ? null : Number(exam.percentage);
      if (percentage !== null && Number.isFinite(percentage)) {
        summary.total_percentage += percentage;
        summary.student_count++;
        if (percentage >= 50) summary.passing_count++;
      }
      summaries.set(key, summary);
    });

    const result = Array.from(summaries.values()).map(exam => ({
      exam_type: exam.exam_type,
      year: exam.year,
      school_average: exam.student_count ? exam.total_percentage / exam.student_count : 0,
      national_average: null,
      pass_rate: exam.student_count ? (exam.passing_count / exam.student_count) * 100 : 0
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching national exam results:', error);
    res.status(500).json({ error: 'Failed to fetch national exam results' });
  }
}

/**
 * Get Performance Trends
 * GET /api/ptsa/academic/performance-trends
 */
async function getPerformanceTrends(req, res) {
  try {
    const currentYear = new Date().getFullYear();
    const classId = getAcademicClassId(req, res);
    if (classId === undefined) return;

    const grades = await prisma.studentMark.findMany({
      where: {
        ...(classId ? { class_subject: { class_id: classId } } : {}),
        graded_at: { gte: new Date(currentYear - 2, 0, 1) }
      },
      include: {
        class_subject: {
          include: {
            subject: true,
            school_class: true
          }
        }
      }
    });

    const trends = new Map();

    grades.forEach(mark => {
      const schoolClass = mark.class_subject.school_class;
      const subjectName = mark.class_subject.subject.subject_name;
      const score = parseFloat(mark.score);
      const year = mark.graded_at.getFullYear();
      const key = `${schoolClass.class_id}:${subjectName}`;

      if (!trends.has(key)) {
        trends.set(key, {
          class_id: schoolClass.class_id,
          class_name: schoolClass.class_name,
          subject: subjectName,
          years: new Map()
        });
      }

      const trend = trends.get(key);
      const yearSummary = trend.years.get(year) || { total: 0, count: 0 };
      yearSummary.total += score;
      yearSummary.count += 1;
      trend.years.set(year, yearSummary);
    });

    const result = [];

    trends.forEach(trend => {
      trend.years.forEach((data, year) => {
        result.push({
          class_id: trend.class_id,
          class_name: trend.class_name,
          subject: trend.subject,
          year,
          average_score: data.count > 0 ? data.total / data.count : 0
        });
      });
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching performance trends:', error);
    res.status(500).json({ error: 'Failed to fetch performance trends' });
  }
}

/**
 * Get Budget Summary
 * GET /api/ptsa/financial/budget-summary
 */
async function getBudgetSummary(req, res) {
  try {
    const fiscalYear = await resolveAcademicYear();

    let budget = await prisma.budget.findFirst({
      where: { academic_year: fiscalYear }
    });

    if (!budget) {
      budget = await prisma.budget.findFirst({
        orderBy: { academic_year: 'desc' }
      });
    }

    // Income added on the finance page is not linked to a budget, so sum all income.
    const totalIncome = await prisma.incomeTransaction.aggregate({
      _sum: { amount: true }
    });

    const incomeAmount = parseFloat(totalIncome._sum.amount || 0);
    const expenditureAmount = budget ? parseFloat(budget.spent_amount) : 0;

    res.json({
      fiscal_year: budget?.academic_year || fiscalYear,
      total_income: incomeAmount,
      total_expenditure: expenditureAmount,
      balance: incomeAmount - expenditureAmount
    });
  } catch (error) {
    logError('Error fetching budget summary:', error);
    res.status(500).json({ error: 'Failed to fetch budget summary' });
  }
}

/**
 * Get Expenditure Breakdown
 * GET /api/ptsa/financial/expenditure-breakdown
 */
async function getExpenditureBreakdown(req, res) {
  try {
    const fiscalYear = await resolveAcademicYear();

    let budget = await prisma.budget.findFirst({
      where: { academic_year: fiscalYear }
    });

    if (!budget) {
      budget = await prisma.budget.findFirst({
        orderBy: { academic_year: 'desc' }
      });
    }

    if (!budget) {
      return res.json([]);
    }

    const expenditures = await prisma.expenditure.findMany({
      where: { budget_id: budget.budget_id }
    });

    const breakdown = {};

    expenditures.forEach(exp => {
      if (!breakdown[exp.category]) {
        breakdown[exp.category] = 0;
      }
      breakdown[exp.category] += parseFloat(exp.amount);
    });

    const total = Object.values(breakdown).reduce((sum, val) => sum + val, 0);

    const result = Object.entries(breakdown).map(([category, amount]) => ({
      category,
      amount,
      percentage: total > 0 ? (amount / total) * 100 : 0
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching expenditure breakdown:', error);
    res.status(500).json({ error: 'Failed to fetch expenditure breakdown' });
  }
}

/**
 * Get PTSA Funds
 * GET /api/ptsa/financial/ptsa-funds
 */
async function getPTSAFunds(req, res) {
  try {
    const transactions = await prisma.pTSAFundTransaction.findMany({
      orderBy: { transaction_date: 'desc' }
    });

    const funds = {};

    transactions.forEach(tx => {
      const amount = parseFloat(tx.amount);
      if (tx.transaction_type === 'CONTRIBUTION') {
        if (!funds.contributions) funds.contributions = 0;
        funds.contributions += amount;
      } else if (tx.transaction_type === 'EXPENSE') {
        if (!funds.expenses) funds.expenses = 0;
        funds.expenses += amount;
      }
    });

    const totalContributions = funds.contributions || 0;
    const totalUsed = funds.expenses || 0;
    const remaining = totalContributions - totalUsed;

    res.json([
      {
        fund_id: 1,
        fund_name: 'PTSA General Fund',
        total_contributions: totalContributions,
        total_used: totalUsed,
        remaining_balance: remaining,
        description: 'General PTSA contributions and expenditures'
      }
    ]);
  } catch (error) {
    logError('Error fetching PTSA funds:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA funds' });
  }
}

/**
 * Get Procurement Reports
 * GET /api/ptsa/financial/procurement-reports
 */
async function getProcurementReports(req, res) {
  try {
    const purchaseRequests = await prisma.purchaseRequest.findMany({
      where: { status: { in: ['APPROVED', 'ORDERED', 'RECEIVED'] } },
      orderBy: { created_at: 'desc' },
      take: 20,
      include: {
        supplier: true
      }
    });

    const result = purchaseRequests.map((pr, index) => ({
      procurement_id: pr.request_id,
      item_name: pr.item_name,
      category: pr.category,
      amount: parseFloat(pr.total_cost || 0),
      purchase_date: pr.created_at,
      vendor: pr.supplier?.supplier_name || 'Unknown',
      status: pr.status === 'RECEIVED' ? 'Completed' : pr.status
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching procurement reports:', error);
    res.status(500).json({ error: 'Failed to fetch procurement reports' });
  }
}

/**
 * Submit Budget Advisory
 * POST /api/ptsa/financial/budget-advisory
 */
async function submitBudgetAdvisory(req, res) {
  try {
    const { advisory } = req.body;

    if (!advisory || !advisory.trim()) {
      return res.status(400).json({ error: 'Advisory text is required' });
    }

    const currentYear = new Date().getFullYear();
    const fiscalYear = `${currentYear}-${currentYear + 1}`;

    const budget = await prisma.budget.findFirst({
      where: { academic_year: fiscalYear }
    });

    const budgetId = budget ? budget.budget_id : null;

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.budgetAdvisory.create({
      data: {
        submitted_by: user.user_id,
        budget_id: budgetId,
        recommendation: advisory,
        priority: 'MEDIUM',
        status: 'PENDING'
      }
    });

    res.json({ success: true, message: 'Budget advisory submitted successfully' });
  } catch (error) {
    logError('Error submitting budget advisory:', error);
    res.status(500).json({ error: 'Failed to submit budget advisory' });
  }
}

/**
 * Get School Improvement Plan
 * GET /api/ptsa/sic/improvement-plan
 */
async function getSchoolImprovementPlan(req, res) {
  try {
    const fiscalYear = await resolveAcademicYear();
    const sip = await resolveSIP();

    if (!sip) {
      return res.json(null);
    }

    const goals = sip.goals ? (Array.isArray(sip.goals) ? sip.goals : []) : [];

    res.json({
      plan_id: sip.sip_id,
      title: sip.plan_name,
      description: goals.length > 0 ? goals[0] : 'School improvement plan for ' + fiscalYear,
      goals: goals.slice(1),
      start_date: sip.submitted_at || new Date().toISOString(),
      end_date: sip.approved_at || new Date().toISOString(),
      status: sip.status === 'APPROVED' ? 'Active' : 'Draft'
    });
  } catch (error) {
    logError('Error fetching school improvement plan:', error);
    res.status(500).json({ error: 'Failed to fetch school improvement plan' });
  }
}

/**
 * Get SIP Progress
 * GET /api/ptsa/sic/progress
 */
async function getSIPProgress(req, res) {
  try {
    const academicYear = await resolveAcademicYear();
    const resolved = await resolveSIP();

    const sip = resolved
      ? await prisma.schoolImprovementPlan.findUnique({
          where: { sip_id: resolved.sip_id },
          include: { progress_items: true }
        })
      : null;

    if (!sip) {
      return res.json([]);
    }

    const actionItems = sip.action_items ? (Array.isArray(sip.action_items) ? sip.action_items : []) : [];

    const result = actionItems.map((item, index) => {
      const progressItem = sip.progress_items.find(p => p.action_item_id === String(index));
      return {
        initiative_id: index + 1,
        initiative_name: typeof item === 'object' ? item.title || 'Initiative' : item,
        description: typeof item === 'object' ? item.description || '' : '',
        status: progressItem ? progressItem.status : 'Not Started',
        completion_percentage: progressItem ? progressItem.progress_percentage : 0,
        target_date: sip.approved_at || new Date().toISOString()
      };
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching SIP progress:', error);
    res.status(500).json({ error: 'Failed to fetch SIP progress' });
  }
}

/**
 * Get SIC Meeting Minutes
 * GET /api/ptsa/sic/meeting-minutes
 */
async function getSICMeetingMinutes(req, res) {
  try {
    const meetings = await prisma.sICMeeting.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { scheduled_date: 'desc' },
      take: 10,
      include: {
        minutes: true
      }
    });

    const result = meetings.map(meeting => {
      const minutes = meeting.minutes;
      const actionItems = minutes?.action_items ? (Array.isArray(minutes.action_items) ? minutes.action_items : []) : [];
      const decisions = minutes?.decisions ? (Array.isArray(minutes.decisions) ? minutes.decisions : []) : [];

      return {
        meeting_id: meeting.meeting_id,
        meeting_date: meeting.scheduled_date,
        title: meeting.title,
        summary: minutes?.content || 'No minutes available',
        key_decisions: decisions,
        action_items: actionItems
      };
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching SIC meeting minutes:', error);
    res.status(500).json({ error: 'Failed to fetch SIC meeting minutes' });
  }
}

/**
 * Get Annual Reports
 * GET /api/ptsa/sic/annual-reports
 */
async function getAnnualReports(req, res) {
  try {
    const reports = await prisma.annualSchoolReport.findMany({
      orderBy: { academic_year: 'desc' },
      take: 5
    });

    const result = reports.map(report => {
      const reportData = report.report_data || {};
      const year = parseInt(report.academic_year.split('-')[0]);

      return {
        report_id: report.report_id,
        year: year,
        academic_summary: reportData.academic_summary || 'Academic performance data available',
        financial_summary: reportData.financial_summary || 'Financial data available',
        infrastructure_summary: reportData.infrastructure_summary || 'Infrastructure data available',
        recommendations: reportData.recommendations ? (Array.isArray(reportData.recommendations) ? reportData.recommendations : [reportData.recommendations]) : [],
        generated_at: report.created_at
      };
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching annual reports:', error);
    res.status(500).json({ error: 'Failed to fetch annual reports' });
  }
}

/**
 * Submit SIP Feedback
 * POST /api/ptsa/sic/feedback
 */
async function submitSIPFeedback(req, res) {
  try {
    const { feedback } = req.body;

    if (!feedback || !feedback.trim()) {
      return res.status(400).json({ error: 'Feedback text is required' });
    }

    const sip = await resolveSIP();

    if (!sip) {
      return res.status(400).json({ error: 'No school improvement plan is available for feedback' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.sIPFeedback.create({
      data: {
        sip_id: sip.sip_id,
        submitted_by: user.user_id,
        feedback: feedback
      }
    });

    res.json({ success: true, message: 'Feedback submitted successfully' });
  } catch (error) {
    logError('Error submitting SIP feedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
}

/**
 * Get All PTSA Meetings (Full Details)
 * GET /api/ptsa/meetings
 */
async function getPtsaMeetingsFull(req, res) {
  try {
    const meetings = await prisma.pTSAMeeting.findMany({
      orderBy: { scheduled_date: 'desc' },
      take: 20
    });

    res.json(meetings.map(m => ({
      meeting_id: m.meeting_id,
      title: m.title,
      description: m.description || '',
      date: m.scheduled_date,
      time: formatTime(m.scheduled_time),
      location: m.location || 'Main Hall',
      meeting_type: m.meeting_type || 'IN_PERSON',
      meeting_link: m.meeting_link || null,
      agenda: [],
      status: m.status === 'SCHEDULED' ? 'Upcoming' : m.status === 'COMPLETED' ? 'Completed' : m.status,
      created_at: m.created_at
    })));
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

    if (!title || !date || !time) {
      return res.status(400).json({ error: 'Title, date, and time are required' });
    }

    const meetingType = meeting_type === 'ONLINE' ? 'ONLINE' : 'IN_PERSON';
    const link = meetingType === 'ONLINE'
      ? (String(meeting_link || '').trim() || buildMeetingLink())
      : null;

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const meeting = await prisma.pTSAMeeting.create({
      data: {
        title,
        description,
        scheduled_date: new Date(date),
        scheduled_time: toTimeValue(time),
        location: meetingType === 'ONLINE' ? (location || 'Online') : location,
        meeting_type: meetingType,
        meeting_link: link,
        created_by: user.user_id,
        status: 'SCHEDULED'
      }
    });

    res.json({ success: true, meeting_id: meeting.meeting_id, meeting_link: link });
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
 * Upload Meeting Minutes
 * POST /api/ptsa/meetings/minutes
 */
async function uploadMeetingMinutes(req, res) {
  try {
    const { meeting_id, content, action_items } = req.body;

    if (!meeting_id || !content) {
      return res.status(400).json({ error: 'Meeting ID and content are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.pTSAMeetingMinutes.create({
      data: {
        meeting_id,
        content,
        action_items,
        created_by: user.user_id
      }
    });

    res.json({ success: true, message: 'Meeting minutes uploaded successfully' });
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
        await prisma.notification.create({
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
            }
          }
        });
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

/**
 * Get Reports
 * GET /api/ptsa/reports
 */
async function getReports(req, res) {
  try {
    const reports = await prisma.report.findMany({
      orderBy: { generated_at: 'desc' },
      take: 20
    });

    const result = reports.map(r => ({
      report_id: r.report_id,
      title: r.title,
      type: r.data?.type === 'ptsa_activity' ? 'PTSA Activity' : 'School Performance',
      description: r.data?.academic_year ? `Academic year ${r.data.academic_year}` : 'Generated report',
      generated_at: r.generated_at,
      has_file: Boolean(r.data?.file_path),
      file_url: r.data?.file_path ? `/api/ptsa/reports/${r.report_id}/download` : null
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching reports:', error);
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
}

/**
 * Get PTSA Activities
 * GET /api/ptsa/reports/ptsa-activities
 */
async function getPTSAActivities(req, res) {
  try {
    const meetings = await prisma.pTSAMeeting.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { scheduled_date: 'desc' },
      take: 10
    });

    const feedback = await prisma.pTSAFeedback.findMany({
      orderBy: { submitted_at: 'desc' },
      take: 10
    });

    const result = [];

    meetings.forEach((meeting, index) => {
      result.push({
        activity_id: index + 1,
        activity_type: 'Meeting',
        description: meeting.title,
        date: meeting.scheduled_date,
        participants: 0,
        outcome: 'Completed'
      });
    });

    feedback.forEach((fb, index) => {
      result.push({
        activity_id: meetings.length + index + 1,
        activity_type: 'Feedback',
        description: fb.subject,
        date: fb.submitted_at,
        participants: 1,
        outcome: fb.status
      });
    });

    res.json(result);
  } catch (error) {
    logError('Error fetching PTSA activities:', error);
    res.status(500).json({ error: 'Failed to fetch PTSA activities' });
  }
}

/**
 * Generate School Performance Report
 * POST /api/ptsa/reports/school-performance
 */
async function generateSchoolPerformanceReport(req, res) {
  try {
    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const currentYear = new Date().getFullYear();
    const fiscalYear = `${currentYear}-${currentYear + 1}`;
    const generatedAt = new Date();

    // --- Gather real data ---
    const [students, classes, attendance, marks] = await Promise.all([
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
        select: { score: true, letter_grade: true, class_subject: { select: { subject: { select: { subject_name: true } } } } }
      })
    ]);

    const attendanceTotal = attendance.reduce((s, a) => s + a._count._all, 0);
    const present = attendance.find(a => a.status === 'PRESENT')?._count._all || 0;
    const attendanceRate = attendanceTotal > 0 ? ((present / attendanceTotal) * 100).toFixed(1) : '0.0';

    const marksBySubject = {};
    for (const m of marks) {
      const name = m.class_subject?.subject?.subject_name || 'Unknown';
      marksBySubject[name] = marksBySubject[name] || { total: 0, count: 0 };
      marksBySubject[name].total += parseFloat(m.score);
      marksBySubject[name].count += 1;
    }
    const subjectLines = Object.entries(marksBySubject)
      .map(([name, v]) => `${name}: avg ${(v.total / v.count).toFixed(1)} (${v.count} marks)`)
      .sort();

    const classLines = classes.map(c =>
      `${c.class_name} (${c.academic_year}) — Grade ${c.grade_level ?? 'N/A'}: ${c._count.students} students`
    );

    const fileName = `school-performance-${Date.now()}.pdf`;
    const filePath = await buildPdfFile({
      title: 'School Performance Report',
      subtitle: `${fiscalYear} · Generated ${generatedAt.toLocaleDateString()}`,
      fileName,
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
      ]
    });

    await prisma.report.create({
      data: {
        generated_by: user.user_id,
        title: `School Performance Report - ${fiscalYear}`,
        data: {
          type: 'school_performance',
          academic_year: fiscalYear,
          generated_at: generatedAt.toISOString(),
          file_path: fileName,
          summary: { students, classes: classes.length, attendance_rate: attendanceRate }
        }
      }
    });

    res.json({ success: true, message: 'School performance report generated successfully' });
  } catch (error) {
    logError('Error generating school performance report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

/**
 * Generate PTSA Activity Report
 * POST /api/ptsa/reports/ptsa-activity
 */
async function generatePTSAActivityReport(req, res) {
  try {
    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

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

    const fileName = `ptsa-activity-${Date.now()}.pdf`;
    const filePath = await buildPdfFile({
      title: 'PTSA Activity Report',
      subtitle: `${fiscalYear} · Generated ${generatedAt.toLocaleDateString()}`,
      fileName,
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
      ]
    });

    await prisma.report.create({
      data: {
        generated_by: user.user_id,
        title: `PTSA Activity Report - ${fiscalYear}`,
        data: {
          type: 'ptsa_activity',
          academic_year: fiscalYear,
          generated_at: generatedAt.toISOString(),
          file_path: fileName,
          summary: {
            meetings: meetings.length,
            contributions,
            expenses,
            balance,
            announcements
          }
        }
      }
    });

    res.json({ success: true, message: 'PTSA activity report generated successfully' });
  } catch (error) {
    logError('Error generating PTSA activity report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
}

/**
 * Download Report
 * GET /api/ptsa/reports/:id/download
 */
async function downloadReport(req, res) {
  try {
    const { id } = req.params;

    const report = await prisma.report.findUnique({
      where: { report_id: parseInt(id) }
    });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    const fileName = report.data?.file_path;
    if (!fileName) {
      return res.status(404).json({ error: 'No file is available for this report.' });
    }

    const filePath = path.join(reportsDir, path.basename(fileName));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Report file is missing from storage.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.title.replace(/[^\w\- ]+/g, '')}.pdf"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    logError('Error downloading report:', error);
    res.status(500).json({ error: 'Failed to download report' });
  }
}

/**
 * Get Feedback Items
 * GET /api/ptsa/feedback
 */
async function getFeedbackItems(req, res) {
  try {
    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const feedback = await prisma.pTSAFeedback.findMany({
      where: { submitted_by: user.user_id },
      orderBy: { submitted_at: 'desc' },
      take: 20
    });

    const result = feedback.map(f => ({
      feedback_id: f.feedback_id,
      recipient: 'Principal',
      recipient_role: 'Principal',
      subject: f.subject,
      message: f.feedback,
      category: f.category || 'General',
      status: f.status,
      submitted_date: f.submitted_at,
      response: f.response
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching feedback items:', error);
    res.status(500).json({ error: 'Failed to fetch feedback items' });
  }
}

/**
 * Submit Feedback
 * POST /api/ptsa/feedback
 */
async function submitFeedbackItem(req, res) {
  try {
    const { recipient, recipient_role, subject, message, category } = req.body;

    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.pTSAFeedback.create({
      data: {
        submitted_by: user.user_id,
        category: category || 'General',
        subject,
        feedback: message,
        status: 'PENDING'
      }
    });

    res.json({ success: true, message: 'Feedback submitted successfully' });
  } catch (error) {
    logError('Error submitting feedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
}

/**
 * Update Feedback Item
 * PUT /api/ptsa/feedback-items/:id
 */
async function updateFeedbackItem(req, res) {
  try {
    const feedbackId = parseInt(req.params.id);
    const { subject, message, category } = req.body;

    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required' });
    }

    const feedback = await prisma.pTSAFeedback.findUnique({
      where: { feedback_id: feedbackId }
    });

    if (!feedback) {
      return res.status(404).json({ error: 'Feedback not found' });
    }

    if (feedback.submitted_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only edit your own feedback' });
    }

    const updated = await prisma.pTSAFeedback.update({
      where: { feedback_id: feedbackId },
      data: {
        subject,
        feedback: message,
        category: category || feedback.category
      }
    });

    res.json({
      feedback_id: updated.feedback_id,
      subject: updated.subject,
      message: updated.feedback,
      category: updated.category,
      status: updated.status,
      submitted_date: updated.submitted_at
    });
  } catch (error) {
    logError('Error updating feedback:', error);
    res.status(500).json({ error: 'Failed to update feedback' });
  }
}

/**
 * Delete Feedback Item
 * DELETE /api/ptsa/feedback-items/:id
 */
async function deleteFeedbackItem(req, res) {
  try {
    const feedbackId = parseInt(req.params.id);

    const feedback = await prisma.pTSAFeedback.findUnique({
      where: { feedback_id: feedbackId }
    });

    if (!feedback) {
      return res.status(404).json({ error: 'Feedback not found' });
    }

    if (feedback.submitted_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete your own feedback' });
    }

    await prisma.pTSAFeedback.delete({ where: { feedback_id: feedbackId } });

    res.json({ success: true, message: 'Feedback deleted successfully' });
  } catch (error) {
    logError('Error deleting feedback:', error);
    res.status(500).json({ error: 'Failed to delete feedback' });
  }
}

/**
 * Get Announcements
 * GET /api/ptsa/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const [announcements, schoolAnnouncements, alerts] = await Promise.all([
      prisma.pTSAAnnouncement.findMany({
        include: {
          created_by_user: true
        },
        orderBy: { published_at: 'desc' },
        take: 20
      }),
      // Principal/school announcements targeted at ALL or PARENTS
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expire_date: null }, { expire_date: { gte: new Date() } }]
        },
        orderBy: { created_at: 'desc' },
        take: 20
      }),
      // Urgent alerts targeted at ALL or PARENTS
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'PARENTS'] },
          OR: [{ expires_at: null }, { expires_at: { gte: new Date() } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const creatorIds = [...new Set([
      ...schoolAnnouncements.map(a => a.created_by),
      ...alerts.map(a => a.created_by),
    ].filter(Boolean))];
    const creators = await prisma.user.findMany({
      where: { user_id: { in: creatorIds } },
      select: { user_id: true, full_name: true }
    });
    const creatorMap = new Map(creators.map(u => [u.user_id, u.full_name]));

    const result = [
      ...announcements.map(a => ({
        announcement_id: a.announcement_id,
        title: a.title,
        message: a.content,
        created_by: a.created_by_user?.full_name || 'PTSA',
        created_by_role: 'PTSA',
        created_at: a.published_at,
        target_audience: 'ALL',
        priority: 'General',
        is_active: a.is_active
      })),
      ...schoolAnnouncements.map(a => ({
        announcement_id: `sa-${a.announcement_id}`,
        title: a.title,
        message: a.content,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_by_role: 'School',
        created_at: a.publish_date || a.created_at,
        target_audience: a.target_audience,
        priority: a.is_urgent ? 'Urgent' : 'General',
        is_active: true
      })),
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        message: a.message,
        created_by: creatorMap.get(a.created_by) || 'School',
        created_by_role: 'School',
        created_at: a.sent_at,
        target_audience: a.target_audience,
        priority: a.severity === 'CRITICAL' || a.severity === 'HIGH' ? 'Urgent' : 'Important',
        is_active: true
      }))
    ].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 30);

    res.json(result);
  } catch (error) {
    logError('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}

/**
 * Post Announcement
 * POST /api/ptsa/announcements
 */
async function postAnnouncement(req, res) {
  try {
    const { title, message, target_audience } = req.body;

    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    await prisma.pTSAAnnouncement.create({
      data: {
        title,
        content: message,
        created_by: user.user_id
      }
    });

    res.json({ success: true, message: 'Announcement posted successfully' });
  } catch (error) {
    logError('Error posting announcement:', error);
    res.status(500).json({ error: 'Failed to post announcement' });
  }
}

/**
 * Update Announcement
 * PUT /api/ptsa/announcements/:id
 */
async function updateAnnouncement(req, res) {
  try {
    const announcementId = parseInt(req.params.id);
    const { title, message } = req.body;

    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required' });
    }

    const announcement = await prisma.pTSAAnnouncement.findUnique({
      where: { announcement_id: announcementId }
    });

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    if (announcement.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only edit your own announcements' });
    }

    const updated = await prisma.pTSAAnnouncement.update({
      where: { announcement_id: announcementId },
      data: { title, content: message }
    });

    res.json({ success: true, announcement_id: updated.announcement_id });
  } catch (error) {
    logError('Error updating announcement:', error);
    res.status(500).json({ error: 'Failed to update announcement' });
  }
}

/**
 * Delete Announcement
 * DELETE /api/ptsa/announcements/:id
 */
async function deleteAnnouncement(req, res) {
  try {
    const announcementId = parseInt(req.params.id);

    const announcement = await prisma.pTSAAnnouncement.findUnique({
      where: { announcement_id: announcementId }
    });

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    if (announcement.created_by !== req.user.user_id) {
      return res.status(403).json({ error: 'You can only delete your own announcements' });
    }

    await prisma.pTSAAnnouncement.delete({ where: { announcement_id: announcementId } });

    res.json({ success: true, message: 'Announcement deleted successfully' });
  } catch (error) {
    logError('Error deleting announcement:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
}

/**
 * Get Grievances
 * GET /api/ptsa/grievances
 */
async function getGrievances(req, res) {
  try {
    const grievances = await prisma.grievance.findMany({
      orderBy: { submitted_at: 'desc' },
      take: 50
    });

    const result = grievances.map(g => ({
      grievance_id: g.grievance_id,
      category: g.category,
      description: g.description,
      status: g.status,
      submitted_date: g.submitted_at,
      submitted_by: 'Parent/Student',
      anonymous: g.submitted_anonymously,
      resolution_notes: g.resolution,
      escalated_to: g.escalated_to_woreda ? 'Woreda Education Office' : null,
      escalated_date: g.escalation_date
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching grievances:', error);
    res.status(500).json({ error: 'Failed to fetch grievances' });
  }
}

/**
 * Escalate Grievance
 * POST /api/ptsa/grievances/:id/escalate
 */
async function escalateGrievance(req, res) {
  try {
    const { id } = req.params;
    const { escalated_to } = req.body;

    if (!escalated_to) {
      return res.status(400).json({ error: 'Escalation target is required' });
    }

    const grievance = await prisma.grievance.findUnique({
      where: { grievance_id: parseInt(id) }
    });

    if (!grievance) {
      return res.status(404).json({ error: 'Grievance not found' });
    }

    await prisma.grievance.update({
      where: { grievance_id: parseInt(id) },
      data: {
        status: 'ESCALATED',
        escalated_to_woreda: escalated_to.toLowerCase().includes('woreda'),
        escalation_date: new Date()
      }
    });

    res.json({ success: true, message: 'Grievance escalated successfully' });
  } catch (error) {
    logError('Error escalating grievance:', error);
    res.status(500).json({ error: 'Failed to escalate grievance' });
  }
}

/**
 * Get Calendar Events
 * GET /api/ptsa/calendar
 */
async function getCalendarEvents(req, res) {
  try {
    const { year, month } = req.query;

    const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
    const endDate = new Date(parseInt(year), parseInt(month), 0);

    // Get school events
    const schoolEvents = await prisma.schoolEvent.findMany({
      where: {
        event_date: {
          gte: startDate,
          lte: endDate
        }
      },
      orderBy: { event_date: 'asc' }
    });

    // Get PTSA meetings
    const ptsaMeetings = await prisma.pTSAMeeting.findMany({
      where: {
        scheduled_date: {
          gte: startDate,
          lte: endDate
        }
      },
      orderBy: { scheduled_date: 'asc' }
    });

    const events = [];

    schoolEvents.forEach(event => {
      events.push({
        event_id: event.event_id,
        title: event.event_name,
        description: event.description || '',
        event_type: event.event_type,
        start_date: event.event_date,
        end_date: event.event_date,
        location: event.location,
        is_all_day: true
      });
    });

    ptsaMeetings.forEach(meeting => {
      events.push({
        event_id: meeting.meeting_id + 10000,
        title: meeting.title,
        description: meeting.description || 'PTSA Meeting',
        event_type: 'Meeting',
        start_date: meeting.scheduled_date,
        end_date: meeting.scheduled_date,
        location: meeting.location,
        is_all_day: false
      });
    });

    res.json(events);
  } catch (error) {
    logError('Error fetching calendar events:', error);
    res.status(500).json({ error: 'Failed to fetch calendar events' });
  }
}

/**
 * Get Surveys
 * GET /api/ptsa/surveys
 */
async function getSurveys(req, res) {
  try {
    const surveys = await prisma.parentSurvey.findMany({
      orderBy: { created_at: 'desc' },
      take: 20
    });

    const result = await Promise.all(surveys.map(async survey => {
      const responseCount = await prisma.parentSurveyResponse.count({
        where: { survey_id: survey.survey_id }
      });

      return {
        survey_id: survey.survey_id,
        title: survey.survey_name,
        description: 'Parent survey for feedback',
        created_at: survey.created_at,
        status: survey.status === 'ACTIVE' ? 'Active' : survey.status === 'CLOSED' ? 'Closed' : 'Draft',
        response_count: responseCount,
        target_audience: survey.target_audience
      };
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching surveys:', error);
    res.status(500).json({ error: 'Failed to fetch surveys' });
  }
}

/**
 * Get Survey Results
 * GET /api/ptsa/surveys/results
 */
async function getSurveyResults(req, res) {
  try {
    const responses = await prisma.parentSurveyResponse.findMany({
      include: {
        parent: {
          include: { user: true }
        }
      },
      orderBy: { submitted_at: 'desc' },
      take: 50
    });

    const result = responses.map(r => ({
      response_id: r.response_id,
      survey_id: r.survey_id,
      respondent_id: r.parent.user.full_name || 'Anonymous',
      responses: r.answers,
      submitted_at: r.submitted_at
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching survey results:', error);
    res.status(500).json({ error: 'Failed to fetch survey results' });
  }
}

/**
 * Create Survey
 * POST /api/ptsa/surveys
 */
async function createSurvey(req, res) {
  try {
    const { title, description, target_audience, questions } = req.body;

    if (!title || !description || !questions || questions.length === 0) {
      return res.status(400).json({ error: 'Title, description, and questions are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const currentYear = new Date().getFullYear();
    const fiscalYear = `${currentYear}-${currentYear + 1}`;

    await prisma.parentSurvey.create({
      data: {
        survey_name: title,
        academic_year: fiscalYear,
        term: 'Current',
        questions: questions.map(q => ({
          question: q.question_text,
          type: q.question_type,
          options: q.options
        })),
        target_audience: target_audience || 'ALL_PARENTS',
        status: 'DRAFT',
        created_by: user.user_id
      }
    });

    res.json({ success: true, message: 'Survey created successfully' });
  } catch (error) {
    logError('Error creating survey:', error);
    res.status(500).json({ error: 'Failed to create survey' });
  }
}

/**
 * Send Survey
 * POST /api/ptsa/surveys/:id/send
 */
async function sendSurvey(req, res) {
  try {
    const { id } = req.params;

    const survey = await prisma.parentSurvey.findUnique({
      where: { survey_id: parseInt(id) }
    });

    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    await prisma.parentSurvey.update({
      where: { survey_id: parseInt(id) },
      data: { status: 'ACTIVE' }
    });

    res.json({ success: true, message: 'Survey sent successfully' });
  } catch (error) {
    logError('Error sending survey:', error);
    res.status(500).json({ error: 'Failed to send survey' });
  }
}

/**
 * Get Woreda Reports
 * GET /api/ptsa/compliance/woreda-reports
 */
async function getWoredaReports(req, res) {
  try {
    const reports = await prisma.complianceReport.findMany({
      orderBy: { created_at: 'desc' },
      take: 20
    });

    const result = reports.map(r => ({
      report_id: r.compliance_id,
      report_type: r.compliance_type,
      title: r.report_name,
      submission_date: r.created_at,
      status: r.status,
      summary: 'Compliance report submitted to Woreda',
      file_url: null
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching Woreda reports:', error);
    res.status(500).json({ error: 'Failed to fetch Woreda reports' });
  }
}

/**
 * Get Public Metrics
 * GET /api/ptsa/compliance/public-metrics
 */
async function getPublicMetrics(req, res) {
  try {
    const currentYear = new Date().getFullYear();
    const fiscalYear = `${currentYear}-${currentYear + 1}`;

    const metrics = [
      {
        metric_id: 1,
        metric_name: 'Student Enrollment',
        value: '2,450',
        category: 'Academic',
        last_updated: new Date()
      },
      {
        metric_id: 2,
        metric_name: 'Pass Rate (National Exams)',
        value: '87.5%',
        category: 'Academic',
        last_updated: new Date()
      },
      {
        metric_id: 3,
        metric_name: 'Teacher-Student Ratio',
        value: '1:35',
        category: 'Academic',
        last_updated: new Date()
      },
      {
        metric_id: 4,
        metric_name: 'Attendance Rate',
        value: '94.2%',
        category: 'Attendance',
        last_updated: new Date()
      },
      {
        metric_id: 5,
        metric_name: 'Budget Utilization',
        value: '78%',
        category: 'Financial',
        last_updated: new Date()
      },
      {
        metric_id: 6,
        metric_name: 'Facility Compliance',
        value: 'Compliant',
        category: 'Facilities',
        last_updated: new Date()
      }
    ];

    res.json(metrics);
  } catch (error) {
    logError('Error fetching public metrics:', error);
    res.status(500).json({ error: 'Failed to fetch public metrics' });
  }
}

/**
 * Get Policy Proposals
 * GET /api/ptsa/compliance/policy-proposals
 */
async function getPolicyProposals(req, res) {
  try {
    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    // Use SIC recommendations as policy proposals for PTSA
    const recommendations = await prisma.sICRecommendation.findMany({
      where: { submitted_by: user.user_id },
      orderBy: { submitted_at: 'desc' },
      take: 20
    });

    const result = recommendations.map(r => ({
      proposal_id: r.recommendation_id,
      title: r.title,
      description: r.description,
      category: r.category,
      status: r.status === 'UNDER_REVIEW' ? 'Under Review' : r.status,
      submitted_date: r.submitted_at,
      response: r.response
    }));

    res.json(result);
  } catch (error) {
    logError('Error fetching policy proposals:', error);
    res.status(500).json({ error: 'Failed to fetch policy proposals' });
  }
}

/**
 * Submit Policy Proposal
 * POST /api/ptsa/compliance/policy-proposals
 */
async function submitPolicyProposal(req, res) {
  try {
    const { title, description, category } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    // Submit as SIC recommendation
    await prisma.sICRecommendation.create({
      data: {
        title,
        description,
        category: category || 'General',
        priority: 'MEDIUM',
        submitted_by: user.user_id,
        submitted_to: 1, // Principal user_id (assuming first user is principal)
        status: 'PENDING'
      }
    });

    res.json({ success: true, message: 'Policy proposal submitted successfully' });
  } catch (error) {
    logError('Error submitting policy proposal:', error);
    res.status(500).json({ error: 'Failed to submit policy proposal' });
  }
}

/**
 * Get Discussions
 * GET /api/ptsa/discussions
 */
async function getDiscussions(req, res) {
  try {
    // Use PTSA meetings as discussion threads
    const meetings = await prisma.pTSAMeeting.findMany({
      where: { status: 'SCHEDULED' },
      orderBy: { scheduled_date: 'desc' },
      take: 20,
      include: {
        attendees: true
      }
    });

    const result = meetings.map(m => ({
      discussion_id: m.meeting_id,
      title: m.title,
      description: m.description || 'PTSA discussion',
      created_by: 'PTSA Representative',
      created_at: m.created_at,
      category: 'General',
      status: 'Active',
      participant_count: m.attendees.length,
      message_count: 0
    }));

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
    const { id } = req.params;

    // Get messages related to this discussion (meeting)
    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { content: { contains: String(id) } }
        ]
      },
      orderBy: { timestamp: 'desc' },
      take: 50,
      include: {
        sender: true
      }
    });

    const result = messages.map(m => ({
      message_id: m.message_id,
      discussion_id: parseInt(id),
      sender_name: m.sender.full_name,
      sender_role: m.sender.role,
      content: m.content,
      timestamp: m.timestamp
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
    const { title, description, category } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    // Create as a PTSA meeting that serves as a discussion thread
    await prisma.pTSAMeeting.create({
      data: {
        title,
        description,
        scheduled_date: new Date(),
        scheduled_time: new Date(),
        location: 'Online Discussion',
        created_by: user.user_id,
        status: 'SCHEDULED'
      }
    });

    res.json({ success: true, message: 'Discussion created successfully' });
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
    const { id } = req.params;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Message content is required' });
    }

    const user = await prisma.pTSARepresentative.findFirst({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    if (!user) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    // Send a message to all PTSA representatives
    const ptsaReps = await prisma.pTSARepresentative.findMany({
      where: { user: { role: 'PTSA_REPRESENTATIVE' } }
    });

    for (const rep of ptsaReps) {
      if (rep.user_id !== user.user_id) {
        await prisma.message.create({
          data: {
            sender_id: user.user_id,
            receiver_id: rep.user_id,
            content: `[Discussion #${id}] ${content}`,
            timestamp: new Date()
          }
        });
      }
    }

    res.json({ success: true, message: 'Message sent successfully' });
  } catch (error) {
    logError('Error sending discussion message:', error);
    res.status(500).json({ error: 'Failed to send message' });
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
  getAcademicClasses,
  getAcademicGradeSummaries,
  getGradeDistributions,
  getAttendanceSummaries,
  getConductSummaries,
  getNationalExamResults,
  getPerformanceTrends,
  getBudgetSummary,
  getExpenditureBreakdown,
  getPTSAFunds,
  getProcurementReports,
  submitBudgetAdvisory,
  getSchoolImprovementPlan,
  getSIPProgress,
  getSICMeetingMinutes,
  getAnnualReports,
  submitSIPFeedback,
  getPtsaMeetingsFull,
  getMeetingMinutes,
  getMeetingAttendance,
  createMeeting,
  uploadMeetingMinutes,
  sendMeetingInvitations,
  deleteMeeting,
  deleteMeetingMinutes,
  getReports,
  getPTSAActivities,
  generateSchoolPerformanceReport,
  generatePTSAActivityReport,
  downloadReport,
  getFeedbackItems,
  submitFeedbackItem,
  updateFeedbackItem,
  deleteFeedbackItem,
  getAnnouncements,
  postAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getGrievances,
  escalateGrievance,
  getCalendarEvents,
  getSurveys,
  getSurveyResults,
  createSurvey,
  sendSurvey,
  getWoredaReports,
  getPublicMetrics,
  getPolicyProposals,
  submitPolicyProposal,
  getDiscussions,
  getDiscussionMessages,
  createDiscussion,
  sendDiscussionMessage
};
