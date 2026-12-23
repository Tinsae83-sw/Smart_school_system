// Facade: handlers are split into ./teacher/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = {
  ...require('./teacher/profile'),
  ...require('./teacher/classes'),
  ...require('./teacher/attendance'),
  ...require('./teacher/assignments'),
  ...require('./teacher/grades'),
  ...require('./teacher/lessonPlans'),
  ...require('./teacher/onlineClasses'),
  ...require('./teacher/exams'),
  ...require('./teacher/communication'),
  ...require('./teacher/reports'),
};
