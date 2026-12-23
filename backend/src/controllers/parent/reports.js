const { prisma, logError, getParentId } = require('./shared');

// ============================================
// 17. REPORTS & EXPORT
// ============================================

exports.generateAcademicReport = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term, include_charts, include_comments } = req.body;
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

    // Create report record
    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const report = await prisma.report.create({
      data: {
        generated_by: parent.user_id,
        title: `Academic Report - Child ${childId}`,
        data: {
          type: 'ACADEMIC',
          child_id: childId,
          term,
          include_charts,
          include_comments
        }
      }
    });

    res.json({
      report_id: report.report_id,
      status: 'GENERATING',
      estimated_completion: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    });
  } catch (error) {
    logError('Error in generateAcademicReport:', error);
    res.status(500).json({ error: 'Failed to generate academic report' });
  }
};

exports.generateAttendanceReport = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term, include_calendar } = req.body;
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

    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const report = await prisma.report.create({
      data: {
        generated_by: parent.user_id,
        title: `Attendance Report - Child ${childId}`,
        data: {
          type: 'ATTENDANCE',
          child_id: childId,
          term,
          include_calendar
        }
      }
    });

    res.json({
      report_id: report.report_id,
      status: 'GENERATING',
      estimated_completion: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    });
  } catch (error) {
    logError('Error in generateAttendanceReport:', error);
    res.status(500).json({ error: 'Failed to generate attendance report' });
  }
};

exports.generateConductReport = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term, include_comments } = req.body;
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

    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const report = await prisma.report.create({
      data: {
        generated_by: parent.user_id,
        title: `Conduct Report - Child ${childId}`,
        data: {
          type: 'CONDUCT',
          child_id: childId,
          term,
          include_comments
        }
      }
    });

    res.json({
      report_id: report.report_id,
      status: 'GENERATING',
      estimated_completion: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    });
  } catch (error) {
    logError('Error in generateConductReport:', error);
    res.status(500).json({ error: 'Failed to generate conduct report' });
  }
};

exports.generateCombinedReport = async (req, res) => {
  try {
    const { childId } = req.params;
    const { term, include_charts, include_comments } = req.body;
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

    const parent = await prisma.parent.findUnique({
      where: { parent_id: parentId },
      include: { user: true }
    });
    const report = await prisma.report.create({
      data: {
        generated_by: parent.user_id,
        title: `Combined Report - Child ${childId}`,
        data: {
          type: 'COMBINED',
          child_id: childId,
          term,
          include_charts,
          include_comments
        }
      }
    });

    res.json({
      report_id: report.report_id,
      status: 'GENERATING',
      estimated_completion: new Date(Date.now() + 10 * 60 * 1000).toISOString()
    });
  } catch (error) {
    logError('Error in generateCombinedReport:', error);
    res.status(500).json({ error: 'Failed to generate combined report' });
  }
};

exports.exportDataToCSV = async (req, res) => {
  try {
    const { childId } = req.params;
    const { type = 'all', term } = req.query;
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

    // Mock CSV data
    const csvData = 'Subject,Grade,Attendance\nMathematics,85,88%\nEnglish,92,90%';
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${type}-child${childId}.csv`);
    res.send(csvData);
  } catch (error) {
    logError('Error in exportDataToCSV:', error);
    res.status(500).json({ error: 'Failed to export data to CSV' });
  }
};

exports.downloadGeneratedReport = async (req, res) => {
  try {
    const { reportId } = req.params;

    const report = await prisma.report.findUnique({
      where: { report_id: parseInt(reportId) }
    });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    // Mock file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=report-${reportId}.pdf`);
    res.send('Mock report PDF');
  } catch (error) {
    logError('Error in downloadGeneratedReport:', error);
    res.status(500).json({ error: 'Failed to download generated report' });
  }
};
