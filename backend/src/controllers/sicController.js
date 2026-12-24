const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { validateSplitName, normalizeNamePart, buildFullName, validatePhone } = require('../middleware/validators');

/**
 * Format a TIME column value as "HH:MM".
 */
function formatTime(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 5);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * SIC (School Improvement Committee) MEMBER CONTROLLER
 * Comprehensive controller for SIC Member operations
 */

// Helper function to get SIC member ID (with or without authentication)
async function getSICMemberId(req) {
  // If authenticated, use the authenticated SIC member ID
  if (req.user_id) {
    return req.user_id;
  }
  
  // For development without authentication, use the first SIC member in the database
  const sicMember = await prisma.sICMember.findFirst({
    where: { user: { role: 'SIC_MEMBER' } },
    include: { user: true }
  });
  
  if (!sicMember) {
    throw new Error('No SIC member found in database');
  }
  
  return sicMember.user_id;
}

const round1 = (n) => Math.round(n * 10) / 10;

// Extract numeric 1-5 ratings from survey answer payloads (object or array shapes)
function collectRatings(value, out = []) {
  if (value == null) return out;
  if (typeof value === 'number') {
    if (value >= 1 && value <= 5) out.push(value);
    return out;
  }
  if (typeof value === 'string') {
    const n = parseFloat(value);
    if (!Number.isNaN(n) && n >= 1 && n <= 5) out.push(n);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach(item => collectRatings(item, out));
    return out;
  }
  if (typeof value === 'object') {
    ['answer', 'rating', 'value', 'score'].forEach(key => {
      if (value[key] !== undefined) collectRatings(value[key], out);
    });
    if (!('answer' in value) && !('rating' in value) && !('value' in value) && !('score' in value)) {
      Object.values(value).forEach(v => collectRatings(v, out));
    }
  }
  return out;
}

