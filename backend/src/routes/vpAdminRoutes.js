const express = require('express');
const router = express.Router();
const vpAdminController = require('../controllers/vpAdminController');
const financeModule = require('../controllers/financeModule');
const { authenticateVPAdmin } = require('../middleware/vpAdminAuth');
const { vpAdmin: V } = require('../middleware/requestSchemas');
const { validate, intParams } = require('../middleware/apiValidation');
const { rejectIdentityFieldChanges } = require('../middleware/authMiddleware');

// Apply VP Admin authentication middleware to all routes
router.use(authenticateVPAdmin);

// Dashboard
router.get('/dashboard', vpAdminController.getDashboard);

// Activities
router.get('/activities', vpAdminController.getActivities);

// Notifications
router.get('/notifications', vpAdminController.getNotifications);

// Assets
router.get('/assets', vpAdminController.getAssets);
router.post('/assets', V.assetWrite, vpAdminController.createAsset);
router.put('/assets/:id', V.assetUpdate, vpAdminController.updateAsset);
router.delete('/assets/:id', validate(intParams('id')), vpAdminController.deleteAsset);

// Facilities
router.get('/facilities', vpAdminController.getFacilities);
router.post('/facilities', V.facilityWrite, vpAdminController.createFacility);
router.put('/facilities/:id', V.facilityUpdate, vpAdminController.updateFacility);
router.delete('/facilities/:id', validate(intParams('id')), vpAdminController.deleteFacility);

// Facility Bookings
router.get('/facility-bookings', vpAdminController.getFacilityBookings);
router.post('/facility-bookings', V.facilityBookingCreate, vpAdminController.createFacilityBooking);
router.put('/facility-bookings/:id', V.facilityBookingUpdate, validate(intParams('id')), vpAdminController.updateFacilityBooking);
router.post('/facility-bookings/:id/approve', validate(intParams('id')), vpAdminController.approveBooking);
router.post('/facility-bookings/:id/reject', validate(intParams('id')), vpAdminController.rejectBooking);

// Facility Maintenance
router.get('/facility-maintenance', vpAdminController.getFacilityMaintenance);
router.post('/facility-maintenance', V.facilityMaintenanceCreate, vpAdminController.createFacilityMaintenance);
router.put('/facility-maintenance/:id', V.facilityMaintenanceUpdate, validate(intParams('id')), vpAdminController.updateFacilityMaintenance);

// Asset Assignments
router.get('/asset-assignments', vpAdminController.getAssetAssignments);
router.post('/assets/:id/assign', V.assetAssign, validate(intParams('id')), vpAdminController.assignAsset);
router.post('/assets/:id/return', validate(intParams('id')), vpAdminController.returnAsset);

// Asset Maintenance
router.get('/asset-maintenance', vpAdminController.getAssetMaintenance);
router.post('/assets/:id/maintenance', V.assetMaintenanceCreate, validate(intParams('id')), vpAdminController.scheduleAssetMaintenance);
router.put('/asset-maintenance/:id', V.assetMaintenanceUpdate, validate(intParams('id')), vpAdminController.updateAssetMaintenance);

// Reports (PDF)
router.get('/reports/:type', vpAdminController.getReport);

// Budget
router.get('/budgets', vpAdminController.getBudgets);

// Expenditures
router.get('/expenditures', vpAdminController.getExpenditures);
router.post('/expenditures', V.expenditureCreate, vpAdminController.createExpenditure);

// Income
router.get('/income', vpAdminController.getIncome);
router.post('/income', V.incomeCreate, vpAdminController.createIncome);

// Purchase Requests (Module J: VP Administration raises requests and views
// approved budgets; approval is Principal-only per UC-84)
router.get('/purchase-requests', financeModule.listPurchaseRequests);
router.post('/purchase-requests', financeModule.createPurchaseRequest);

// Module J finance endpoints
// GET /api/vp-administration/finance/budget-overview?academic_year=
router.get('/finance/budget-overview', financeModule.getBudgetOverview);
// GET /api/vp-administration/finance/my-budget?academic_year=
router.get('/finance/my-budget', financeModule.getMyDepartmentBudget);
// GET /api/vp-administration/finance/budget-availability?department_id=&amount=
router.get('/finance/budget-availability', financeModule.checkBudgetAvailability);

// Non-Academic Staff
router.get('/non-academic-staff', vpAdminController.getNonAcademicStaff);
router.post('/non-academic-staff', V.staffCreate, vpAdminController.createNonAcademicStaff);
router.put('/non-academic-staff/:id', rejectIdentityFieldChanges, V.staffUpdate, vpAdminController.updateNonAcademicStaff);
router.post('/non-academic-staff/:id/toggle-status', V.staffStatus, vpAdminController.toggleStaffStatus);
router.delete('/non-academic-staff/:id', validate(intParams('id')), vpAdminController.deleteNonAcademicStaff);

// Staff Attendance
router.get('/staff-attendance', vpAdminController.getStaffAttendance);

// Staff Leave Requests
router.get('/staff-leave-requests', vpAdminController.getStaffLeaveRequests);
router.post('/staff-leave-requests/:id/approve', validate(intParams('id')), vpAdminController.approveLeaveRequest);
router.post('/staff-leave-requests/:id/reject', validate(intParams('id')), vpAdminController.rejectLeaveRequest);

