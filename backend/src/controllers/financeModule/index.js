// Facade for the Finance, Budget & Procurement module (Module J).
module.exports = {
  ...require('./budgets'),
  ...require('./purchases'),
  ...require('./transactions'),
  ...require('./fees'),
  ...require('./reports'),
};
