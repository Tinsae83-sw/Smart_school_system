const prisma = require('../../config/prisma');
const { logError } = require('../../utils/safeLog');


// Dashboard
exports.getDashboard = async (req, res) => {
  try {
    const [totalAssets, totalFacilities, totalStaff, disciplineCases, inventoryItems, pendingRequests, budgetData, facilityBookings, maintenanceRequests] = await Promise.all([
      prisma.assetInventory.count(),
      prisma.facility.count(),
      prisma.nonAcademicStaff.count(),
      prisma.incident.count({ where: { status: { not: 'CLOSED' } } }),
      prisma.inventory.count(),
      prisma.purchaseRequest.count({ where: { status: 'PENDING' } }),
      prisma.budget.findFirst({ orderBy: { academic_year: 'desc' } }),
      prisma.facilityBooking.count({ 
        where: { 
          booking_date: { gte: new Date(new Date().setDate(new Date().getDate() - 7)) }
        }
      }),
      prisma.facilityMaintenance.count({ where: { status: 'PENDING' } }),
    ]);

    // Calculate budget utilization
    const budgetRemaining = budgetData?.remaining_amount || 0;
    const budgetTotal = budgetData?.total_amount || 1;
    const budgetUtilization = budgetTotal > 0 ? Math.round(((budgetTotal - budgetRemaining) / budgetTotal) * 100) : 0;

    res.json({
      total_assets: totalAssets,
      total_facilities: totalFacilities,
      total_staff: totalStaff,
      discipline_cases: disciplineCases,
      inventory_items: inventoryItems,
      pending_requests: pendingRequests,
      budget_remaining: budgetRemaining,
      budget_utilization: budgetUtilization,
      facility_bookings_this_week: facilityBookings,
      pending_maintenance: maintenanceRequests,
    });
  } catch (error) {
    logError('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
};
