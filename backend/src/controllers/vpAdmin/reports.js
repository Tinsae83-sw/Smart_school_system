const PDFDocument = require('pdfkit');
const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');

function dateRange(req) {
  const { start_date, end_date } = req.query;
  const range = {};
  if (start_date) range.gte = new Date(`${String(start_date).slice(0, 10)}T00:00:00.000Z`);
  if (end_date) range.lte = new Date(`${String(end_date).slice(0, 10)}T23:59:59.999Z`);
  return Object.keys(range).length ? range : null;
}

function sendPdf(res, build, filename) {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);
  build(doc);
  doc.end();
}

function header(doc, title, subtitle) {
  doc.fontSize(18).fillColor('#1e293b').text('Smart School Connect', { align: 'center' });
  doc.moveDown(0.3);
  doc.fontSize(14).fillColor('#0f172a').text(title, { align: 'center' });
  if (subtitle) {
    doc.moveDown(0.2);
    doc.fontSize(9).fillColor('#64748b').text(subtitle, { align: 'center' });
  }
  doc.moveDown(1);
  doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#cbd5e1').stroke();
  doc.moveDown(0.8);
}

function sectionTitle(doc, text) {
  doc.moveDown(0.4);
  doc.fontSize(11).fillColor('#334155').text(text);
  doc.moveDown(0.2);
}

function table(doc, columns, rows) {
  if (!rows.length) {
    doc.fontSize(9).fillColor('#64748b').text('No records found.');
    doc.moveDown(0.5);
    return;
  }
  const startX = 50;
  const colWidths = columns.map(c => c.width);
  let y = doc.y;

  const drawRow = (cells, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    let x = startX;
    const height = Math.max(...cells.map((c, i) => doc.heightOfString(String(c ?? '-'), { width: colWidths[i] - 6 })));
    if (y + height > 800) {
      doc.addPage();
      y = 50;
    }
    cells.forEach((cell, i) => {
      doc.text(String(cell ?? '-'), x + 3, y, { width: colWidths[i] - 6, continued: false });
      x += colWidths[i];
    });
    y += height + 4;
  };

  drawRow(columns.map(c => c.label), true);
  doc.moveTo(startX, y - 2).lineTo(startX + colWidths.reduce((a, b) => a + b, 0), y - 2).strokeColor('#e2e8f0').stroke();
  rows.forEach(r => drawRow(r));
  doc.y = y + 6;
}

function fmtDate(d) {
  if (!d) return '-';
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? '-' : date.toISOString().slice(0, 10);
}

function fmtMoney(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : '-';
}

async function assetReport(req, res) {
  const assets = await prisma.assetInventory.findMany({ orderBy: { asset_name: 'asc' } });
  const assignments = await prisma.assetAssignment.findMany({ orderBy: { assigned_date: 'desc' } });
  const maintenance = await prisma.assetMaintenance.findMany({ orderBy: { scheduled_date: 'desc' } });

  const byCategory = {};
  const byStatus = {};
  const byCondition = {};
  let totalValue = 0;
  for (const a of assets) {
    byCategory[a.category || 'UNCATEGORIZED'] = (byCategory[a.category || 'UNCATEGORIZED'] || 0) + 1;
    byStatus[a.status || 'UNKNOWN'] = (byStatus[a.status || 'UNKNOWN'] || 0) + 1;
    byCondition[a.condition || 'UNKNOWN'] = (byCondition[a.condition || 'UNKNOWN'] || 0) + 1;
    totalValue += Number(a.unit_cost || 0) * (a.quantity || 1);
  }

  const assetMap = new Map(assets.map(a => [a.asset_id, a]));

  sendPdf(res, doc => {
    header(doc, 'Asset Inventory Report', `Generated: ${new Date().toISOString().slice(0, 10)} | Total assets: ${assets.length}`);

    sectionTitle(doc, 'Summary');
    doc.fontSize(9).fillColor('#0f172a')
      .text(`Total assets: ${assets.length}`)
      .text(`Total estimated value: ${fmtMoney(totalValue)}`)
      .text(`Active assignments: ${assignments.filter(a => a.status === 'ASSIGNED').length}`)
      .text(`Maintenance records: ${maintenance.length}`);
    doc.moveDown(0.5);

    sectionTitle(doc, 'Assets by Category');
    table(doc,
      [{ label: 'Category', width: 250 }, { label: 'Count', width: 100 }],
      Object.entries(byCategory).map(([k, v]) => [k, v]));

    sectionTitle(doc, 'Assets by Status');
    table(doc,
      [{ label: 'Status', width: 250 }, { label: 'Count', width: 100 }],
      Object.entries(byStatus).map(([k, v]) => [k, v]));

    sectionTitle(doc, 'Asset Register');
    table(doc,
      [
        { label: 'Code', width: 80 }, { label: 'Name', width: 130 }, { label: 'Category', width: 80 },
        { label: 'Qty', width: 40 }, { label: 'Condition', width: 60 }, { label: 'Status', width: 60 },
        { label: 'Location', width: 80 }, { label: 'Unit Cost', width: 60 },
      ],
      assets.map(a => [
        a.asset_code, a.asset_name, a.category, a.quantity, a.condition, a.status,
        a.location, fmtMoney(a.unit_cost),
      ]));

    sectionTitle(doc, 'Assignment History');
    table(doc,
      [
        { label: 'Asset', width: 140 }, { label: 'Assigned To', width: 120 },
        { label: 'Assigned Date', width: 80 }, { label: 'Return Date', width: 80 }, { label: 'Status', width: 60 },
      ],
      assignments.map(a => [
        assetMap.get(a.asset_id)?.asset_name || `#${a.asset_id}`,
        a.assigned_to, fmtDate(a.assigned_date), fmtDate(a.return_date), a.status,
      ]));

    sectionTitle(doc, 'Maintenance Schedule');
    table(doc,
      [
        { label: 'Asset', width: 140 }, { label: 'Type', width: 80 }, { label: 'Scheduled', width: 80 },
        { label: 'Completed', width: 80 }, { label: 'Status', width: 60 }, { label: 'Cost', width: 60 },
      ],
      maintenance.map(m => [
        assetMap.get(m.asset_id)?.asset_name || `#${m.asset_id}`,
        m.maintenance_type, fmtDate(m.scheduled_date), fmtDate(m.completed_date), m.status, fmtMoney(m.cost),
      ]));
  }, 'asset-report.pdf');
}