// Incidents
router.get('/incidents', vpAdminController.getIncidents);
router.post('/incidents', V.incidentWrite, vpAdminController.createIncident);
router.put('/incidents/:id', V.incidentUpdate, vpAdminController.updateIncident);
router.delete('/incidents/:id', validate(intParams('id')), vpAdminController.deleteIncident);
router.post('/incidents/:id/resolve', validate(intParams('id')), vpAdminController.resolveIncident);
router.post('/incidents/:id/close', validate(intParams('id')), vpAdminController.closeIncident);

// Disciplinary Actions
router.get('/disciplinary-actions', vpAdminController.getDisciplinaryActions);
router.post('/disciplinary-actions', V.disciplinaryCreate, vpAdminController.createDisciplinaryAction);
router.put('/disciplinary-actions/:id', V.disciplinaryUpdate, vpAdminController.updateDisciplinaryAction);
router.delete('/disciplinary-actions/:id', validate(intParams('id')), vpAdminController.deleteDisciplinaryAction);
router.post('/disciplinary-actions/:id/approve', validate(intParams('id')), vpAdminController.approveDisciplinaryAction);
router.post('/disciplinary-actions/:id/complete', validate(intParams('id')), vpAdminController.completeDisciplinaryAction);

// Inventory
router.get('/inventory', vpAdminController.getInventory);
router.post('/inventory', V.inventoryCreate, vpAdminController.createInventory);
router.put('/inventory/:id', V.inventoryUpdate, vpAdminController.updateInventory);

// Inventory Transactions
router.get('/inventory-transactions', vpAdminController.getInventoryTransactions);
router.post('/inventory-transactions', V.inventoryTransactionWrite, vpAdminController.createInventoryTransaction);
router.put('/inventory-transactions/:id', V.inventoryTransactionUpdate, vpAdminController.updateInventoryTransaction);
router.delete('/inventory-transactions/:id', validate(intParams('id')), vpAdminController.deleteInventoryTransaction);

// Suppliers
router.get('/suppliers', vpAdminController.getSuppliers);
router.post('/suppliers', V.supplierWrite, vpAdminController.createSupplier);
router.put('/suppliers/:id', V.supplierUpdate, vpAdminController.updateSupplier);
router.delete('/suppliers/:id', validate(intParams('id')), vpAdminController.deleteSupplier);

// Announcements
router.get('/announcements', vpAdminController.getAnnouncements);
router.post('/announcements', V.announcement, vpAdminController.createAnnouncement);
router.post('/announcements/:id/toggle', validate(intParams('id')), vpAdminController.toggleAnnouncement);
router.delete('/announcements/:id', validate(intParams('id')), vpAdminController.deleteAnnouncement);

// Messages
router.get('/messages', vpAdminController.getMessages);

// Audit Logs
router.get('/audit-logs', V.auditLogQuery, vpAdminController.getAuditLogs);

// Settings - Categories
router.get('/settings/categories', vpAdminController.getCategories);
router.post('/settings/categories', V.categoryCreate, vpAdminController.createCategory);
router.post('/settings/categories/:id/toggle', validate(intParams('id')), vpAdminController.toggleCategory);
router.delete('/settings/categories/:id', validate(intParams('id')), vpAdminController.deleteCategory);

// Settings - Suppliers
router.get('/settings/suppliers', vpAdminController.getSettingsSuppliers);
router.post('/settings/suppliers', V.supplierWrite, vpAdminController.createSettingsSupplier);
router.post('/settings/suppliers/:id/toggle', V.supplierToggle, vpAdminController.toggleSupplier);

// Settings - Preferences
router.get('/settings/preferences', vpAdminController.getPreferences);
router.put('/settings/preferences', V.preferenceUpdate, vpAdminController.updatePreference);

// Security and safety
router.get('/security-personnel', vpAdminController.getSecurityPersonnel);
router.get('/visitor-logs', vpAdminController.getVisitorLogs);
router.post('/visitor-logs', V.visitorLogCreate, vpAdminController.createVisitorLog);
router.post('/visitor-logs/:id/checkout', validate(intParams('id')), vpAdminController.checkoutVisitor);
router.get('/safety-equipment', vpAdminController.getSafetyEquipment);
router.post('/safety-equipment', V.safetyEquipmentCreate, vpAdminController.createSafetyEquipment);
router.get('/cctv-cameras', vpAdminController.getCCTVCameras);
router.post('/cctv-cameras', V.cctvCreate, vpAdminController.createCCTVCamera);

// Transport
router.get('/vehicles', vpAdminController.getVehicles);
router.post('/vehicles', V.vehicleCreate, vpAdminController.createVehicle);
router.get('/vehicle-maintenance', vpAdminController.getVehicleMaintenance);
router.post('/vehicle-maintenance', V.vehicleMaintenanceCreate, vpAdminController.createVehicleMaintenance);
router.get('/driver-assignments', vpAdminController.getDriverAssignments);
router.post('/driver-assignments', V.driverAssignmentCreate, vpAdminController.createDriverAssignment);
router.get('/transport-schedules', vpAdminController.getTransportSchedules);
router.post('/transport-schedules', V.transportScheduleCreate, vpAdminController.createTransportSchedule);

// Catering
router.get('/meal-plans', vpAdminController.getMealPlans);
router.post('/meal-plans', V.mealPlanCreate, vpAdminController.createMealPlan);
router.get('/food-inventory', vpAdminController.getFoodInventory);
router.post('/food-inventory', V.foodInventoryCreate, vpAdminController.createFoodInventory);
router.get('/food-transactions', vpAdminController.getFoodTransactions);
router.post('/food-transactions', V.foodTransaction, vpAdminController.createFoodTransaction);

module.exports = router;
