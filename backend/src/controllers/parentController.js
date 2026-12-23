// Facade: handlers are split into ./parent/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = Object.assign(
  {},
  require('./parent/dashboard'),
  require('./parent/academics'),
  require('./parent/attendance'),
  require('./parent/conduct'),
  require('./parent/transcript'),
  require('./parent/assignments'),
  require('./parent/exams'),
  require('./parent/messaging'),
  require('./parent/schoolComms'),
  require('./parent/announcements'),
  require('./parent/evaluations'),
  require('./parent/fees'),
  require('./parent/profile'),
  require('./parent/conferences'),
  require('./parent/ptsa'),
  require('./parent/mobile'),
  require('./parent/reports'),
  require('./parent/support')
);
