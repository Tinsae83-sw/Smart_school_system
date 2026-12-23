const { prisma, logError, resolvePtsaUserId, normalizeComplianceStatus, normalizeFindings, normalizeProposalStatus } = require('./shared');


/**
 * Get Woreda Reports
 * GET /api/ptsa/compliance/woreda-reports
 */
async function getWoredaReports(req, res) {
  try {
    const [complianceReports, annualReports] = await Promise.all([
      prisma.complianceReport.findMany({
        orderBy: { created_at: 'desc' },
        take: 25
      }),
      prisma.annualSchoolReport.findMany({
        orderBy: { created_at: 'desc' },
        take: 15
      })
    ]);

    const mappedCompliance = complianceReports.map(r => {
      const findings = normalizeFindings(r.findings);
      const summary = findings.length > 0
        ? findings.slice(0, 2).join(' • ')
        : `${r.compliance_type.replace(/_/g, ' ')} compliance review for ${r.academic_year}`;
      return {
        report_id: `comp-${r.compliance_id}`,
        report_type: r.compliance_type.replace(/_/g, ' '),
        title: r.report_name,
        academic_year: r.academic_year,
        submission_date: r.review_date || r.created_at,
        status: normalizeComplianceStatus(r.status),
        summary,
        findings,
        action_required: Boolean(r.action_required),
        file_url: null
      };
    });

    const mappedAnnual = annualReports.map(r => {
      const dataObj = r.report_data && typeof r.report_data === 'object' ? r.report_data : {};
      const highlights = [];
      if (dataObj.total_students != null) highlights.push(`Students: ${dataObj.total_students}`);
      if (dataObj.pass_rate != null) highlights.push(`Pass rate: ${dataObj.pass_rate}%`);
      if (dataObj.attendance_rate != null) highlights.push(`Attendance: ${dataObj.attendance_rate}%`);
      return {
        report_id: `annual-${r.report_id}`,
        report_type: 'ANNUAL WOREDA REPORT',
        title: `Annual School Report (${r.academic_year})`,
        academic_year: r.academic_year,
        submission_date: r.submission_date || r.created_at,
        status: r.submitted_to_woreda ? 'Submitted' : 'Pending',
        summary: highlights.length > 0
          ? highlights.join(' • ')
          : `Comprehensive annual school report for academic year ${r.academic_year}`,
        findings: highlights,
        action_required: !r.submitted_to_woreda,
        file_url: r.pdf_url || null
      };
    });

    const combined = [...mappedCompliance, ...mappedAnnual]
      .sort((a, b) => new Date(b.submission_date) - new Date(a.submission_date));

    res.json(combined);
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
    const [
      studentCount,
      teacherCount,
      attendanceGroups,
      latestExamReport,
      examResults,
      budgets,
      complianceReports
    ] = await Promise.all([
      prisma.student.count(),
      prisma.teacher.count(),
      prisma.attendanceRecord.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.nationalExamReport.findFirst({ orderBy: { created_at: 'desc' } }),
      prisma.nationalExamResult.findMany({ select: { percentage: true } }),
      prisma.budget.findMany({ orderBy: { academic_year: 'desc' }, take: 5 }),
      prisma.complianceReport.findMany({ select: { status: true, updated_at: true } })
    ]);

    const now = new Date();
    const ratio = teacherCount > 0 ? `1:${Math.max(1, Math.round(studentCount / teacherCount))}` : 'N/A';

    const totalAttendance = attendanceGroups.reduce((sum, g) => sum + g._count._all, 0);
    const presentCount = attendanceGroups
      .filter(g => g.status === 'PRESENT' || g.status === 'LATE')
      .reduce((sum, g) => sum + g._count._all, 0);
    const attendanceRate = totalAttendance > 0
      ? `${((presentCount / totalAttendance) * 100).toFixed(1)}%`
      : 'N/A';

    let passRateText = 'N/A';
    if (latestExamReport) {
      passRateText = `${Number(latestExamReport.pass_rate).toFixed(1)}% (${latestExamReport.exam_type})`;
    } else if (examResults.length > 0) {
      const valid = examResults.map(r => Number(r.percentage)).filter(Number.isFinite);
      if (valid.length > 0) {
        const passed = valid.filter(p => p >= 50).length;
        passRateText = `${((passed / valid.length) * 100).toFixed(1)}%`;
      }
    }

    const totalAllocated = budgets.reduce((sum, b) => sum + Number(b.total_amount || 0), 0);
    const totalSpent = budgets.reduce((sum, b) => sum + Number(b.spent_amount || 0), 0);
    const budgetUtilization = totalAllocated > 0
      ? `${Math.round((totalSpent / totalAllocated) * 100)}%`
      : 'N/A';

    const compliantCount = complianceReports.filter(r => r.status === 'COMPLIANT').length;
    const complianceSummary = complianceReports.length > 0
      ? `${compliantCount}/${complianceReports.length} Compliant`
      : 'No Audits Yet';

    const metrics = [
      {
        metric_id: 1,
        metric_name: 'Student Enrollment',
        value: studentCount.toLocaleString(),
        category: 'Academic',
        last_updated: now
      },
      {
        metric_id: 2,
        metric_name: 'Pass Rate (National Exams)',
        value: passRateText,
        category: 'Academic',
        last_updated: latestExamReport?.created_at || now
      },
      {
        metric_id: 3,
        metric_name: 'Teacher-Student Ratio',
        value: ratio,
        category: 'Academic',
        last_updated: now
      },
      {
        metric_id: 4,
        metric_name: 'Attendance Rate',
        value: attendanceRate,
        category: 'Attendance',
        last_updated: now
      },
      {
        metric_id: 5,
        metric_name: 'Budget Utilization',
        value: budgetUtilization,
        category: 'Financial',
        last_updated: now
      },
      {
        metric_id: 6,
        metric_name: 'Compliance Audits',
        value: complianceSummary,
        category: 'Governance',
        last_updated: complianceReports[0]?.updated_at || now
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
    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const ptsaUsers = await prisma.user.findMany({
      where: { role: 'PTSA_REPRESENTATIVE' },
      select: { user_id: true }
    });
    const submitterIds = [...new Set([userId, ...ptsaUsers.map(u => u.user_id)])];

    const recommendations = await prisma.sICRecommendation.findMany({
      where: { submitted_by: { in: submitterIds } },
      orderBy: { submitted_at: 'desc' },
      take: 30
    });

    const result = recommendations.map(r => ({
      proposal_id: r.recommendation_id,
      title: r.title,
      description: r.description,
      category: r.category,
      priority: r.priority,
      status: normalizeProposalStatus(r.status),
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
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'General';
    const rawPriority = typeof req.body?.priority === 'string' ? req.body.priority.toUpperCase() : 'MEDIUM';
    const priority = ['LOW', 'MEDIUM', 'HIGH'].includes(rawPriority) ? rawPriority : 'MEDIUM';

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const principal = await prisma.user.findFirst({
      where: { role: { in: ['PRINCIPAL', 'ADMIN', 'SUPER_ADMIN'] }, is_active: true },
      orderBy: { user_id: 'asc' },
      select: { user_id: true }
    });

    const created = await prisma.sICRecommendation.create({
      data: {
        title,
        description,
        category: category || 'General',
        priority,
        submitted_by: userId,
        submitted_to: principal?.user_id || userId,
        status: 'PENDING'
      }
    });

    res.status(201).json({
      success: true,
      message: 'Policy proposal submitted successfully',
      proposal_id: created.recommendation_id
    });
  } catch (error) {
    logError('Error submitting policy proposal:', error);
    res.status(500).json({ error: 'Failed to submit policy proposal' });
  }
}

module.exports = {
  getWoredaReports,
  getPublicMetrics,
  getPolicyProposals,
  submitPolicyProposal,
};
