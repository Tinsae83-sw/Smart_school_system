const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 3. VIEW CHILD'S ATTENDANCE (READ-ONLY)
// ============================================

exports.getAttendanceSummary = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: parseInt(childId),
        date: {
          gte: new Date(new Date().setMonth(new Date().getMonth() - 6))
        }
      }
    });

    // Group by month
    const monthlyData = {};
    attendanceRecords.forEach(ar => {
      const date = new Date(ar.date);
      const monthKey = date.toISOString().slice(0, 7);

      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          period: monthKey,
          month: date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' }),
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          total: 0
        };
      }

      monthlyData[monthKey].total++;
      if (ar.status === 'PRESENT') {
        monthlyData[monthKey].present++;
      } else if (ar.status === 'ABSENT') {
        monthlyData[monthKey].absent++;
      } else if (ar.status === 'LATE') {
        monthlyData[monthKey].late++;
      } else if (ar.status === 'EXCUSED') {
        monthlyData[monthKey].excused++;
      }
    });

    // Calculate percentages and convert to array
    const summaryArray = Object.values(monthlyData).map(month => ({
      period: month.period,
      month: month.month,
      present: month.present,
      absent: month.absent,
      late: month.late,
      excused: month.excused,
      total: month.total,
      percentage: month.total > 0 ? Math.round((month.present / month.total) * 100) : 0
    })).sort((a, b) => b.period.localeCompare(a.period)); // most recent first

    res.json(summaryArray);
  } catch (error) {
    logError('Error in getAttendanceSummary:', error);
    res.status(500).json({ error: 'Failed to fetch attendance summary' });
  }
};

exports.getDailyAttendance = async (req, res) => {
  try {
    const { childId } = req.params;
    const { start_date, end_date, page = 1, limit = 30 } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      },
      include: {
        student: {
          include: {
            current_class: true,
            user: true
          }
        }
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const whereClause = {
      student_id: parseInt(childId)
    };

    if (start_date && end_date) {
      whereClause.date = {
        gte: new Date(start_date),
        lte: new Date(end_date)
      };
    }

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: whereClause,
      orderBy: { date: 'desc' },
      skip: (parseInt(page) - 1) * parseInt(limit),
      take: parseInt(limit)
    });

    const total = await prisma.attendanceRecord.count({ where: whereClause });

    // Return array format for /attendance endpoint, object with pagination for /attendance/daily
    if (!start_date && !end_date && page === '1' && limit === '30') {
      // Simplified format for frontend /attendance endpoint
      res.json(attendanceRecords.map(ar => ({
        attendance_id: ar.record_id,
        date: ar.date.toISOString().split('T')[0],
        status: ar.status,
        remark: ar.remarks || ''
      })));
    } else {
      // Full format with pagination for /attendance/daily endpoint
      res.json({
        attendance: attendanceRecords.map(ar => ({
          attendance_id: ar.record_id,
          date: ar.date.toISOString().split('T')[0],
          status: ar.status,
          remarks: ar.remarks || '',
          class_name: studentParent.student.current_class?.class_name || 'Not assigned'
        })),
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          total_pages: Math.ceil(total / parseInt(limit))
        }
      });
    }
  } catch (error) {
    logError('Error in getDailyAttendance:', error);
    res.status(500).json({ error: 'Failed to fetch daily attendance' });
  }
};

exports.getMonthlyAttendance = async (req, res) => {
  try {
    const { childId } = req.params;
    const { year = new Date().getFullYear(), month = new Date().getMonth() + 1 } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: parseInt(childId),
        date: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    // Create calendar view
    const calendar = [];
    const daysInMonth = endDate.getDate();
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month - 1, day);
      const record = attendanceRecords.find(ar => 
        ar.date.toDateString() === date.toDateString()
      );
      
      calendar.push({
        day,
        date: date.toISOString().split('T')[0],
        status: record ? record.status : 'NOT_RECORDED',
        remarks: record?.remarks || ''
      });
    }

    const present = attendanceRecords.filter(ar => ar.status === 'PRESENT').length;
    const absent = attendanceRecords.filter(ar => ar.status === 'ABSENT').length;
    const late = attendanceRecords.filter(ar => ar.status === 'LATE').length;
    const total = attendanceRecords.length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

    res.json({
      month: `${year}-${month.toString().padStart(2, '0')}`,
      calendar,
      summary: {
        present,
        absent,
        late,
        total,
        percentage
      }
    });
  } catch (error) {
    logError('Error in getMonthlyAttendance:', error);
    res.status(500).json({ error: 'Failed to fetch monthly attendance' });
  }
};

exports.getAttendanceTrends = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock trend data
    const trends = {
      monthly_data: [
        { month: '2025-08', present: 20, absent: 1, late: 0, percentage: 95 },
        { month: '2025-09', present: 18, absent: 2, late: 1, percentage: 86 },
        { month: '2025-10', present: 15, absent: 2, late: 1, percentage: 83 }
      ],
      pattern_analysis: {
        most_absent_day: 'Monday',
        most_late_day: 'Wednesday',
        improvement_needed: true
      }
    };

    res.json({ trends });
  } catch (error) {
    logError('Error in getAttendanceTrends:', error);
    res.status(500).json({ error: 'Failed to fetch attendance trends' });
  }
};

exports.getAbsenceReasons = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const absences = await prisma.attendanceRecord.findMany({
      where: {
        student_id: parseInt(childId),
        status: 'ABSENT'
      },
      orderBy: { date: 'desc' }
    });

    res.json({
      absences: absences.map(absence => ({
        date: absence.date.toISOString().split('T')[0],
        status: absence.status,
        reason: absence.remarks || 'Not provided',
        reported_by: 'Parent'
      }))
    });
  } catch (error) {
    logError('Error in getAbsenceReasons:', error);
    res.status(500).json({ error: 'Failed to fetch absence reasons' });
  }
};

exports.getAttendanceAlerts = async (req, res) => {
  try {
    const { childId } = req.params;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        student_id: parseInt(childId),
        date: {
          gte: new Date(new Date().setMonth(new Date().getMonth() - 3))
        }
      }
    });

    const presentDays = attendanceRecords.filter(ar => ar.status === 'PRESENT').length;
    const attendanceRate = attendanceRecords.length > 0 
      ? (presentDays / attendanceRecords.length) * 100 
      : 0;

    const alerts = [];
    if (attendanceRate < 80) {
      alerts.push({
        type: 'LOW_ATTENDANCE',
        threshold: 80,
        current_rate: Math.round(attendanceRate),
        message: 'Attendance has dropped below 80% threshold',
        severity: attendanceRate < 70 ? 'HIGH' : 'MEDIUM'
      });
    }

    res.json({ alerts });
  } catch (error) {
    logError('Error in getAttendanceAlerts:', error);
    res.status(500).json({ error: 'Failed to fetch attendance alerts' });
  }
};

exports.exportAttendanceReport = async (req, res) => {
  try {
    const { childId } = req.params;
    const { format = 'pdf', term } = req.query;
    const parentId = await getParentId(req);

    // Verify access
    const studentParent = await prisma.studentParent.findFirst({
      where: {
        parent_id: parentId,
        student_id: parseInt(childId)
      }
    });

    if (!studentParent) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mock file download response
    res.setHeader('Content-Type', format === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=attendance-report-child${childId}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
    
    // In a real implementation, generate the actual file
    res.send('Mock attendance report file');
  } catch (error) {
    logError('Error in exportAttendanceReport:', error);
    res.status(500).json({ error: 'Failed to export attendance report' });
  }
};
