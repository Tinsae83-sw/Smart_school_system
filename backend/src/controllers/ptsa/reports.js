const { path, fs, prisma, logError, reportsDir, buildPdfFile, buildSchoolPerformanceContent, buildPTSAActivityContent } = require('./shared');


/**
 * Get Reports
 * GET /api/ptsa/reports
 */
async function getReports(req, res) {
  try {
    const reports = await prisma.report.findMany({
      orderBy: { generated_at: 'desc' },
      take: 50
    });

    const ptsaTypes = new Set(['school_performance', 'ptsa_activity']);
    const result = reports
      .filter(r => ptsaTypes.has(r.data?.type))
      .slice(0, 20)
      .map(r => ({
      report_id: r.report_id,
      title: r.title,
      type: r.data?.type === 'ptsa_activity' ? 'PTSA Activity' : 'School Performance',
      description: r.data?.academic_year ? `Academic year ${r.data.academic_year}` : 'Generated report',
      generated_at: r.generated_at,
      has_file: Boolean(r.data?.file_path),
      file_url: `/api/ptsa/reports/${r.report_id}/download`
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
    const generatedBy = req.user.user_id;
    const content = await buildSchoolPerformanceContent();
    const { fiscalYear, generatedAt } = content;

    const fileName = `${content.filePrefix}-${Date.now()}.pdf`;
    await buildPdfFile({
      title: content.title,
      subtitle: `${fiscalYear} · Generated ${generatedAt.toLocaleDateString()}`,
      fileName,
      sections: content.sections
    });

    await prisma.report.create({
      data: {
        generated_by: generatedBy,
        title: `School Performance Report - ${fiscalYear}`,
        data: {
          type: 'school_performance',
          academic_year: fiscalYear,
          generated_at: generatedAt.toISOString(),
          file_path: fileName,
          summary: content.summary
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
    const generatedBy = req.user.user_id;
    const content = await buildPTSAActivityContent();
    const { fiscalYear, generatedAt } = content;

    const fileName = `${content.filePrefix}-${Date.now()}.pdf`;
    await buildPdfFile({
      title: content.title,
      subtitle: `${fiscalYear} · Generated ${generatedAt.toLocaleDateString()}`,
      fileName,
      sections: content.sections
    });

    await prisma.report.create({
      data: {
        generated_by: generatedBy,
        title: `PTSA Activity Report - ${fiscalYear}`,
        data: {
          type: 'ptsa_activity',
          academic_year: fiscalYear,
          generated_at: generatedAt.toISOString(),
          file_path: fileName,
          summary: content.summary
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

    let fileName = report.data?.file_path;
    let filePath = fileName ? path.join(reportsDir, path.basename(fileName)) : null;

    if (!filePath || !fs.existsSync(filePath)) {
      const builder = report.data?.type === 'ptsa_activity'
        ? buildPTSAActivityContent
        : report.data?.type === 'school_performance'
          ? buildSchoolPerformanceContent
          : null;

      if (!builder) {
        return res.status(404).json({ error: 'No file is available for this report.' });
      }

      const content = await builder();
      fileName = fileName || `${content.filePrefix}-report-${report.report_id}.pdf`;
      const safeName = path.basename(fileName);
      filePath = path.join(reportsDir, safeName);

      await buildPdfFile({
        title: content.title,
        subtitle: `${content.fiscalYear} · Generated ${content.generatedAt.toLocaleDateString()}`,
        fileName: safeName,
        sections: content.sections
      });

      await prisma.report.update({
        where: { report_id: report.report_id },
        data: { data: { ...report.data, file_path: safeName } }
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.title.replace(/[^\w\- ]+/g, '')}.pdf"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    logError('Error downloading report:', error);
    res.status(500).json({ error: 'Failed to download report' });
  }
}

module.exports = {
  getReports,
  getPTSAActivities,
  generateSchoolPerformanceReport,
  generatePTSAActivityReport,
  downloadReport,
};
