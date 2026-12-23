const { prisma, logError, buildNormalizedAllocations } = require('./shared');


// ==================== DASHBOARD & OVERVIEW ====================

/**
 * Get Executive Dashboard Data
 * GET /api/principal/dashboard
 */
async function getExecutiveDashboard(req, res) {
  try {
    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { is_current: true }
    });

    // Get total enrollment
    const totalStudents = await prisma.student.count();
    
    // Get today's attendance
    const today = new Date().toISOString().split('T')[0];
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: { date: new Date(today) }
    });
    const presentCount = attendanceRecords.filter(r => r.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? ((presentCount / attendanceRecords.length) * 100).toFixed(1) 
      : 0;

    // Get staff count
    const staffCount = await prisma.teacher.count();

    // Get average grades by grade level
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

    const gradeLevelAverages = {};
    grades.forEach(grade => {
      const className = grade.submission.student.current_class?.class_name || 'Unknown';
      const gradeLevel = className.match(/\d+/)?.[0] || 'Unknown';
      
      if (!gradeLevelAverages[gradeLevel]) {
        gradeLevelAverages[gradeLevel] = { total: 0, count: 0 };
      }
      gradeLevelAverages[gradeLevel].total += Number(grade.score);
      gradeLevelAverages[gradeLevel].count += 1;
    });

    const averageGrades = {};
    Object.keys(gradeLevelAverages).forEach(level => {
      averageGrades[level] = (
        gradeLevelAverages[level].total / gradeLevelAverages[level].count
      ).toFixed(2);
    });

    // Get budget summary
    const budget = await prisma.budget.findFirst({
      where: { 
        academic_year: currentYear?.year_name || '2024-2025',
        status: 'ACTIVE'
      }
    });

    const financialHealth = budget ? {
      total_budget: Number(budget.total_amount),
      spent: Number(budget.spent_amount),
      remaining: Number(budget.remaining_amount),
      utilization_rate: budget.total_amount > 0 
        ? ((budget.spent_amount / budget.total_amount) * 100).toFixed(1)
        : 0
    } : null;

    return res.json({
      total_enrollment: totalStudents,
      attendance_rate: parseFloat(attendanceRate),
      staff_count: staffCount,
      average_grades_by_level: averageGrades,
      financial_health: financialHealth,
      academic_year: currentYear?.year_name || '2024-2025'
    });
  } catch (error) {
    logError('Dashboard error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Key Performance Indicators
 * GET /api/principal/kpi
 */
async function getKPIs(req, res) {
  try {
    // Mock data for national exam performance
    const nationalExamPerformance = {
      egsece_pass_rate: 78.5,
      esslce_pass_rate: 82.3,
      school_ranking: 3,
      total_schools_in_district: 15
    };

    // Budget utilization
    const budget = await prisma.budget.findFirst({
      where: { status: 'ACTIVE' }
    });

    const budgetUtilization = budget ? {
      utilization_rate: ((budget.spent_amount / budget.total_amount) * 100).toFixed(1)
    } : null;

    // Teacher-student ratio
    const studentCount = await prisma.student.count();
    const teacherCount = await prisma.teacher.count();
    const teacherStudentRatio = teacherCount > 0 
      ? (studentCount / teacherCount).toFixed(1) 
      : 0;

    return res.json({
      national_exam_performance: nationalExamPerformance,
      budget_utilization: budgetUtilization,
      teacher_student_ratio: parseFloat(teacherStudentRatio)
    });
  } catch (error) {
    logError('KPI error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Compliance Status
 * GET /api/principal/compliance
 */
async function getComplianceStatus(req, res) {
  try {
    // Check compliance items
    const complianceItems = {
      teacher_licensing: { status: 'COMPLIANT', last_checked: new Date() },
      safety_requirements: { status: 'COMPLIANT', last_checked: new Date() },
      reporting_deadlines: { status: 'WARNING', last_checked: new Date() },
      budget_submission: { status: 'COMPLIANT', last_checked: new Date() }
    };

    // Overall status
    const hasWarning = Object.values(complianceItems).some(item => item.status === 'WARNING');
    const hasNonCompliant = Object.values(complianceItems).some(item => item.status === 'NON_COMPLIANT');
    
    const overallStatus = hasNonCompliant ? 'NON_COMPLIANT' : (hasWarning ? 'WARNING' : 'COMPLIANT');

    return res.json({
      overall_status: overallStatus,
      items: complianceItems
    });
  } catch (error) {
    logError('Compliance error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Recent Alerts & Actions
 * GET /api/principal/alerts
 */
async function getRecentAlerts(req, res) {
  try {
    const alerts = [];

    // Pending approval requests
    const pendingExpenditures = await prisma.expenditure.count({
      where: { status: 'PENDING' }
    });
    if (pendingExpenditures > 0) {
      alerts.push({
        type: 'BUDGET_APPROVAL',
        message: `${pendingExpenditures} expenditure requests pending approval`,
        priority: 'HIGH',
        created_at: new Date()
      });
    }

    // Grievances
    const pendingGrievances = await prisma.grievance.count({
      where: { status: 'PENDING' }
    });
    if (pendingGrievances > 0) {
      alerts.push({
        type: 'GRIEVANCE',
        message: `${pendingGrievances} grievances require attention`,
        priority: 'MEDIUM',
        created_at: new Date()
      });
    }

    // PTSA feedback
    const pendingPTSAFeedback = await prisma.pTSAFeedback.count({
      where: { status: 'PENDING' }
    });
    if (pendingPTSAFeedback > 0) {
      alerts.push({
        type: 'PTSA_FEEDBACK',
        message: `${pendingPTSAFeedback} PTSA feedback items pending response`,
        priority: 'MEDIUM',
        created_at: new Date()
      });
    }

    return res.json(alerts);
  } catch (error) {
    logError('Alerts error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}


/**
 * Get Notification & Pending Approval Summary
 * GET /api/principal/notifications/summary
 */
async function getNotificationSummary(req, res) {
  try {
    const [
      pendingExpenditures,
      pendingPurchaseRequests,
      pendingFacilities,
      pendingSIPs,
      pendingPTSAFeedback,
      pendingGrievances,
      pendingDiscipline,
      pendingLeaves,
      pendingTransfers,
      activeBudget,
    ] = await Promise.all([
      prisma.expenditure.count({ where: { status: 'PENDING' } }),
      prisma.purchaseRequest.count({ where: { status: 'PENDING' } }),
      prisma.facilityBooking.count({ where: { status: 'PENDING' } }),
      prisma.schoolImprovementPlan.count({ where: { status: 'PENDING' } }),
      prisma.pTSAFeedback.count({ where: { status: 'PENDING' } }),
      prisma.grievance.count({ where: { status: { in: ['PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'OPEN'] } } }),
      prisma.disciplinaryAction.count({ where: { status: 'PENDING' } }),
      prisma.staffLeaveRequest.count({ where: { status: 'PENDING' } }),
      prisma.staffTransfer.count({ where: { status: 'PENDING' } }),
      prisma.budget.findFirst({ where: { status: 'ACTIVE' }, include: { expenditures: true } }),
    ]);

    const normalizedAllocations = buildNormalizedAllocations(activeBudget);
    const pendingAllocations = normalizedAllocations.filter((a) => a.status === 'PENDING').length;

    const counts = {
      expenditures: pendingExpenditures,
      purchase_requests: pendingPurchaseRequests,
      allocations: pendingAllocations,
      facility_bookings: pendingFacilities,
      financial_total: pendingExpenditures + pendingPurchaseRequests + pendingAllocations + pendingFacilities,
      sips: pendingSIPs,
      ptsa_feedback: pendingPTSAFeedback,
      governance_total: pendingSIPs + pendingPTSAFeedback,
      grievances: pendingGrievances,
      discipline: pendingDiscipline,
      leave_requests: pendingLeaves,
      transfers: pendingTransfers,
      grievances_total: pendingGrievances + pendingDiscipline + pendingLeaves + pendingTransfers,
    };
    const total = counts.financial_total + counts.governance_total + counts.grievances_total;

    const items = [];
    if (pendingAllocations > 0) {
      items.push({
        id: 'allocations',
        category: 'FINANCIAL',
        title: `${pendingAllocations} budget allocation${pendingAllocations > 1 ? 's' : ''} awaiting review`,
        description: 'Review and approve or flag category allocations from Finance',
        href: '/principal/financial',
        count: pendingAllocations,
        priority: 'HIGH',
      });
    }
    if (pendingExpenditures > 0) {
      items.push({
        id: 'expenditures',
        category: 'FINANCIAL',
        title: `${pendingExpenditures} expenditure request${pendingExpenditures > 1 ? 's' : ''} pending`,
        description: 'Approve or reject submitted school expenses',
        href: '/principal/financial',
        count: pendingExpenditures,
        priority: 'HIGH',
      });
    }
    if (pendingPurchaseRequests > 0) {
      items.push({
        id: 'purchase_requests',
        category: 'FINANCIAL',
        title: `${pendingPurchaseRequests} purchase request${pendingPurchaseRequests > 1 ? 's' : ''} pending`,
        description: 'Approve or reject Finance Officer purchase requests',
        href: '/principal/financial',
        count: pendingPurchaseRequests,
        priority: 'MEDIUM',
      });
    }
    if (pendingFacilities > 0) {
      items.push({
        id: 'facility_bookings',
        category: 'FINANCIAL',
        title: `${pendingFacilities} facility booking${pendingFacilities > 1 ? 's' : ''} pending`,
        description: 'Approve or decline requested campus facilities',
        href: '/principal/financial',
        count: pendingFacilities,
        priority: 'MEDIUM',
      });
    }
    if (pendingSIPs > 0) {
      items.push({
        id: 'sips',
        category: 'GOVERNANCE',
        title: `${pendingSIPs} School Improvement Plan${pendingSIPs > 1 ? 's' : ''} awaiting approval`,
        description: 'Review SIC improvement plan submissions',
        href: '/principal/governance',
        count: pendingSIPs,
        priority: 'HIGH',
      });
    }
    if (pendingPTSAFeedback > 0) {
      items.push({
        id: 'ptsa_feedback',
        category: 'GOVERNANCE',
        title: `${pendingPTSAFeedback} PTSA feedback item${pendingPTSAFeedback > 1 ? 's' : ''} awaiting response`,
        description: 'Respond to parent & community feedback',
        href: '/principal/governance',
        count: pendingPTSAFeedback,
        priority: 'MEDIUM',
      });
    }
    if (pendingGrievances > 0) {
      items.push({
        id: 'grievances',
        category: 'GRIEVANCES',
        title: `${pendingGrievances} grievance${pendingGrievances > 1 ? 's' : ''} require resolution`,
        description: 'Resolve or escalate active grievances',
        href: '/principal/grievances',
        count: pendingGrievances,
        priority: 'HIGH',
      });
    }
    if (pendingDiscipline > 0) {
      items.push({
        id: 'discipline',
        category: 'DISCIPLINE',
        title: `${pendingDiscipline} disciplinary action${pendingDiscipline > 1 ? 's' : ''} pending approval`,
        description: 'Review recommended student disciplinary actions',
        href: '/principal/grievances',
        count: pendingDiscipline,
        priority: 'HIGH',
      });
    }
    if (pendingLeaves > 0) {
      items.push({
        id: 'leave_requests',
        category: 'WELFARE',
        title: `${pendingLeaves} staff leave request${pendingLeaves > 1 ? 's' : ''} pending`,
        description: 'Approve or reject staff leave requests',
        href: '/principal/grievances',
        count: pendingLeaves,
        priority: 'MEDIUM',
      });
    }
    if (pendingTransfers > 0) {
      items.push({
        id: 'transfers',
        category: 'WELFARE',
        title: `${pendingTransfers} staff transfer request${pendingTransfers > 1 ? 's' : ''} pending`,
        description: 'Review pending staff transfer requests',
        href: '/principal/grievances',
        count: pendingTransfers,
        priority: 'MEDIUM',
      });
    }

    return res.json({
      total,
      counts,
      items,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    logError('Get notification summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  getExecutiveDashboard,
  getKPIs,
  getComplianceStatus,
  getRecentAlerts,
  getNotificationSummary,
};
