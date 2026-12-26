const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');
const { getRequestTokens } = require('./authCookies');

/**
 * Key for the global rate limit. Signed-in users are counted one by one, so
 * a whole school behind one internet address does not share a single limit.
 * Everyone else is counted by address. Only the token signature is checked
 * here: a forged token falls back to the address and gains nothing.
 */
function rateLimitKey(req) {
  const tokens = getRequestTokens(req);
  if (typeof req.query?.token === 'string') tokens.push(req.query.token);

  for (const token of tokens) {
    try {
      const { userId } = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
      if (userId) return `user:${userId}`;
    } catch {
      // Not a valid token: try the next one.
    }
  }
  return `ip:${req.ip}`;
}

module.exports = { rateLimitKey };
