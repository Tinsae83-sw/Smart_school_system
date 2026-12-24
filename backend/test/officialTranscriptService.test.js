const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Batch 4 registers public verification and removes VP transcript generation route', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  const vpRoutes = fs.readFileSync(path.join(__dirname, '../src/routes/vpAcademicRoutes.js'), 'utf8');
  assert.match(server, /\/api\/transcripts\/verify\/:serial/);
  assert.doesNotMatch(vpRoutes, /academic\/transcripts/);
});
