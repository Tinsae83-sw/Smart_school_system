function normalizeComparableName(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLowerCase();
}

function isValidEmergencyContactNamePart(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const characters = Array.from(normalized);
  if (characters.length < 2 || characters.length > 50) return false;

  const parts = normalized.split(/[ '\u2019\u2010-\u2015-]/u);
  if (parts.some((part) => !part)) return false;

  return parts.every((part) => {
    let hasLetter = false;
    let previousWasLetter = false;
    for (const character of part) {
      if (/\p{L}/u.test(character) &&
          (/\p{Script=Latin}/u.test(character) || /\p{Script=Ethiopic}/u.test(character))) {
        hasLetter = true;
        previousWasLetter = true;
      } else if (/\p{M}/u.test(character) && previousWasLetter) {
        continue;
      } else {
        return false;
      }
    }
    return hasLetter;
  });
}

function normalizePreviousSchoolName(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/፳፭/gu, '25')
    .replace(/፷፯/gu, '67')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function containsUnicodeNumber(value) {
  return /\p{N}/u.test(String(value || ''));
}

function isForbiddenPreviousSchoolName(value) {
  const normalized = normalizePreviousSchoolName(value);
  return normalized === 'yekatit2567' || normalized === 'የካቲት2567';
}

function isAtLeastAgeOnDate(dateOfBirth, registrationDate, age) {
  const dob = new Date(dateOfBirth);
  const registeredAt = new Date(registrationDate);
  if (Number.isNaN(dob.getTime()) || Number.isNaN(registeredAt.getTime())) return false;

  const yearDifference = registeredAt.getUTCFullYear() - dob.getUTCFullYear();
  if (yearDifference > age) return true;
  if (yearDifference < age) return false;

  const registrationMonth = registeredAt.getUTCMonth();
  const birthMonth = dob.getUTCMonth();
  return registrationMonth > birthMonth ||
    (registrationMonth === birthMonth && registeredAt.getUTCDate() >= dob.getUTCDate());
}

module.exports = {
  normalizeComparableName,
  isValidEmergencyContactNamePart,
  normalizePreviousSchoolName,
  containsUnicodeNumber,
  isForbiddenPreviousSchoolName,
  isAtLeastAgeOnDate
};
