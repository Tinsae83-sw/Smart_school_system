const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeComparableName,
  isValidEmergencyContactNamePart,
  normalizePreviousSchoolName,
  containsUnicodeNumber,
  isForbiddenPreviousSchoolName,
  isAtLeastAgeOnDate
} = require('../src/utils/registrationRules');
const {
  parseConsecutiveAcademicYearName,
  findAcademicYearConflict
} = require('../src/services/academicYearValidation');

test('emergency contact name parts require 2-50 Latin or Ethiopic letters', () => {
  assert.equal(isValidEmergencyContactNamePart('Ab'), true);
  assert.equal(isValidEmergencyContactNamePart('ሀሁ'), true);
  assert.equal(isValidEmergencyContactNamePart("Mary-Jane O'Neil"), true);
  assert.equal(isValidEmergencyContactNamePart('A'), false);
  assert.equal(isValidEmergencyContactNamePart('ሀ1'), false);
  assert.equal(isValidEmergencyContactNamePart('ሀ@'), false);
  assert.equal(isValidEmergencyContactNamePart('A'.repeat(51)), false);
});

test('previous-school variants normalize across script, case, spacing, and punctuation', () => {
  for (const name of [
    'Yekatit 25/67',
    ' yEkAtIt---25.67 ',
    'Yekatit ፳፭/፷፯',
    'የካቲት 25/67',
    'የካቲት ፳፭/፷፯'
  ]) {
    assert.equal(isForbiddenPreviousSchoolName(name), true, name);
  }
  assert.equal(isForbiddenPreviousSchoolName('Yekatit 25/68'), false);
  assert.equal(normalizePreviousSchoolName('Yekatit ፳፭/፷፯'), 'yekatit2567');
});

test('student and guardian names compare after case and whitespace normalization', () => {
  assert.equal(normalizeComparableName('  Hana   Bekele   Tadesse '), 'hana bekele tadesse');
  assert.equal(
    normalizeComparableName('Hana   Bekele Tadesse'),
    normalizeComparableName('hana bekele tadesse')
  );
});

test('department names reject Unicode numerals, including Ethiopic numerals', () => {
  assert.equal(containsUnicodeNumber('Science 2'), true);
  assert.equal(containsUnicodeNumber('ሳይንስ ፪'), true);
  assert.equal(containsUnicodeNumber('ሳይንስ'), false);
});

test('age check uses the registration date and exact birthday', () => {
  assert.equal(isAtLeastAgeOnDate('2012-06-15', '2026-06-14', 14), false);
  assert.equal(isAtLeastAgeOnDate('2012-06-15', '2026-06-15', 14), true);
  assert.equal(isAtLeastAgeOnDate('2012-06-15', '2026-06-16', 14), true);
});

test('academic year names must be consecutive and overlapping years are rejected', () => {
  assert.equal(parseConsecutiveAcademicYearName('2025-2026').canonical, '2025-2026');
  assert.equal(parseConsecutiveAcademicYearName('2025-2027'), null);
  assert.equal(parseConsecutiveAcademicYearName('2025/2026'), null);

  const years = [{
    year_id: 1,
    year_name: '2024/2025',
    start_date: new Date('2024-09-01T00:00:00.000Z'),
    end_date: new Date('2025-07-15T00:00:00.000Z')
  }];
  assert.equal(findAcademicYearConflict(years, {
    yearName: '2024-2025',
    startDate: new Date('2025-01-01T00:00:00.000Z'),
    endDate: new Date('2025-06-01T00:00:00.000Z')
  }).type, 'duplicate');
  assert.equal(findAcademicYearConflict(years, {
    yearName: '2025-2026',
    startDate: new Date('2025-07-15T00:00:00.000Z'),
    endDate: new Date('2026-06-30T00:00:00.000Z')
  }).type, 'overlap');
  assert.equal(findAcademicYearConflict(years, {
    yearName: '2025-2026',
    startDate: new Date('2025-09-01T00:00:00.000Z'),
    endDate: new Date('2026-06-30T00:00:00.000Z')
  }), null);
});
