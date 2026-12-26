// Facade: handlers are split into ./vpAcademic/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = {
  ...require('./vpAcademic/dashboard'),
  ...require('./vpAcademic/curriculum'),
  ...require('./vpAcademic/events'),
  ...require('./vpAcademic/timetable'),
  ...require('./vpAcademic/teachers'),
  ...require('./vpAcademic/students'),
  ...require('./vpAcademic/exams'),
  ...require('./vpAcademic/monitoring'),
  ...require('./vpAcademic/lessonPlans'),
  ...require('./vpAcademic/communication'),
  ...require('./vpAcademic/supervision'),
  ...require('./vpAcademic/settings'),
  ...require('./vpAcademic/auditLog'),
  ...require('./vpAcademic/assignments'),
  ...require('./vpAcademic/structure'),
};
