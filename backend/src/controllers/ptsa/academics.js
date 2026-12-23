const { prisma, logError, resolveAcademicYear, resolveSIP, getAcademicClassId, resolvePtsaUserId } = require('./shared');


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
 * Get Full Financial Overview
 * GET /api/ptsa/financial/overview
 * Returns all financial data: budgets, income, expenditures, PTSA funds, procurements, advisories
 */
async function getFinancialOverview(req, res) {
  try {
    const fiscalYear = await resolveAcademicYear();

    const [budgets, incomeTransactions, expenditures, fundTransactions, purchaseRequests, advisories] =
      await Promise.all([
        prisma.budget.findMany({
          orderBy: [{ academic_year: 'desc' }, { created_at: 'desc' }],
          take: 10
        }),
        prisma.incomeTransaction.findMany({
          orderBy: { income_date: 'desc' },
          take: 50
        }),
        prisma.expenditure.findMany({
          orderBy: { expenditure_date: 'desc' },
          take: 50,
          include: {
            budget: { select: { budget_id: true, budget_name: true, academic_year: true } }
          }
        }),
        prisma.pTSAFundTransaction.findMany({
          orderBy: { transaction_date: 'desc' },
          take: 50,
          include: {
            created_by_user: { select: { user_id: true, full_name: true } }
          }
        }),
        prisma.purchaseRequest.findMany({
          where: { status: { in: ['APPROVED', 'ORDERED', 'RECEIVED'] } },
          orderBy: { created_at: 'desc' },
          take: 20,
          include: { supplier: { select: { supplier_id: true, supplier_name: true } } }
        }),
        prisma.budgetAdvisory.findMany({
          orderBy: { submitted_at: 'desc' },
          take: 20,
          include: {
            submitted_by_user: { select: { user_id: true, full_name: true } }
          }
        })
      ]);

    // Income added on the finance page is not linked to a budget, so sum all income.
    const totalIncomeAgg = await prisma.incomeTransaction.aggregate({
      _sum: { amount: true }
    });
    const incomeAmount = parseFloat(totalIncomeAgg._sum.amount || 0);

    const currentBudget = budgets.find((b) => b.academic_year === fiscalYear) || budgets[0] || null;
    const expenditureAmount = currentBudget ? parseFloat(currentBudget.spent_amount) : 0;

    // Expenditure breakdown by category across all budgets
    const allExpenditures = await prisma.expenditure.findMany({
      select: { category: true, amount: true }
    });
    const breakdownMap = {};
    allExpenditures.forEach((exp) => {
      breakdownMap[exp.category] = (breakdownMap[exp.category] || 0) + parseFloat(exp.amount);
    });
    const breakdownTotal = Object.values(breakdownMap).reduce((sum, val) => sum + val, 0);
    const expenditureBreakdown = Object.entries(breakdownMap).map(([category, amount]) => ({
      category,
      amount,
      percentage: breakdownTotal > 0 ? (amount / breakdownTotal) * 100 : 0
    }));

    // PTSA fund totals across all transactions
    let fundContributions = 0;
    let fundExpenses = 0;
    const fundTotalsAgg = await prisma.pTSAFundTransaction.groupBy({
      by: ['transaction_type'],
      _sum: { amount: true }
    });
    fundTotalsAgg.forEach((row) => {
      const amount = parseFloat(row._sum.amount || 0);
      if (row.transaction_type === 'CONTRIBUTION') fundContributions = amount;
      else if (row.transaction_type === 'EXPENSE') fundExpenses = amount;
    });

    const procurementReports = purchaseRequests.map((pr) => ({
      procurement_id: pr.request_id,
      request_number: pr.request_number,
      item_name: pr.item_name,
      quantity: pr.quantity,
      category: pr.category,
      amount: parseFloat(pr.total_cost || 0),
      purchase_date: pr.created_at,
      order_date: pr.order_date,
      vendor: pr.supplier?.supplier_name || 'Unknown',
      status: pr.status === 'RECEIVED' ? 'Completed' : pr.status
    }));

    res.json({
      fiscal_year: currentBudget?.academic_year || fiscalYear,
      budget_summary: {
        fiscal_year: currentBudget?.academic_year || fiscalYear,
        total_income: incomeAmount,
        total_expenditure: expenditureAmount,
        balance: incomeAmount - expenditureAmount
      },
      budgets: budgets.map((b) => ({
        budget_id: b.budget_id,
        budget_name: b.budget_name,
        academic_year: b.academic_year,
        total_amount: parseFloat(b.total_amount),
        allocated_amount: parseFloat(b.allocated_amount),
        spent_amount: parseFloat(b.spent_amount),
        remaining_amount: parseFloat(b.remaining_amount),
        status: b.status
      })),
      income_transactions: incomeTransactions.map((t) => ({
        income_id: t.income_id,
        income_source: t.income_source,
        amount: parseFloat(t.amount),
        description: t.description,
        income_date: t.income_date,
        reference: t.reference
      })),
      expenditures: expenditures.map((e) => ({
        expenditure_id: e.expenditure_id,
        category: e.category,
        description: e.description,
        amount: parseFloat(e.amount),
        expenditure_date: e.expenditure_date,
        status: e.status,
        budget_name: e.budget?.budget_name || null,
        academic_year: e.budget?.academic_year || null
      })),
      expenditure_breakdown: expenditureBreakdown,
      ptsa_funds: [
        {
          fund_id: 1,
          fund_name: 'PTSA General Fund',
          total_contributions: fundContributions,
          total_used: fundExpenses,
          remaining_balance: fundContributions - fundExpenses,
          description: 'General PTSA contributions and expenditures'
        }
      ],
      fund_transactions: fundTransactions.map((t) => ({
        transaction_id: t.transaction_id,
        transaction_type: t.transaction_type,
        amount: parseFloat(t.amount),
        description: t.description,
        transaction_date: t.transaction_date,
        created_by: t.created_by_user?.full_name || null
      })),
      procurement_reports: procurementReports,
      budget_advisories: advisories.map((a) => ({
        advisory_id: a.advisory_id,
        recommendation: a.recommendation,
        priority: a.priority,
        status: a.status,
        submitted_at: a.submitted_at,
        submitted_by: a.submitted_by_user?.full_name || null
      }))
    });
  } catch (error) {
    logError('Error fetching financial overview:', error);
    res.status(500).json({ error: 'Failed to fetch financial overview' });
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
      academic_year: sip.academic_year || fiscalYear,
      description: `School Improvement Plan for academic year ${sip.academic_year || fiscalYear}`,
      goals: goals.map(g => (typeof g === 'string' ? g : (g?.title || g?.goal || JSON.stringify(g)))),
      start_date: sip.submitted_at || sip.created_at || new Date().toISOString(),
      end_date: sip.approved_at || null,
      status: sip.status === 'APPROVED' ? 'Active' : sip.status === 'SUBMITTED' ? 'Submitted' : 'Draft'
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
        initiative_name: typeof item === 'object' ? item.title || item.task || `Initiative ${index + 1}` : String(item),
        description: typeof item === 'object' ? item.description || '' : '',
        status: progressItem ? progressItem.status : 'NOT_STARTED',
        completion_percentage: progressItem ? progressItem.progress_percentage : 0,
        target_date: (typeof item === 'object' && item.deadline) || sip.approved_at || sip.created_at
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
      const year = parseInt(String(report.academic_year).split('-')[0], 10) || new Date(report.created_at).getFullYear();

      return {
        report_id: report.report_id,
        year,
        academic_year: report.academic_year,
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
 * Get SIP Feedback submitted by PTSA
 * GET /api/ptsa/sic/feedback
 */
async function getSIPFeedback(req, res) {
  try {
    const sip = await resolveSIP();
    if (!sip) return res.json([]);

    const items = await prisma.sIPFeedback.findMany({
      where: { sip_id: sip.sip_id },
      include: {
        submitted_by_user: { select: { full_name: true, role: true } }
      },
      orderBy: { submitted_at: 'desc' },
      take: 25
    });

    res.json(items.map(item => ({
      feedback_id: item.feedback_id,
      sip_id: item.sip_id,
      feedback: item.feedback,
      submitted_by: item.submitted_by_user?.full_name || 'PTSA Representative',
      submitted_role: item.submitted_by_user?.role || 'PTSA_REPRESENTATIVE',
      submitted_at: item.submitted_at
    })));
  } catch (error) {
    logError('Error fetching SIP feedback:', error);
    res.status(500).json({ error: 'Failed to fetch SIP feedback' });
  }
}


/**
 * Submit SIP Feedback
 * POST /api/ptsa/sic/feedback
 */
async function submitSIPFeedback(req, res) {
  try {
    const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';

    if (!feedback) {
      return res.status(400).json({ error: 'Feedback text is required' });
    }

    const sip = await resolveSIP();

    if (!sip) {
      return res.status(400).json({ error: 'No school improvement plan is available for feedback' });
    }

    const userId = await resolvePtsaUserId(req);
    if (!userId) {
      return res.status(404).json({ error: 'PTSA representative not found' });
    }

    const created = await prisma.sIPFeedback.create({
      data: {
        sip_id: sip.sip_id,
        submitted_by: userId,
        feedback
      }
    });

    res.status(201).json({ success: true, message: 'Feedback submitted successfully', feedback_id: created.feedback_id });
  } catch (error) {
    logError('Error submitting SIP feedback:', error);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
}

module.exports = {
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
  getFinancialOverview,
  submitBudgetAdvisory,
  getSchoolImprovementPlan,
  getSIPProgress,
  getSICMeetingMinutes,
  getAnnualReports,
  getSIPFeedback,
  submitSIPFeedback,
};