async function facilityReport(req, res) {
  const range = dateRange(req);
  const facilities = await prisma.facility.findMany({ orderBy: { facility_name: 'asc' } });
  const bookingsWhere = range ? { booking_date: range } : {};
  const bookings = await prisma.facilityBooking.findMany({
    where: bookingsWhere,
    include: { facility: { select: { facility_name: true, capacity: true } } },
    orderBy: { booking_date: 'desc' },
  });
  const maintenance = await prisma.facilityMaintenance.findMany({ orderBy: { created_at: 'desc' } });

  const byStatus = {};
  const byType = {};
  const bookingsByFacility = {};
  for (const f of facilities) {
    byStatus[f.status || 'UNKNOWN'] = (byStatus[f.status || 'UNKNOWN'] || 0) + 1;
    byType[f.facility_type || 'OTHER'] = (byType[f.facility_type || 'OTHER'] || 0) + 1;
  }
  for (const b of bookings) {
    const key = b.facility?.facility_name || `Facility #${b.facility_id}`;
    bookingsByFacility[key] = (bookingsByFacility[key] || 0) + 1;
  }
  const bookingStatusCounts = {};
  for (const b of bookings) {
    bookingStatusCounts[b.status] = (bookingStatusCounts[b.status] || 0) + 1;
  }

  sendPdf(res, doc => {
    const rangeLabel = range ? `${fmtDate(range.gte)} to ${fmtDate(range.lte)}` : 'All time';
    header(doc, 'Facility Utilization Report', `Period: ${rangeLabel} | Generated: ${new Date().toISOString().slice(0, 10)}`);

    sectionTitle(doc, 'Summary');
    doc.fontSize(9).fillColor('#0f172a')
      .text(`Total facilities: ${facilities.length}`)
      .text(`Total capacity: ${facilities.reduce((s, f) => s + (f.capacity || 0), 0)}`)
      .text(`Bookings in period: ${bookings.length}`)
      .text(`Maintenance records: ${maintenance.length}`);
    doc.moveDown(0.5);

    sectionTitle(doc, 'Facilities by Type');
    table(doc,
      [{ label: 'Type', width: 250 }, { label: 'Count', width: 100 }],
      Object.entries(byType).map(([k, v]) => [k, v]));

    sectionTitle(doc, 'Facilities by Status');
    table(doc,
      [{ label: 'Status', width: 250 }, { label: 'Count', width: 100 }],
      Object.entries(byStatus).map(([k, v]) => [k, v]));

    sectionTitle(doc, 'Booking Status Summary');
    table(doc,
      [{ label: 'Status', width: 250 }, { label: 'Count', width: 100 }],
      Object.entries(bookingStatusCounts).map(([k, v]) => [k, v]));

    sectionTitle(doc, 'Facility Register');
    table(doc,
      [
        { label: 'Name', width: 160 }, { label: 'Type', width: 80 }, { label: 'Capacity', width: 60 },
        { label: 'Location', width: 90 }, { label: 'Status', width: 70 }, { label: 'Bookings', width: 60 },
      ],
      facilities.map(f => [
        f.facility_name, f.facility_type, f.capacity, f.location || '-', f.status,
        bookingsByFacility[f.facility_name] || 0,
      ]));

    sectionTitle(doc, 'Maintenance Requests');
    table(doc,
      [
        { label: 'Facility', width: 140 }, { label: 'Issue', width: 70 }, { label: 'Priority', width: 60 },
        { label: 'Status', width: 70 }, { label: 'Scheduled', width: 80 }, { label: 'Cost', width: 60 },
      ],
      maintenance.map(m => [
        m.facility?.facility_name || `#${m.facility_id}`, m.issue_type, m.priority, m.status,
        fmtDate(m.scheduled_date), fmtMoney(m.cost),
      ]));
  }, 'facility-report.pdf');
}

const REPORT_BUILDERS = {
  asset: assetReport,
  facility: facilityReport,
};

exports.getReport = async (req, res) => {
  const builder = REPORT_BUILDERS[req.params.type];
  if (!builder) {
    return res.status(404).json({ error: `Report type '${req.params.type}' is not available` });
  }
  try {
    await builder(req, res);
  } catch (error) {
    logError('Report generation error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to generate report' });
    }
  }
};