// Average parent satisfaction from parent survey responses (1-5 scale, 0 when no data)
async function getParentSatisfaction() {
  const responses = await prisma.parentSurveyResponse.findMany({ select: { answers: true } });
  const ratings = responses.flatMap(r => collectRatings(r.answers));
  return ratings.length > 0 ? round1(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;
}

// Percentage of enrolled students currently assigned to a class
function activeRate(rows) {
  return rows.length > 0 ? (rows.filter(s => s.current_class_id != null).length / rows.length) * 100 : 0;
}

// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get SIC Dashboard Data
 * GET /api/sic/dashboard
 */
async function getSICDashboard(req, res) {
  try {
    const userId = await getSICMemberId(req);
    
    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Get active SIP
    const activeSIP = await prisma.schoolImprovementPlan.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: { in: ['APPROVED', 'IN_PROGRESS'] }
      },
      include: {
        progress_items: true,
        feedback: true
      }
    });

    // Calculate SIP progress
    let sipProgress = 0;
    let sipStatus = 'Not Started';
    if (activeSIP && activeSIP.progress_items.length > 0) {
      const totalProgress = activeSIP.progress_items.reduce((sum, item) => sum + item.progress_percentage, 0);
      sipProgress = Math.round(totalProgress / activeSIP.progress_items.length);
      
      const completedItems = activeSIP.progress_items.filter(item => item.status === 'COMPLETED').length;
      const totalItems = activeSIP.progress_items.length;
      if (completedItems === totalItems) sipStatus = 'Completed';
      else if (sipProgress >= 75) sipStatus = 'On Track';
      else if (sipProgress >= 50) sipStatus = 'In Progress';
      else sipStatus = 'Behind';
    }

    // Get upcoming SIC meetings
    const upcomingMeetings = await prisma.sICMeeting.findMany({
      where: {
        status: 'SCHEDULED',
        scheduled_date: { gte: new Date() }
      },
      orderBy: { scheduled_date: 'asc' },
      take: 3,
      include: {
        attendees: {
          where: { user_id: userId },
          take: 1
        }
      }
    });

    // Get recent committee actions
    const recentActions = await prisma.sICActionLog.findMany({
      orderBy: { created_at: 'desc' },
      take: 5
    });

    // Get KPI summary from database
    const grades = await prisma.grade.findMany();
    let totalGrades = grades.length;
    let passingGrades = grades.filter(g => Number(g.score) >= 50).length;
    const studentPassRate = totalGrades > 0 ? (passingGrades / totalGrades) * 100 : 0;

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        date: {
          gte: new Date(new Date().getFullYear(), 0, 1)
        }
      }
    });
    const totalAttendanceSlots = attendanceRecords.length;
    const presentRecords = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const teacherAttendanceRate = totalAttendanceSlots > 0 ? (presentRecords / totalAttendanceSlots) * 100 : 0;

    const totalStudents = await prisma.student.count();
    // Remove enrollment_status filter as it doesn't exist in the Student model
    // Use current_class_id as a proxy for active students
    const activeStudents = await prisma.student.count({
      where: { current_class_id: { not: null } }
    });
    const studentRetentionRate = totalStudents > 0 ? (activeStudents / totalStudents) * 100 : 0;

    const parentSatisfaction = await getParentSatisfaction();

    const kpiSummary = {
      student_pass_rate: Math.round(studentPassRate * 10) / 10,
      teacher_attendance_rate: Math.round(teacherAttendanceRate * 10) / 10,
      student_retention_rate: Math.round(studentRetentionRate * 10) / 10,
      community_satisfaction: Math.round(parentSatisfaction * 10) / 10
    };

    // Get budget allocated for improvements
    const budget = await prisma.budget.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: 'ACTIVE'
      }
    });

    const improvementBudget = budget ? {
      allocated: Number(budget.total_amount) * 0.15, // 15% for improvements
      spent: Number(budget.spent_amount) * 0.15,
      remaining: Number(budget.remaining_amount) * 0.15
    } : null;

    return res.json({
      sip: {
        plan_name: activeSIP?.plan_name || 'No Active SIP',
        progress: sipProgress,
        status: sipStatus,
        goals_count: activeSIP?.goals?.length || 0
      },
      upcoming_meetings: upcomingMeetings.map(m => ({
        meeting_id: m.meeting_id,
        title: m.title,
        scheduled_date: m.scheduled_date,
        scheduled_time: formatTime(m.scheduled_time),
        location: m.location,
        is_attending: m.attendees.length > 0
      })),
      recent_actions: recentActions,
      kpi_summary: kpiSummary,
      improvement_budget: improvementBudget,
      academic_year: currentYear?.year_name || '2024-2025'
    });
  } catch (error) {
    logError('SIC Dashboard error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== SIP MANAGEMENT ====================

/**
 * Get Current School Improvement Plan
 * GET /api/sic/sip/current
 */
async function getCurrentSIP(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const sip = await prisma.schoolImprovementPlan.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: { in: ['APPROVED', 'IN_PROGRESS'] }
      },
      include: {
        progress_items: true,
        feedback: {
          include: {
            sip: false
          }
        }
      }
    });

    if (!sip) {
      return res.json({ message: 'No active SIP found' });
    }

    return res.json(sip);
  } catch (error) {
    logError('Get SIP error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get SIP Progress Dashboard
 * GET /api/sic/sip/progress
 */
async function getSIPProgress(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const sip = await prisma.schoolImprovementPlan.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: { in: ['APPROVED', 'IN_PROGRESS'] }
      },
      include: {
        progress_items: true
      }
    });

    if (!sip) {
      return res.json({ message: 'No active SIP found' });
    }

    // Group progress by status
    const statusCounts = {
      NOT_STARTED: 0,
      IN_PROGRESS: 0,
      ON_TRACK: 0,
      DELAYED: 0,
      COMPLETED: 0
    };

    sip.progress_items.forEach(item => {
      if (statusCounts[item.status] !== undefined) {
        statusCounts[item.status]++;
      }
    });

    const totalItems = sip.progress_items.length;
    const overallProgress = sip.progress_items.reduce((sum, item) => sum + item.progress_percentage, 0) / (totalItems || 1);

    return res.json({
      sip_id: sip.sip_id,
      plan_name: sip.plan_name,
      overall_progress: Math.round(overallProgress),
      status_breakdown: statusCounts,
      total_items: totalItems,
      progress_items: sip.progress_items
    });
  } catch (error) {
    logError('Get SIP Progress error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get SIP Feedback
 * GET /api/sic/sip/feedback
 */
async function getSIPFeedback(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const sip = await prisma.schoolImprovementPlan.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: { in: ['APPROVED', 'IN_PROGRESS'] }
      }
    });

    if (!sip) {
      return res.json([]);
    }

    const feedback = await prisma.sIPFeedback.findMany({
      where: { sip_id: sip.sip_id },
      include: {
        submitted_by_user: {
          select: {
            full_name: true
          }
        }
      },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(feedback);
  } catch (error) {
    logError('Get SIP Feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Submit SIP Feedback
 * POST /api/sic/sip/feedback
 */
async function submitSIPFeedback(req, res) {
  try {
    const { sip_id, feedback } = req.body;
    const userId = await getSICMemberId(req);

    if (!sip_id || !feedback) {
      return res.status(400).json({ error: 'SIP ID and feedback are required' });
    }

    const sipFeedback = await prisma.sIPFeedback.create({
      data: {
        sip_id: parseInt(sip_id),
        submitted_by: userId,
        feedback: feedback
      }
    });

    return res.status(201).json(sipFeedback);
  } catch (error) {
    logError('Submit SIP Feedback error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Propose SIP Amendment
 * POST /api/sic/sip/amendments
 */
async function proposeSIPAmendment(req, res) {
  try {
    const { sip_id, amendment_title, amendment_description, priority } = req.body;
    const userId = await getSICMemberId(req);

    if (!sip_id || !amendment_title || !amendment_description) {
      return res.status(400).json({ error: 'SIP ID, title, and description are required' });
    }

    // Create as a recommendation
    const amendment = await prisma.sICRecommendation.create({
      data: {
        title: amendment_title,
        description: amendment_description,
        category: 'ACADEMIC',
        priority: priority || 'MEDIUM',
        submitted_by: userId,
        submitted_to: 1, // Principal (would need to get actual principal ID)
        status: 'PENDING'
      }
    });

    return res.status(201).json(amendment);
  } catch (error) {
    logError('Propose SIP Amendment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== MONITORING & EVALUATION ====================

/**
 * Get KPIs and Trends
 * GET /api/sic/monitoring/kpis
 */
async function getKPIs(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });
    const allYears = await prisma.academicYear.findMany({
      orderBy: { start_date: 'asc' }
    });
    const previousYear = currentYear
      ? [...allYears].reverse().find(y => y.year_id !== currentYear.year_id && y.start_date < currentYear.start_date) || null
      : null;

    const now = new Date();
    const curStart = currentYear?.start_date || new Date(now.getFullYear(), 0, 1);
    const curEnd = currentYear?.end_date || now;
    const prevStart = previousYear?.start_date || new Date(now.getFullYear() - 1, 0, 1);
    const prevEnd = previousYear?.end_date || new Date(now.getFullYear(), 0, 1);
    const inWindow = (d, s, e) => d >= s && d <= e;

    // Academic performance from grades, bucketed into current vs previous academic year
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            student: {
              include: {
                current_class: true
              }
            }
          }
        }
      }
    });

    const passStats = (list) => {
      let total = 0, passing = 0, g10Total = 0, g10Passing = 0, g12Total = 0, g12Passing = 0;
      list.forEach(grade => {
        const score = Number(grade.score);
        total++;
        if (score >= 50) passing++;
        const studentClass = grade.submission?.student?.current_class?.class_name || '';
        if (studentClass.includes('10')) {
          g10Total++;
          if (score >= 50) g10Passing++;
        } else if (studentClass.includes('12')) {
          g12Total++;
          if (score >= 50) g12Passing++;
        }
      });
      return {
        passRate: total > 0 ? (passing / total) * 100 : 0,
        grade10: g10Total > 0 ? (g10Passing / g10Total) * 100 : 0,
        grade12: g12Total > 0 ? (g12Passing / g12Total) * 100 : 0
      };
    };

    const curStats = passStats(grades.filter(g => inWindow(g.graded_at, curStart, curEnd)));
    const prevStats = passStats(grades.filter(g => inWindow(g.graded_at, prevStart, prevEnd)));

    // Attendance rates for current and previous academic year
    const [attendanceRecords, staffAttendance] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { date: { gte: prevStart } },
        select: { date: true, status: true }
      }),
      prisma.staffAttendance.findMany({
        where: { date: { gte: prevStart } },
        select: { date: true, status: true }
      })
    ]);

    const presentRate = (records) => records.length > 0
      ? (records.filter(r => r.status === 'PRESENT').length / records.length) * 100
      : 0;

    const studentAttendanceRate = presentRate(attendanceRecords.filter(r => inWindow(r.date, curStart, curEnd)));
    const prevStudentAttendanceRate = presentRate(attendanceRecords.filter(r => inWindow(r.date, prevStart, prevEnd)));
    const teacherAttendanceRate = presentRate(staffAttendance.filter(r => inWindow(r.date, curStart, curEnd)));

    // Retention: share of students/teachers still active, plus cohort-based YoY change
    const [totalStudents, activeStudents, currentCohort, previousCohort, teachers] = await Promise.all([
      prisma.student.count(),
      prisma.student.count({ where: { current_class_id: { not: null } } }),
      prisma.student.findMany({
        where: { enrollment_date: { gte: curStart, lte: curEnd } },
        select: { current_class_id: true }
      }),
      prisma.student.findMany({
        where: { enrollment_date: { gte: prevStart, lte: prevEnd } },
        select: { current_class_id: true }
      }),
      prisma.teacher.findMany({
        select: { user: { select: { is_active: true } } }
      })
    ]);

    const studentRetentionRate = totalStudents > 0 ? (activeStudents / totalStudents) * 100 : 0;
    const activeTeachers = teachers.filter(t => t.user?.is_active).length;
    const teacherRetentionRate = teachers.length > 0 ? (activeTeachers / teachers.length) * 100 : 0;
    const currentCohortRate = activeRate(currentCohort);
    const previousCohortRate = activeRate(previousCohort);
    const retentionYoY = (currentCohort.length > 0 && previousCohort.length > 0)
      ? round1(currentCohortRate - previousCohortRate)
      : 0;

    // Community satisfaction from surveys, peer evaluations, and participation
    const [parentSatisfaction, peerEvalAvg, parentCount, surveyResponseCount] = await Promise.all([
      getParentSatisfaction(),
      prisma.studentPeerEvaluation.aggregate({ _avg: { overall_rating: true } }),
      prisma.parent.count(),
      prisma.parentSurveyResponse.count()
    ]);
    const studentSatisfaction = round1(Number(peerEvalAvg._avg.overall_rating) || 0);
    const communityEngagementScore = parentCount > 0
      ? round1(Math.min(5, (surveyResponseCount / parentCount) * 5))
      : 0;

    const kpis = {
      academic_performance: {
        student_pass_rate: round1(curStats.passRate),
        grade_10_pass_rate: round1(curStats.grade10),
        grade_12_pass_rate: round1(curStats.grade12),
        year_over_year_change: round1(curStats.passRate - prevStats.passRate)
      },
      attendance: {
        student_attendance_rate: round1(studentAttendanceRate),
        teacher_attendance_rate: round1(teacherAttendanceRate),
        year_over_year_change: round1(studentAttendanceRate - prevStudentAttendanceRate)
      },
      retention: {
        student_retention_rate: round1(studentRetentionRate),
        teacher_retention_rate: round1(teacherRetentionRate),
        year_over_year_change: retentionYoY
      },
      community: {
        parent_satisfaction: parentSatisfaction,
        student_satisfaction: studentSatisfaction,
        community_engagement_score: communityEngagementScore
      }
    };

    return res.json(kpis);
  } catch (error) {
    logError('Get KPIs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Academic Performance Data
 * GET /api/sic/monitoring/academic-performance
 */
async function getAcademicPerformance(req, res) {
  try {
    // Grades belong to assignments, and students store their grade level directly.
    const grades = await prisma.grade.findMany({
      include: {
        submission: {
          include: {
            student: {
              select: {
                student_id: true,
                grade_level: true
              },
            },
            assignment: {
              include: {
                class_subject: {
                  include: {
                    subject: true
                  }
                }
              }
            }
          }
        }
      }
    });

    // Group by grade level
    const gradeGroups = {
      'Grade 9': [],
      'Grade 10': [],
      'Grade 11': [],
      'Grade 12': []
    };

    grades.forEach(grade => {
      const gradeLevel = Number(grade.submission.student.grade_level);
      const gradeKey = `Grade ${gradeLevel}`;
      if (gradeGroups[gradeKey]) {
        gradeGroups[gradeKey].push(grade);
      }
    });

    // Calculate metrics for each grade
    const performanceData = {};

    Object.keys(gradeGroups).forEach(gradeLevel => {
      const gradeGrades = gradeGroups[gradeLevel];
      const studentIds = new Set(gradeGrades.map(g => g.submission.student_id));
      
      const totalStudents = studentIds.size;
      const scores = gradeGrades.map(g => Number(g.score));
      const averageScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      const passingScores = scores.filter(s => s >= 50);
      const passRate = scores.length > 0 ? (passingScores.length / scores.length) * 100 : 0;

      // Subject breakdown
      const subjectScores = {};
      gradeGrades.forEach(grade => {
        const subjectName = grade.submission.assignment.class_subject.subject.subject_name;
        if (!subjectScores[subjectName]) {
          subjectScores[subjectName] = [];
        }
        subjectScores[subjectName].push(Number(grade.score));
      });

      const subjectBreakdown = {};
      Object.keys(subjectScores).forEach(subject => {
        const subjectScoresArr = subjectScores[subject];
        subjectBreakdown[subject] = subjectScoresArr.length > 0
          ? Math.round((subjectScoresArr.reduce((a, b) => a + b, 0) / subjectScoresArr.length) * 10) / 10
          : 0;
      });

      const gradeKey = gradeLevel.toLowerCase().replace(' ', '_');
      performanceData[gradeKey] = {
        total_students: totalStudents,
        average_score: Math.round(averageScore * 10) / 10,
        pass_rate: Math.round(passRate * 10) / 10,
        subject_breakdown: subjectBreakdown
      };
    });

    // Ensure all grades are present even if no data
    ['grade_9', 'grade_10', 'grade_11', 'grade_12'].forEach(gradeKey => {
      if (!performanceData[gradeKey]) {
        performanceData[gradeKey] = {
          total_students: 0,
          average_score: 0,
          pass_rate: 0,
          subject_breakdown: {}
        };
      }
    });

    return res.json(performanceData);
  } catch (error) {
    logError('Get Academic Performance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Financial Progress
 * GET /api/sic/monitoring/financial-progress
 */
async function getFinancialProgress(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const budget = await prisma.budget.findFirst({
      where: {
        academic_year: currentYear?.year_name || '2024-2025',
        status: 'ACTIVE'
      }
    });

    if (!budget) {
      return res.json({ message: 'No active budget found' });
    }

    const expenditures = await prisma.expenditure.findMany({
      where: { budget_id: budget.budget_id },
      orderBy: { expenditure_date: 'desc' },
      take: 10
    });

    return res.json({
      budget_summary: {
        total_amount: Number(budget.total_amount),
        allocated_amount: Number(budget.allocated_amount),
        spent_amount: Number(budget.spent_amount),
        remaining_amount: Number(budget.remaining_amount),
        utilization_rate: ((Number(budget.spent_amount) / Number(budget.total_amount)) * 100).toFixed(1)
      },
      recent_expenditures: expenditures,
      breakdown: budget.breakdown
    });
  } catch (error) {
    logError('Get Financial Progress error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== MEETING MANAGEMENT ====================

/**
 * Get SIC Meeting Schedule
 * GET /api/sic/meetings
 */
async function getSICMeetings(req, res) {
  try {
    const meetings = await prisma.sICMeeting.findMany({
      orderBy: { scheduled_date: 'desc' },
      include: {
        attendees: true,
        minutes: true,
        agenda_items: true
      }
    });

    const userIds = [...new Set(meetings.flatMap(meeting =>
      meeting.attendees.map(attendee => attendee.user_id)
    ))];
    const users = userIds.length > 0
      ? await prisma.user.findMany({
          where: { user_id: { in: userIds } },
          select: { user_id: true, full_name: true, email: true }
        })
      : [];
    const usersById = new Map(users.map(user => [user.user_id, user]));

    return res.json(meetings.map(meeting => ({
      ...meeting,
      scheduled_time: formatTime(meeting.scheduled_time),
      attendees: meeting.attendees.map(attendee => ({
        ...attendee,
        user: usersById.get(attendee.user_id) || { full_name: '', email: '' }
      }))
    })));
  } catch (error) {
    logError('Get SIC Meetings error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Meeting Agenda
 * GET /api/sic/meetings/:meetingId/agenda
 */
async function getMeetingAgenda(req, res) {
  try {
    const { meetingId } = req.params;

    const agendaItems = await prisma.sICAgendaItem.findMany({
      where: { meeting_id: parseInt(meetingId) },
      orderBy: { order: 'asc' }
    });

    return res.json(agendaItems);
  } catch (error) {
    logError('Get Meeting Agenda error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Meeting Minutes
 * GET /api/sic/meetings/:meetingId/minutes
 */
async function getMeetingMinutes(req, res) {
  try {
    const { meetingId } = req.params;

    const minutes = await prisma.sICMeetingMinutes.findUnique({
      where: { meeting_id: parseInt(meetingId) }
    });

    if (!minutes) {
      return res.json({ message: 'No minutes available for this meeting' });
    }

    return res.json(minutes);
  } catch (error) {
    logError('Get Meeting Minutes error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Submit Agenda Item
 * POST /api/sic/meetings/agenda-items
 */
async function submitAgendaItem(req, res) {
  try {
    const { meeting_id, title, description, priority } = req.body;
    const userId = await getSICMemberId(req);

    if (!meeting_id || !title) {
      return res.status(400).json({ error: 'Meeting ID and title are required' });
    }

    const agendaItem = await prisma.sICAgendaItem.create({
      data: {
        meeting_id: parseInt(meeting_id),
        title,
        description,
        priority: priority || 'MEDIUM',
        submitted_by: userId
      }
    });

    return res.status(201).json(agendaItem);
  } catch (error) {
    logError('Submit Agenda Item error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Vote on Resolution
 * POST /api/sic/meetings/resolutions/:resolutionId/vote
 */
async function voteOnResolution(req, res) {
  try {
    const { resolutionId } = req.params;
    const { vote } = req.body; // 'for', 'against', 'abstain'
    const userId = await getSICMemberId(req);

    if (!vote || !['for', 'against', 'abstain'].includes(vote)) {
      return res.status(400).json({ error: 'Invalid vote' });
    }

    // In a real implementation, you would track individual votes
    // For now, we'll just update the counts
    const resolution = await prisma.sICResolution.findUnique({
      where: { resolution_id: parseInt(resolutionId) }
    });

    if (!resolution) {
      return res.status(404).json({ error: 'Resolution not found' });
    }

    const updateData = {};
    if (vote === 'for') updateData.vote_for = resolution.vote_for + 1;
    if (vote === 'against') updateData.vote_against = resolution.vote_against + 1;
    if (vote === 'abstain') updateData.vote_abstain = resolution.vote_abstain + 1;

    const updatedResolution = await prisma.sICResolution.update({
      where: { resolution_id: parseInt(resolutionId) },
      data: updateData
    });

    return res.json(updatedResolution);
  } catch (error) {
    logError('Vote on Resolution error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== NEEDS ASSESSMENT & SURVEYS ====================

/**
 * Get Needs Assessments
 * GET /api/sic/needs-assessments
 */
async function getNeedsAssessments(req, res) {
  try {
    const assessments = await prisma.sICNeedsAssessment.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        responses: true
      }
    });

    return res.json(assessments);
  } catch (error) {
    logError('Get Needs Assessments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Create Needs Assessment
 * POST /api/sic/needs-assessments
 */
async function createNeedsAssessment(req, res) {
  try {
    const { assessment_name, academic_year, assessment_type, questions, target_audience } = req.body;
    const userId = await getSICMemberId(req);

    if (!assessment_name || !assessment_type || !questions) {
      return res.status(400).json({ error: 'Assessment name, type, and questions are required' });
    }

    const assessment = await prisma.sICNeedsAssessment.create({
      data: {
        assessment_name,
        academic_year: academic_year || '2024-2025',
        assessment_type,
        questions,
        target_audience: target_audience || 'ALL',
        created_by: userId,
        status: 'DRAFT'
      }
    });

    return res.status(201).json(assessment);
  } catch (error) {
    logError('Create Needs Assessment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Self-Assessment
 * GET /api/sic/self-assessment
 */
async function getSelfAssessment(req, res) {
  try {
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    const assessment = await prisma.sICSelfAssessment.findFirst({
      where: { academic_year: currentYear?.year_name || '2024-2025' }
    });

    if (!assessment) {
      return res.json({ message: 'No self-assessment found for current year' });
    }

    return res.json(assessment);
  } catch (error) {
    logError('Get Self Assessment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== PARTNERSHIPS & RESOURCES ====================

/**
 * Get Partnerships
 * GET /api/sic/partnerships
 */
async function getPartnerships(req, res) {
  try {
    const partnerships = await prisma.schoolPartnership.findMany({
      orderBy: { created_at: 'desc' }
    });

    return res.json(partnerships);
  } catch (error) {
    logError('Get Partnerships error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Partnership Tracking
 * GET /api/sic/partnerships/:partnershipId/tracking
 */
async function getPartnershipTracking(req, res) {
  try {
    const { partnershipId } = req.params;

    const tracking = await prisma.sICPartnershipTracking.findMany({
      where: { partnership_id: parseInt(partnershipId) },
      orderBy: { tracking_date: 'desc' }
    });

    return res.json(tracking);
  } catch (error) {
    logError('Get Partnership Tracking error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Suggest New Partner
 * POST /api/sic/partnerships/suggest
 */
async function suggestPartner(req, res) {
  try {
    const { partner_name, partner_type, partnership_type, description, contact_person, contact_email, contact_phone } = req.body;

    if (!partner_name || !partner_type) {
      return res.status(400).json({ error: 'Partner name and type are required' });
    }

    const partnership = await prisma.schoolPartnership.create({
      data: {
        partner_name,
        partner_type,
        partnership_type: partnership_type || 'COMMUNITY',
        description,
        contact_person,
        contact_email,
        contact_phone,
        start_date: new Date(),
        status: 'PENDING'
      }
    });

    return res.status(201).json(partnership);
  } catch (error) {
    logError('Suggest Partner error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== ACCOUNTABILITY & TRANSPARENCY ====================

/**
 * Get Action Log
 * GET /api/sic/action-log
 */
async function getActionLog(req, res) {
  try {
    const actionLog = await prisma.sICActionLog.findMany({
      orderBy: { created_at: 'desc' },
      take: 50
    });

    return res.json(actionLog);
  } catch (error) {
    logError('Get Action Log error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get Inspection Reports
 * GET /api/sic/inspection-reports
 */
async function getInspectionReports(req, res) {
  try {
    const reports = await prisma.sICInspectionReport.findMany({
      orderBy: { inspection_date: 'desc' }
    });

    return res.json(reports);
  } catch (error) {
    logError('Get Inspection Reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Submit Annual SIC Report
 * POST /api/sic/annual-report
 */
async function submitAnnualReport(req, res) {
  try {
    const { academic_year, report_data, achievements, recommendations } = req.body;
    const userId = await getSICMemberId(req);

    if (!academic_year || !report_data) {
      return res.status(400).json({ error: 'Academic year and report data are required' });
    }

    const report = await prisma.sICAnnualReport.create({
      data: {
        academic_year,
        report_data,
        achievements,
        recommendations,
        submitted_by: userId,
        submitted_to_board: false
      }
    });

    return res.status(201).json(report);
  } catch (error) {
    logError('Submit Annual Report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== COMMUNICATION ====================

/**
 * Get Recommendations
 * GET /api/sic/recommendations
 */
async function getRecommendations(req, res) {
  try {
    const userId = await getSICMemberId(req);

    const recommendations = await prisma.sICRecommendation.findMany({
      where: { submitted_by: userId },
      orderBy: { submitted_at: 'desc' }
    });

    return res.json(recommendations);
  } catch (error) {
    logError('Get Recommendations error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Submit Recommendation
 * POST /api/sic/recommendations
 */
async function submitRecommendation(req, res) {
  try {
    const { title, description, category, priority } = req.body;
    const userId = await getSICMemberId(req);

    if (!title || !description || !category) {
      return res.status(400).json({ error: 'Title, description, and category are required' });
    }

    const recommendation = await prisma.sICRecommendation.create({
      data: {
        title,
        description,
        category,
        priority: priority || 'MEDIUM',
        submitted_by: userId,
        submitted_to: 1, // Principal (would need to get actual principal ID)
        status: 'PENDING'
      }
    });

    return res.status(201).json(recommendation);
  } catch (error) {
    logError('Submit Recommendation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Get School Announcements
 * GET /api/sic/announcements
 */
async function getAnnouncements(req, res) {
  try {
    const [announcements, alerts] = await Promise.all([
      prisma.schoolAnnouncement.findMany({
        where: {
          status: 'PUBLISHED',
          target_audience: { in: ['ALL', 'STAFF'] }
        },
        orderBy: { publish_date: 'desc' },
        take: 20
      }),
      prisma.urgentAlert.findMany({
        where: {
          status: 'SENT',
          target_audience: { in: ['ALL', 'STAFF'] },
          OR: [{ expires_at: null }, { expires_at: { gte: new Date() } }]
        },
        orderBy: { sent_at: 'desc' },
        take: 10
      })
    ]);

    const items = [
      ...announcements,
      ...alerts.map(a => ({
        announcement_id: `alert-${a.alert_id}`,
        title: a.title,
        content: a.message,
        announcement_type: 'URGENT',
        target_audience: a.target_audience,
        created_by: a.created_by,
        status: 'SENT',
        publish_date: a.sent_at,
        is_urgent: true,
        severity: a.severity
      }))
    ].sort((x, y) => new Date(y.publish_date || y.created_at) - new Date(x.publish_date || x.created_at)).slice(0, 30);

    return res.json(items);
  } catch (error) {
    logError('Get Announcements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Post SIC Announcement
 * POST /api/sic/announcements
 */
async function postAnnouncement(req, res) {
  try {
    const { title, content, announcement_type, target_audience } = req.body;
    const userId = await getSICMemberId(req);

    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    const announcement = await prisma.schoolAnnouncement.create({
      data: {
        title,
        content,
        announcement_type: announcement_type || 'GENERAL',
        target_audience: target_audience || 'ALL',
        created_by: userId,
        status: 'PENDING',
        publish_date: new Date()
      }
    });

    return res.status(201).json(announcement);
  } catch (error) {
    logError('Post Announcement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== TRAINING & CAPACITY BUILDING ====================

/**
 * Get Training Calendar
 * GET /api/sic/training
 */
async function getTraining(req, res) {
  try {
    const trainings = await prisma.sICTraining.findMany({
      orderBy: { scheduled_date: 'asc' },
      include: {
        completions: {
          where: { user_id: await getSICMemberId(req) }
        }
      }
    });

    return res.json(trainings);
  } catch (error) {
    logError('Get Training error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Mark Training as Completed
 * POST /api/sic/training/:trainingId/complete
 */
async function completeTraining(req, res) {
  try {
    const { trainingId } = req.params;
    const { feedback, rating } = req.body;
    const userId = await getSICMemberId(req);

    const completion = await prisma.sICTrainingCompletion.create({
      data: {
        training_id: parseInt(trainingId),
        user_id: userId,
        feedback,
        rating
      }
    });

    return res.status(201).json(completion);
  } catch (error) {
    logError('Complete Training error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ==================== SETTINGS & PROFILE ====================

/**
 * Get SIC Member Profile
 * GET /api/sic/profile
 */
async function getProfile(req, res) {
  try {
    const userId = await getSICMemberId(req);

    const sicMember = await prisma.sICMember.findUnique({
      where: { user_id: userId },
      include: {
        user: {
          select: {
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

    if (!sicMember) {
      return res.status(404).json({ error: 'SIC Member profile not found' });
    }

    return res.json(sicMember);
  } catch (error) {
    logError('Get Profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Update SIC Member Profile
 * PUT /api/sic/profile
 */
async function updateProfile(req, res) {
  try {
    const { full_name, first_name, middle_name, last_name, phone_number, profile_picture_url } = req.body;
    const userId = await getSICMemberId(req);
    if (full_name !== undefined || !validateSplitName({ first_name, middle_name, last_name })) {
      return res.status(400).json({ error: 'first_name, middle_name, and last_name are required and must be valid.' });
    }
    if (phone_number !== undefined && phone_number !== null && typeof phone_number !== 'string') {
      return res.status(400).json({ error: 'Phone number must be a string.' });
    }
    const existing = await prisma.user.findUnique({
      where: { user_id: userId },
      select: { phone_number: true }
    });
    const cleanPhone = phone_number !== undefined ? (phone_number?.trim() || null) : existing?.phone_number;
    if (phone_number !== undefined && cleanPhone !== existing?.phone_number && cleanPhone && !validatePhone(cleanPhone)) {
      return res.status(400).json({ error: 'Phone number must match +251[79]XXXXXXXX.' });
    }

    const updatedUser = await prisma.user.update({
      where: { user_id: userId },
      data: {
        full_name: buildFullName({ first_name, middle_name, last_name }),
        first_name: normalizeNamePart(first_name),
        middle_name: normalizeNamePart(middle_name),
        last_name: normalizeNamePart(last_name),
        phone_number: cleanPhone,
        profile_picture_url
      }
    });

    return res.json(updatedUser);
  } catch (error) {
    logError('Update Profile error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  // Dashboard
  getSICDashboard,
  
  // SIP Management
  getCurrentSIP,
  getSIPProgress,
  getSIPFeedback,
  submitSIPFeedback,
  proposeSIPAmendment,
  
  // Monitoring & Evaluation
  getKPIs,
  getAcademicPerformance,
  getFinancialProgress,
  
  // Meeting Management
  getSICMeetings,
  getMeetingAgenda,
  getMeetingMinutes,
  submitAgendaItem,
  voteOnResolution,
  
  // Needs Assessment
  getNeedsAssessments,
  createNeedsAssessment,
  getSelfAssessment,
  
  // Partnerships
  getPartnerships,
  getPartnershipTracking,
  suggestPartner,
  
  // Accountability
  getActionLog,
  getInspectionReports,
  submitAnnualReport,
  
  // Communication
  getRecommendations,
  submitRecommendation,
  getAnnouncements,
  postAnnouncement,
  
  // Training
  getTraining,
  completeTraining,
  
  // Settings
  getProfile,
  updateProfile
};
