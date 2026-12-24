const test = require('node:test');
const assert = require('node:assert/strict');

test('Phase 6 audit viewer exposes read-only route names', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const adminRoutes = fs.readFileSync(path.join(__dirname, '../src/routes/adminRoutes.js'), 'utf8');
  assert.match(adminRoutes, /router\.get\('\/audit-logs'/);
  assert.doesNotMatch(adminRoutes, /router\.(post|put|patch|delete)\([^\\n]*audit/i);
});
