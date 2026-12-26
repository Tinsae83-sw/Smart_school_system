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

test('promotion policy validates thresholds and complete weight totals', () => {
  const policy = DEFAULTS.promotion_policy;
  assert.doesNotThrow(() => validateSetting('promotion_policy', policy));
  assert.throws(() => validateSetting('promotion_policy', {
    ...policy,
    minimum_subject_mark: 101,
  }), /minimum_subject_mark/);
  assert.throws(() => validateSetting('promotion_policy', {
    ...policy,
    component_weights: { ...policy.component_weights, FINAL: 49 },
  }), /total 100/);
  assert.throws(() => validateSetting('promotion_policy', {
    ...policy,
    semester_weights: { semester_1: 50 },
  }), /exactly/);
});

test('staff qualification policy accepts the documented role requirements', () => {
  assert.doesNotThrow(() => validateSetting(
    'staff_qualification_policy',
    DEFAULTS.staff_qualification_policy,
  ));
  assert.throws(() => validateSetting('staff_qualification_policy', {
    ...DEFAULTS.staff_qualification_policy,
    TEACHER: { minimum_experience_years: -1 },
  }), /minimum_experience_years/);
});
