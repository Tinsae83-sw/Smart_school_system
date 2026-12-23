const { prisma, logError, parsePositiveInt, parseValidDate, normalizeTrimmedString, getPrincipalId, formatAuditDetails } = require('./shared');


// ==================== REPORTING ====================

/**
 * Get Academic Reports
 * GET /api/principal/reports/academic
 */
async function getAcademicReports(req, res) {
  try {
    const reports = await prisma.report.findMany({
      orderBy: { generated_at: 'desc' }
    });

    // Map to frontend expected format
    const mapped = reports.map(r => ({
      report_id: r.report_id,
      report_type: r.data?.type || 'GENERAL',
      title: r.title,
      description: r.data?.description || '',
      academic_year: r.data?.academic_year || new Date().getFullYear().toString(),
      generated_date: r.generated_at,
      data: r.data
    }));

    return res.json(mapped);
  } catch (error) {
    logError('Get academic reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Audit Logs
 * GET /api/principal/reports/audit-logs
 */
async function getAuditLogs(req, res) {
  try {
    const { action, search, start_date, end_date, limit } = req.query;
    const where = {};
    if (action && String(action).trim() && String(action).toUpperCase() !== 'ALL') {
      where.action = { contains: String(action).trim(), mode: 'insensitive' };
    }
    if (start_date || end_date) {
      where.timestamp = {};
      if (start_date) {
        const start = parseValidDate(start_date);
        if (start) where.timestamp.gte = start;
      }
      if (end_date) {
        const end = parseValidDate(end_date);
        if (end) {
          end.setHours(23, 59, 59, 999);
          where.timestamp.lte = end;
        }
      }
    }

    const takeCount = Math.min(Math.max(parsePositiveInt(limit) || 150, 10), 500);
    const logs = await prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { user_id: true, full_name: true, email: true, role: true }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: takeCount
    });

    let mapped = logs.map(log => {
      const formatted = formatAuditDetails(log.details);
      return {
        log_id: log.log_id,
        user_id: log.user_id,
        action: log.action || 'SYSTEM_EVENT',
        performed_by: log.user?.full_name || 'System',
        user_role: log.user?.role || 'SYSTEM',
        ip_address: log.ip_address || null,
        timestamp: log.timestamp,
        details: formatted
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      mapped = mapped.filter(
        l =>
          l.action.toLowerCase().includes(q) ||
          l.performed_by.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
      );
    }

    return res.json(mapped);
  } catch (error) {
    logError('Get audit logs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Generate Report
 * POST /api/principal/reports/generate
 */
async function generateReport(req, res) {
  try {
    const { report_type } = req.body;

    let report;
    const principalId = await getPrincipalId(req);
    const currentYear = new Date().getFullYear().toString();

    switch (report_type) {
      case 'ENROLLMENT': {
        // Fetch real enrollment data
        const students = await prisma.student.findMany({
          include: {
            current_class: true
          }
        });

        // Calculate enrollment by grade
        const enrollmentByGrade = {};
        const enrollmentByGender = { male: 0, female: 0, other: 0 };
        const enrollmentByStatus = { active: 0, inactive: 0 };
        
        students.forEach(student => {
          const grade = student.current_class?.class_name?.match(/\d+/)?.[0] || 'Unknown';
          enrollmentByGrade[grade] = (enrollmentByGrade[grade] || 0) + 1;
          
          if (student.gender === 'MALE') enrollmentByGender.male++;
          else if (student.gender === 'FEMALE') enrollmentByGender.female++;
          else enrollmentByGender.other++;

          if (student.is_active) enrollmentByStatus.active++;
          else enrollmentByStatus.inactive++;
        });

        report = await prisma.report.create({
          data: {
            title: 'Enrollment Report',
            data: {
              type: 'ENROLLMENT',
              description: 'Student enrollment statistics by grade and gender',
              academic_year: currentYear,
              total_students: students.length,
              enrollment_by_grade: enrollmentByGrade,
              enrollment_by_gender: enrollmentByGender,
              enrollment_by_status: enrollmentByStatus,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      }
      case 'PERFORMANCE': {
        // Fetch real performance data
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

        // Calculate average grades by grade level
        const performanceByGrade = {};
        const gradeDistribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
        let totalScore = 0;
        
        grades.forEach(grade => {
          const gradeLevel = grade.submission?.student?.current_class?.class_name?.match(/\d+/)?.[0] || 'Unknown';
          if (!performanceByGrade[gradeLevel]) {
            performanceByGrade[gradeLevel] = { total: 0, count: 0 };
          }
          performanceByGrade[gradeLevel].total += Number(grade.score || 0);
          performanceByGrade[gradeLevel].count += 1;
          
          if (grade.letter_grade) {
            gradeDistribution[grade.letter_grade] = (gradeDistribution[grade.letter_grade] || 0) + 1;
          }

          totalScore += Number(grade.score || 0);
        });

        // Calculate averages
        Object.keys(performanceByGrade).forEach(grade => {
          performanceByGrade[grade].average = performanceByGrade[grade].count > 0 
            ? (performanceByGrade[grade].total / performanceByGrade[grade].count).toFixed(2)
            : 0;
        });

        const averageScore = grades.length > 0 ? (totalScore / grades.length).toFixed(2) : 0;

        report = await prisma.report.create({
          data: {
            title: 'Academic Performance Report',
            data: {
              type: 'PERFORMANCE',
              description: 'Student performance metrics and grade distribution',
              academic_year: currentYear,
              total_grades: grades.length,
              performance_by_grade: performanceByGrade,
              grade_distribution: gradeDistribution,
              average_score: averageScore,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      }
      case 'ATTENDANCE': {
        // Fetch real attendance data
        const attendanceRecords = await prisma.attendanceRecord.findMany({
          include: {
            student: true
          },
          orderBy: { date: 'desc' },
          take: 1000
        });

        // Calculate attendance statistics
        const totalRecords = attendanceRecords.length;
        const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
        const absentCount = attendanceRecords.filter(r => r.status === 'ABSENT').length;
        const lateCount = attendanceRecords.filter(r => r.status === 'LATE').length;
        const excusedCount = attendanceRecords.filter(r => r.status === 'EXCUSED').length;
        const attendanceRate = totalRecords > 0 ? ((presentCount / totalRecords) * 100).toFixed(1) : 0;

        // Calculate attendance by date
        const attendanceByDate = {};
        attendanceRecords.forEach(record => {
          const date = record.date ? record.date.toISOString().split('T')[0] : 'Unknown';
          if (!attendanceByDate[date]) {
            attendanceByDate[date] = { present: 0, absent: 0, late: 0, excused: 0 };
          }
          if (record.status === 'PRESENT') attendanceByDate[date].present++;
          else if (record.status === 'ABSENT') attendanceByDate[date].absent++;
          else if (record.status === 'LATE') attendanceByDate[date].late++;
          else if (record.status === 'EXCUSED') attendanceByDate[date].excused++;
        });

        report = await prisma.report.create({
          data: {
            title: 'Attendance Report',
            data: {
              type: 'ATTENDANCE',
              description: 'Student attendance statistics and trends',
              academic_year: currentYear,
              total_records: totalRecords,
              present_count: presentCount,
              absent_count: absentCount,
              late_count: lateCount,
              excused_count: excusedCount,
              attendance_rate: parseFloat(attendanceRate),
              attendance_by_date: attendanceByDate,
              generated_at: new Date().toISOString()
            },
            generated_by: principalId
          }
        });
        break;
      }
      case 'COMPLIANCE': {
        report = await prisma.complianceReport.create({
          data: {
            report_name: 'Compliance Report',
            academic_year: currentYear,
            compliance_type: 'GENERAL',
            status: 'PENDING',
            findings: [],
            action_required: false,
            reviewed_by: principalId
          }
        });
        break;
      }
      case 'AUDIT': {
        // Export audit logs
        const logs = await prisma.auditLog.findMany({
          orderBy: { timestamp: 'desc' }
        });
        return res.json({ logs, message: 'Audit log exported successfully' });
      }
      default:
        return res.status(400).json({ error: 'Invalid report type' });
    }

    return res.status(201).json(report);
  } catch (error) {
    logError('Generate report error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}


/**
 * Generate Annual School Report
 * POST /api/principal/reports/annual
 */
async function generateAnnualReport(req, res) {
  try {
    const cleanYear = normalizeTrimmedString(req.body?.academic_year);
    if (!cleanYear || cleanYear.length > 20) {
      return res.status(400).json({ error: 'Academic year is required (e.g. 2025-2026).' });
    }

    // Gather comprehensive data
    const [enrollment, staffCount, budgetSummary] = await Promise.all([
      prisma.student.count(),
      prisma.teacher.count(),
      prisma.budget.findFirst({
        where: { academic_year: cleanYear }
      })
    ]);

    const reportData = {
      academic_year: cleanYear,
      generated_at: new Date(),
      enrollment,
      staff_count: staffCount,
      budget_summary: budgetSummary
    };

    const report = await prisma.annualSchoolReport.create({
      data: {
        academic_year: cleanYear,
        report_data: reportData,
        generated_by: await getPrincipalId(req)
      }
    });

    return res.status(201).json(report);
  } catch (error) {
    logError('Generate annual report error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Annual Reports
 * GET /api/principal/reports/annual
 */
async function getAnnualReports(req, res) {
  try {
    const reports = await prisma.annualSchoolReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    return res.json(reports);
  } catch (error) {
    logError('Get annual reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Submit Report to Woreda
 * PUT /api/principal/reports/annual/:id/submit
 */
async function submitReportToWoreda(req, res) {
  try {
    const reportId = parsePositiveInt(req.params.id);
    if (!reportId) {
      return res.status(400).json({ error: 'Invalid annual report ID' });
    }

    const existing = await prisma.annualSchoolReport.findUnique({ where: { report_id: reportId } });
    if (!existing) {
      return res.status(404).json({ error: 'Annual report not found' });
    }
    if (existing.submitted_to_woreda) {
      return res.status(400).json({ error: 'This annual report has already been submitted to Woreda.' });
    }

    const report = await prisma.annualSchoolReport.update({
      where: { report_id: reportId },
      data: {
        submitted_to_woreda: true,
        submission_date: new Date()
      }
    });

    return res.json({
      message: 'Report submitted to Woreda successfully',
      report
    });
  } catch (error) {
    logError('Submit report to Woreda error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Compliance Reports
 * GET /api/principal/reports/compliance
 */
async function getComplianceReports(req, res) {
  try {
    const reports = await prisma.complianceReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    // Format for frontend
    const formatted = reports.map(r => ({
      report_id: r.compliance_id,
      report_type: r.compliance_type || 'COMPLIANCE',
      title: r.report_name,
      description: `Academic Year: ${r.academic_year}`,
      generated_date: r.created_at,
      status: r.status,
      submitted_date: r.review_date
    }));

    return res.json(formatted);
  } catch (error) {
    logError('Get compliance reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get National Exam Reports
 * GET /api/principal/reports/national-exams
 */
async function getNationalExamReports(req, res) {
  try {
    const reports = await prisma.nationalExamReport.findMany({
      orderBy: { created_at: 'desc' }
    });

    return res.json(reports);
  } catch (error) {
    logError('Get national exam reports error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getAcademicReports,
  getAuditLogs,
  generateReport,
  generateAnnualReport,
  getAnnualReports,
  submitReportToWoreda,
  getComplianceReports,
  getNationalExamReports,
};
