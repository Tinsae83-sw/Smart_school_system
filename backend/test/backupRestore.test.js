const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checksum, checksumMatches } = require('../src/utils/backupRestore');

test('Phase 8 bad backup checksum blocks restore verification', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-check-'));
  const file = path.join(dir, 'archive.dump');
  fs.writeFileSync(file, 'verified archive');
  const expected = checksum(file);
  fs.writeFileSync(file, 'tampered archive');
  assert.equal(checksumMatches(file, expected), false);
});
