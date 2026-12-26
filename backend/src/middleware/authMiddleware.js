const { verifyAccessToken } = require('../utils/authSession');
const { getRequestTokens } = require('../utils/authCookies');
const { logError } = require('../utils/safeLog');
const { hasPermission, isKnownPermission } = require('../utils/permissions');

const IDENTITY_CHANGE_ERROR = 'Contact the system administrator to change this information';
const IDENTITY_FIELDS = new Set([
  'first_name', 'middle_name', 'last_name', 'full_name',
  'email', 'email_address', 'emailAddress',
  'phone_number', 'phoneNumber',
  'date_of_birth', 'dateOfBirth', 'dob',
  'gender', 'student_number', 'studentNumber',
  'employee_id', 'employeeId', 'id_number', 'national_id',
]);

const PASSWORD_CHANGE_EXEMPT_PATHS = new Set([
  '/api/auth/change-password',
  '/api/auth/logout'
]);

function isPasswordChangeExempt(req) {
  const path = (req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '') || '/';
  return PASSWORD_CHANGE_EXEMPT_PATHS.has(path);
}

/**
 * General Authentication Middleware
 * Verifies the user's token and attaches user info to request
 * Role-based authorization is handled separately by roleMiddleware
 */
async function authenticate(req, res, next) {
  try {
    const tokens = getRequestTokens(req);

    if (!tokens.length) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Try each credential (Bearer header first, then the httpOnly session
    // cookie). A stale/invalid Bearer token does not block a valid cookie.
    let user, session, lastError = null;
    for (const token of tokens) {
      try {
        ({ user, session } = await verifyAccessToken(token));
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
      }
    }

    if (lastError) throw lastError;

    if (user.must_change_password && !isPasswordChangeExempt(req)) {
      return res.status(403).set('Cache-Control', 'no-store').json({
        error: 'Password change required. Please choose a new password before continuing.',
        code: 'PASSWORD_CHANGE_REQUIRED'
      });
    }

    req.user = {
      user_id: user.user_id,
      id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      must_change_password: Boolean(user.must_change_password),
      profile_picture_url: user.profile_picture_url
    };
    req.user_id = user.user_id;
    req.authSession = session;

    next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError' ||
      error.name === 'SessionExpiredError' ||
      error.name === 'InvalidTokenError'
    ) {
      return res.status(401).set('Cache-Control', 'no-store').json({
        error: error.message,
        ...(error.code && { code: error.code })
      });
    }
    logError('Authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
}

/**
 * Factory for JWT role-specific authentication middleware.
 * Verifies JWT via `authenticate`, enforces `allowedRoles`, and optionally
 * runs `attachProfile(req, res)` (which should return `false` if it handled the response).
 */
function createRoleAuth(allowedRoles, attachProfile) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return (req, res, next) => {
    authenticate(req, res, async () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          error: 'Access denied. Required roles: ' + roles.join(', ')
        });
      }

      if (attachProfile) {
        try {
          const ok = await attachProfile(req, res);
          if (ok === false) return;
        } catch (error) {
          logError('Role profile authentication error:', error);
          return res.status(500).json({ error: 'Authentication failed' });
        }
      }

      next();
    });
  };
}

/**
 * Authentication Middleware for Department Head
 * Verifies JWT and checks that the user is a Department Head
 */
const authenticateDepartmentHead = createRoleAuth('DEPARTMENT_HEAD');

/**
 * Role-based Authorization Middleware
 * Checks if the authenticated user has one of the allowed roles
 * @param {string[]} allowedRoles - Array of roles that are allowed to access the route
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Access denied. Required roles: ' + allowedRoles.join(', ') 
      });
    }

    next();
  };
}

function requireAdminForIdentityUpdate(req, res, next) {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: IDENTITY_CHANGE_ERROR });
  }
  return next();
}

function rejectIdentityFieldChanges(req, res, next) {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
  if (Object.keys(body).some((field) => IDENTITY_FIELDS.has(field))) {
    return res.status(403).json({ error: IDENTITY_CHANGE_ERROR });
  }
  return next();
}

function requirePermission(permission) {
  if (!isKnownPermission(permission)) {
    throw new TypeError(`Unknown permission: ${permission}`);
  }

  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    try {
      if (!(await hasPermission(req.user.role, permission))) {
        return res.status(403).json({
          error: 'Access denied. Required permission: ' + permission,
          code: 'INSUFFICIENT_PERMISSION',
        });
      }
      return next();
    } catch (error) {
      logError('Permission check failed:', error);
      return res.status(500).json({ error: 'Unable to verify permission' });
    }
  };
}

module.exports = {
  authenticate,
  authenticateDepartmentHead,
  authorizeRoles,
  createRoleAuth,
  requireAdminForIdentityUpdate,
  rejectIdentityFieldChanges,
  requirePermission
};
