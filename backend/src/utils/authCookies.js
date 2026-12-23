const { JWT_EXPIRES_IN } = require('../config/jwt');

const COOKIE_NAME = 'sts_session';

// Parse simple duration strings like "7d", "12h", "30m", "45s" into ms.
function durationToMs(value) {
  const match = String(value || '').trim().match(/^(\d+(?:\.\d+)?)\s*([smhd])?$/i);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const n = parseFloat(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  const mult = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 86400 * 1000 }[unit];
  return Math.round(n * mult);
}

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Cross-site deployments (e.g. Vercel frontend -> Render backend) require
// SameSite=None + Secure. Local development is same-site, so Lax is fine.
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: IS_PRODUCTION ? 'none' : 'lax',
  path: '/',
  maxAge: durationToMs(JWT_EXPIRES_IN)
};

function setSessionCookie(res, token) {
  res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
}

function clearSessionCookie(res) {
  res.cookie(COOKIE_NAME, '', { ...COOKIE_OPTIONS, maxAge: 0 });
}

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      out[key] = part.slice(idx + 1).trim();
    }
  }
  return out;
}

function getSessionCookieToken(req) {
  const cookies = parseCookies(req.headers && req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function getBearerToken(req) {
  const authHeader = req.headers && req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    return token || null;
  }
  return null;
}

// Bearer header takes precedence; the httpOnly cookie is the fallback so
// cookie-authenticated browser requests and Bearer-authenticated API/mobile
// clients both work.
function getRequestToken(req) {
  return getBearerToken(req) || getSessionCookieToken(req);
}

function getRequestTokens(req) {
  const tokens = [];
  const bearer = getBearerToken(req);
  const cookie = getSessionCookieToken(req);
  if (bearer) tokens.push(bearer);
  if (cookie && cookie !== bearer) tokens.push(cookie);
  return tokens;
}

module.exports = {
  COOKIE_NAME,
  COOKIE_OPTIONS,
  setSessionCookie,
  clearSessionCookie,
  getSessionCookieToken,
  getBearerToken,
  getRequestToken,
  getRequestTokens,
  parseCookies
};
