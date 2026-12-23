const { verifyAccessToken } = require('../utils/authSession');
const { getSessionCookieToken } = require('../utils/authCookies');
const { logError } = require('../utils/safeLog');

/**
 * Authentication middleware for serving files from /uploads.
 *
 * Static file consumers (<img>, <a href>, window.open) cannot set
 * Authorization headers, so a token may also be passed as a `?token=`
 * query parameter or via the httpOnly session cookie. Bearer header takes
 * precedence, then query param, then cookie.
 */
async function authenticateUpload(req, res, next) {
  try {
    const tokens = [];

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const t = authHeader.substring(7).trim();
      if (t) tokens.push(t);
    }
    if (typeof req.query.token === 'string' && req.query.token) {
      tokens.push(req.query.token);
    }
    const cookieToken = getSessionCookieToken(req);
    if (cookieToken) tokens.push(cookieToken);

    // Bearer/cookie may duplicate; dedupe
    const unique = [...new Set(tokens)];

    if (!unique.length) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    let user = null;
    let lastError = null;
    for (const token of unique) {
      try {
        ({ user } = await verifyAccessToken(token));
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError) throw lastError;

    req.user = {
      user_id: user.user_id,
      role: user.role
    };
    next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError' ||
      error.name === 'SessionExpiredError' ||
      error.name === 'InvalidTokenError'
    ) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    logError('Upload authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
}

module.exports = { authenticateUpload };
