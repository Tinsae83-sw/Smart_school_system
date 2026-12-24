const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSetting, DEFAULTS } = require('../src/utils/systemSettings');

test('Phase 5 setting whitelist accepts known defaults', () => {
  for (const [key, value] of Object.entries(DEFAULTS)) {
    assert.doesNotThrow(() => validateSetting(key, value));
  }
});

test('Phase 5 setting whitelist rejects unknown keys and invalid values', () => {
  assert.throws(() => validateSetting('invented_setting', {}), /Unknown setting/);
  assert.throws(() => validateSetting('lockout_threshold', { attempts: 1 }), /Lockout attempts/);
  assert.throws(() => validateSetting('upload_limit_bytes', { bytes: 51 * 1024 * 1024 }), /Upload limit/);
});
