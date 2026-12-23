// Facade: handlers are split into ./departmentHead/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = {
  ...require('./departmentHead/subjects'),
  ...require('./departmentHead/dashboard'),
  ...require('./departmentHead/teachers'),
  ...require('./departmentHead/lessonPlans'),
  ...require('./departmentHead/academics'),
  ...require('./departmentHead/resources'),
  ...require('./departmentHead/exams'),
  ...require('./departmentHead/evaluations'),
  ...require('./departmentHead/communication'),
  ...require('./departmentHead/studentSupport'),
  ...require('./departmentHead/reports'),
  ...require('./departmentHead/settings'),
  ...require('./departmentHead/curriculum'),
  ...require('./departmentHead/auditLog'),
  ...require('./departmentHead/gradeApprovals'),
};
