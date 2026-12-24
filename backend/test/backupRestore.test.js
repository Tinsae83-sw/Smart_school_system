const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checksum, checksumMatches, createBackup } = require('../src/utils/backupRestore');

test('Phase 8 bad backup checksum blocks restore verification', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-check-'));
  const file = path.join(dir, 'archive.dump');
  fs.writeFileSync(file, 'verified archive');
  const expected = checksum(file);
  fs.writeFileSync(file, 'tampered archive');
  assert.equal(checksumMatches(file, expected), false);
});

test('a failed backup does not reveal the database password', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-fail-'));
  const saved = { ...process.env };
  t.after(() => {
    process.env = saved;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  // Node itself rejects the pg_dump options, which makes the command fail.
  Object.assign(process.env, {
    BACKUP_DIR: dir,
    PG_DUMP_PATH: process.execPath,
    PG_RESTORE_PATH: process.execPath,
    DATABASE_URL: 'postgresql://backup:s3cret-value@127.0.0.1:1/none',
  });
  const logged = t.mock.method(console, 'error', () => {});

  await assert.rejects(createBackup('manual'), (error) => {
    assert.match(error.message, /failed\. See the server log/);
    assert.doesNotMatch(error.message, /s3cret-value|postgresql/);
    return true;
  });
  assert.equal(logged.mock.callCount(), 1);
  assert.ok(!JSON.stringify(logged.mock.calls[0].arguments).includes('s3cret-value'));
});
