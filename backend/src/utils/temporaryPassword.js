const crypto = require('crypto');

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*';
const ALL_CHARACTERS = UPPERCASE + LOWERCASE + DIGITS + SYMBOLS;

const configuredTtlMinutes = Number(process.env.TEMPORARY_PASSWORD_EXPIRES_MINUTES || 30);
const temporaryPasswordTtlMinutes = Number.isFinite(configuredTtlMinutes) && configuredTtlMinutes > 0
  ? configuredTtlMinutes
  : 30;

function generateTemporaryPassword(length = 16) {
  if (!Number.isInteger(length) || length < 4) {
    throw new RangeError('Temporary password length must be at least four characters.');
  }

  const characters = [
    UPPERCASE[crypto.randomInt(UPPERCASE.length)],
    LOWERCASE[crypto.randomInt(LOWERCASE.length)],
    DIGITS[crypto.randomInt(DIGITS.length)],
    SYMBOLS[crypto.randomInt(SYMBOLS.length)],
  ];

  while (characters.length < length) {
    characters.push(ALL_CHARACTERS[crypto.randomInt(ALL_CHARACTERS.length)]);
  }

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = crypto.randomInt(index + 1);
    [characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]];
  }

  return characters.join('');
}

function getTemporaryPasswordExpiry(now = new Date()) {
  return new Date(now.getTime() + temporaryPasswordTtlMinutes * 60 * 1000);
}

module.exports = { generateTemporaryPassword, getTemporaryPasswordExpiry };
