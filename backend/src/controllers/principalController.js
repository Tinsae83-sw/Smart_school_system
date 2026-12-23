// Facade: handlers are split into ./principal/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = {
  ...require('./principal/dashboard'),
  ...require('./principal/staff'),
  ...require('./principal/settings'),
  ...require('./principal/finance'),
  ...require('./principal/governance'),
  ...require('./principal/grievances'),
  ...require('./principal/welfare'),
  ...require('./principal/communication'),
  ...require('./principal/reports'),
  ...require('./principal/auditLog'),
  ...require('./principal/partnerships'),
};
