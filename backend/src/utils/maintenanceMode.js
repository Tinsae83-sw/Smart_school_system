let enabled = false;

function setMaintenanceMode(value) {
  enabled = Boolean(value);
}

function isMaintenanceMode() {
  return enabled;
}

function maintenanceMiddleware(req, res, next) {
  if (!enabled) return next();
  const allowed = req.path === '/health' ||
    req.originalUrl?.startsWith('/api/admin/backups') ||
    req.originalUrl?.startsWith('/api/auth/verify');
  if (allowed) return next();
  return res.status(503).json({
    error: 'The system is in maintenance mode.',
    code: 'MAINTENANCE_MODE',
  });
}

module.exports = { isMaintenanceMode, maintenanceMiddleware, setMaintenanceMode };
