// Facade: handlers are split into ./ptsa/* modules.
// Kept as a single entry point so existing routes keep working unchanged.
module.exports = {
  ...require('./ptsa/profile'),
  ...require('./ptsa/academics'),
  ...require('./ptsa/meetings'),
  ...require('./ptsa/reports'),
  ...require('./ptsa/feedback'),
  ...require('./ptsa/announcements'),
  ...require('./ptsa/calendar'),
  ...require('./ptsa/surveys'),
  ...require('./ptsa/compliance'),
  ...require('./ptsa/discussions'),
};
