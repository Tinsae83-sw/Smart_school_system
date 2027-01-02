const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config/jwt');
const { sendOtpEmail, sendTemporaryPasswordEmail } = require('../config/mailer');
const { validateEmail } = require('../middleware/validators');
const {
  createLoginSession,
  verifyAccessToken,
  revokeSession
} = require('../utils/authSession');
const { logError } = require('../utils/safeLog');
const { setSessionCookie, clearSessionCookie, getRequestTokens } = require('../utils/authCookies');
const { getSetting } = require('../utils/systemSettings');
const { requestTemporaryPassword } = require('../services/passwordRecoveryService');
const { domainCanReceiveMail } = require('../utils/emailDomainCheck');

/**
 * Generate JWT token
 */
function generateToken(user) {
  return jwt.sign(
    {
      userId: user.user_id,
      email: user.email,
      role: user.role,
      jti: crypto.randomUUID()
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function otpHash(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

async function validateConfiguredPassword(password) {
  const policy = await getSetting('password_policy');
  const errors = [];
  if (password.length < policy.min_length) errors.push(`Password must be at least ${policy.min_length} characters.`);
  if (policy.require_uppercase && !/[A-Z]/.test(password)) errors.push('Password must contain an uppercase letter.');
  if (policy.require_lowercase && !/[a-z]/.test(password)) errors.push('Password must contain a lowercase letter.');
  if (policy.require_digit && !/\d/.test(password)) errors.push('Password must contain a digit.');
  if (policy.require_symbol && !/[^\w\s]/.test(password)) errors.push('Password must contain a symbol.');
  return { isValid: errors.length === 0, errors };
}

async function issueOtp(email) {
  const policy = await getSetting('otp_policy');
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const expiresAt = new Date(Date.now() + policy.ttl_minutes * 60 * 1000);
  await prisma.otpVerification.create({
    data: { email, otp_code: 'HASHED', otp_hash: otpHash(otp), attempts: 0, expires_at: expiresAt, is_verified: false },
  });
  await sendOtpEmail(email, otp, expiresAt);
}

function sendLoginBlocked(res, blockedUntil) {
  const retryAfter = Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000));
  res.set('Retry-After', String(retryAfter));
  return res.status(429).json({
    error: 'Too many failed login attempts. Your account is temporarily locked.',
    code: 'LOGIN_BLOCKED',
    retryAfter,
    unlockAt: blockedUntil.toISOString()
  });
}

async function recordFailedLoginAttempt(userId) {
  const thresholdSetting = await getSetting('lockout_threshold');
  const durationSetting = await getSetting('lockout_duration_minutes');
  const maxFailedLoginAttempts = thresholdSetting.attempts;
  const loginBlockDurationMs = durationSetting.minutes * 60 * 1000;
  const updatedUser = await prisma.user.update({
    where: { user_id: userId },
    data: { login_failed_attempts: { increment: 1 } },
    select: { login_failed_attempts: true }
  });

  if (updatedUser.login_failed_attempts < maxFailedLoginAttempts) {
    return {
      blockedUntil: null,
      attemptsLeft: Math.max(0, maxFailedLoginAttempts - updatedUser.login_failed_attempts)
    };
  }

  const blockedUntil = new Date(Date.now() + loginBlockDurationMs);
  await prisma.user.update({
    where: { user_id: userId },
    data: { login_blocked_until: blockedUntil }
  });
  return { blockedUntil, attemptsLeft: 0 };
}

/**
 * LOGIN - Authenticate user and return token
 * POST /api/auth/login
 */
async function login(req, res) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const { password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user by email without loading unused role profiles
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        user_id: true,
        email: true,
        full_name: true,
        phone_number: true,
        password_hash: true,
        role: true,
        is_active: true,
        must_change_password: true,
        temporary_password_expires_at: true,
        login_failed_attempts: true,
        login_blocked_until: true,
        parent: { select: { parent_id: true } }
      }
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const now = Date.now();
    let blockedUntil = user.login_blocked_until;
    if (blockedUntil && blockedUntil.getTime() <= now) {
      await prisma.user.update({
        where: { user_id: user.user_id },
        data: { login_failed_attempts: 0, login_blocked_until: null }
      });
      blockedUntil = null;
    }

    if (blockedUntil && blockedUntil.getTime() > now) {
      return sendLoginBlocked(res, blockedUntil);
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!isValidPassword) {
      const failedAttempt = await recordFailedLoginAttempt(user.user_id);
      await prisma.auditLog.create({
        data: { user_id: user.user_id, action: 'LOGIN_FAILED', ip_address: req.ip || null, user_agent: req.get('user-agent') || null },
      }).catch(() => null);
      if (failedAttempt.blockedUntil) {
        return sendLoginBlocked(res, failedAttempt.blockedUntil);
      }
      return res.status(401).json({
        error: 'Invalid email or password',
        attemptsLeft: failedAttempt.attemptsLeft
      });
    }

    if (!user.is_active) {
      let admissionStatus = null;
      if (user.role === 'STUDENT') {
        const student = await prisma.student.findUnique({
          where: { user_id: user.user_id },
          select: { admission_application: { select: { status: true, rejection_reason: true } } }
        });
        admissionStatus = student?.admission_application?.status || null;
        const reason = student?.admission_application?.rejection_reason;
        if (admissionStatus === 'INCOMPLETE' && reason) {
          return res.status(403).json({
            code: 'ADMISSION_INFORMATION_REQUIRED',
            error: `More information is required for your registration. Principal's message: ${reason}`
          });
        }
        if (admissionStatus === 'PENDING_APPROVAL' || admissionStatus === 'INCOMPLETE') {
          return res.status(403).json({
            code: 'ADMISSION_PENDING',
            error: "Your registration is waiting for the principal's approval. You can log in after it is approved."
          });
        }
        if (admissionStatus === 'REJECTED') {
          return res.status(403).json({
            code: 'ADMISSION_REJECTED',
            error: `Your registration was rejected.${reason ? ` Reason: ${reason}` : ''}`
          });
        }
      }
      if (user.role === 'PARENT') {
        const parent = await prisma.parent.findUnique({
          where: { user_id: user.user_id },
          select: {
            student_parents: {
              include: {
                student: {
                  include: { admission_application: { select: { status: true, rejection_reason: true } } }
                }
              }
            }
          }
        });
        const applications = (parent?.student_parents || [])
          .map(relation => relation.student?.admission_application)
          .filter(Boolean);
        const rejected = applications.find(app => app.status === 'REJECTED');
        const informationRequired = applications.find(app =>
          app.status === 'INCOMPLETE' && app.rejection_reason
        );
        const pending = applications.find(app =>
          ['PENDING_APPROVAL', 'INCOMPLETE'].includes(app.status)
        );
        if (rejected) {
          return res.status(403).json({
            code: 'ADMISSION_REJECTED',
            error: `Your registration was rejected.${rejected.rejection_reason ? ` Reason: ${rejected.rejection_reason}` : ''}`
          });
        }
        if (informationRequired) {
          return res.status(403).json({
            code: 'ADMISSION_INFORMATION_REQUIRED',
            error: `More information is required for your registration. Principal's message: ${informationRequired.rejection_reason}`
          });
        }
        if (pending) {
          return res.status(403).json({
            code: 'ADMISSION_PENDING',
            error: "Your registration is waiting for the principal's approval. You can log in after it is approved."
          });
        }
      }
      return res.status(403).json({
        code: 'ACCOUNT_DISABLED',
        error: 'Account is disabled. Please contact administrator.'
      });
    }

    if (
      user.must_change_password &&
      user.temporary_password_expires_at &&
      user.temporary_password_expires_at.getTime() <= Date.now()
    ) {
      await prisma.user.update({
        where: { user_id: user.user_id },
        data: { temporary_password_encrypted: null }
      }).catch(() => null);
      return res.status(401).json({
        code: 'TEMPORARY_PASSWORD_EXPIRED',
        error: 'Temporary password expired. Please request a new one.'
      });
    }

    const otpPolicy = await getSetting('otp_policy');
    if (otpPolicy.enabled) {
      await issueOtp(user.email);
      return res.status(200).json({
        requiresOtp: true,
        email: user.email,
        expiresAt: new Date(Date.now() + otpPolicy.ttl_minutes * 60 * 1000).toISOString(),
      });
    }

    // Clear any accumulated failed-attempt counter on successful sign-in
    if (user.login_failed_attempts > 0 || user.login_blocked_until) {
      await prisma.user.update({
        where: { user_id: user.user_id },
        data: { login_failed_attempts: 0, login_blocked_until: null }
      });
    }

    // Generate a unique token and persist its server-side session
    const token = generateToken(user);
    await createLoginSession(user, token, req);
    await prisma.auditLog.create({
      data: { user_id: user.user_id, action: 'LOGIN_SUCCESS', ip_address: req.ip || null, user_agent: req.get('user-agent') || null },
    }).catch(() => null);

    // httpOnly cookie lets browser clients authenticate without exposing
    // the JWT to JavaScript. The token is still returned in the body for
    // non-browser clients (mobile app, scripts).
    setSessionCookie(res, token);

    // Return user data and token
    res.json({
      token,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone_number: user.phone_number,
        must_change_password: Boolean(user.must_change_password),
        has_parent_profile: Boolean(user.parent),
        is_dual_role_parent: user.role !== 'PARENT' && Boolean(user.parent)
      },
      mustChangePassword: Boolean(user.must_change_password),
      requiresOtp: false
    });
  } catch (error) {
    logError('Login error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * VERIFY OTP - Verify OTP code (optional feature)
 * POST /api/auth/verify-otp
 */
async function verifyOtp(req, res) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const code = typeof req.body.otp === 'string' ? req.body.otp : '';
  if (!email || !password || !code) return res.status(400).json({ error: 'Email, password, and OTP are required.' });
  try {
    const policy = await getSetting('otp_policy');
    if (!policy.enabled) return res.status(400).json({ error: 'OTP login is not enabled.' });
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        user_id: true,
        email: true,
        full_name: true,
        phone_number: true,
        password_hash: true,
        role: true,
        is_active: true,
        must_change_password: true,
        temporary_password_expires_at: true,
        login_failed_attempts: true,
        login_blocked_until: true,
        parent: { select: { parent_id: true } }
      },
    });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (user.login_blocked_until && user.login_blocked_until.getTime() > Date.now()) {
      return sendLoginBlocked(res, user.login_blocked_until);
    }
    if (!(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.is_active) {
      return res.status(403).json({
        code: 'ACCOUNT_DISABLED',
        error: 'Account is disabled. Please contact administrator.'
      });
    }
    if (
      user.must_change_password &&
      user.temporary_password_expires_at &&
      user.temporary_password_expires_at.getTime() <= Date.now()
    ) {
      await prisma.user.update({
        where: { user_id: user.user_id },
        data: { temporary_password_encrypted: null }
      }).catch(() => null);
      return res.status(401).json({
        code: 'TEMPORARY_PASSWORD_EXPIRED',
        error: 'Temporary password expired. Please request a new one.'
      });
    }
    const otp = await prisma.otpVerification.findFirst({
      where: { email, otp_hash: { not: null }, is_verified: false, used_at: null, expires_at: { gt: new Date() } },
      orderBy: { created_at: 'desc' },
    });
    if (!otp) return res.status(400).json({ error: 'OTP expired or unavailable.' });
    if (otp.attempts >= policy.attempts) return res.status(429).json({ error: 'OTP attempts exceeded.' });
    if (otpHash(code) !== otp.otp_hash) {
      await prisma.otpVerification.update({ where: { otp_id: otp.otp_id }, data: { attempts: { increment: 1 } } });
      return res.status(401).json({ error: 'Invalid OTP.' });
    }
    await prisma.otpVerification.update({ where: { otp_id: otp.otp_id }, data: { is_verified: true, used_at: new Date() } });
    if (user.login_failed_attempts > 0 || user.login_blocked_until) {
      await prisma.user.update({
        where: { user_id: user.user_id },
        data: { login_failed_attempts: 0, login_blocked_until: null }
      });
    }
    const token = generateToken(user);
    await createLoginSession(user, token, req);
    await prisma.auditLog.create({
      data: { user_id: user.user_id, action: 'LOGIN_SUCCESS', ip_address: req.ip || null, user_agent: req.get('user-agent') || null },
    }).catch(() => null);
    setSessionCookie(res, token);
    res.json({ token, user: { user_id: user.user_id, email: user.email, full_name: user.full_name, role: user.role, phone_number: user.phone_number, must_change_password: Boolean(user.must_change_password), has_parent_profile: Boolean(user.parent), is_dual_role_parent: user.role !== 'PARENT' && Boolean(user.parent) }, mustChangePassword: Boolean(user.must_change_password), requiresOtp: false });
  } catch (error) {
    logError('OTP verification error', error);
    res.status(500).json({ error: 'Unable to verify OTP.' });
  }
}

/**
 * VERIFY TOKEN - Verify JWT token (for middleware)
 * GET /api/auth/verify
 */
async function verifyToken(req, res) {
  try {
    const tokens = getRequestTokens(req);
    if (!tokens.length) {
      return res.status(401).json({ error: 'No token provided' });
    }

    let user = null;
    let lastError = null;
    for (const token of tokens) {
      try {
        ({ user } = await verifyAccessToken(token));
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError) throw lastError;

    const parentProfile = await prisma.parent.findUnique({
      where: { user_id: user.user_id },
      select: { parent_id: true }
    });

    res.json({
      valid: true,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        must_change_password: Boolean(user.must_change_password),
        has_parent_profile: Boolean(parentProfile),
        is_dual_role_parent: user.role !== 'PARENT' && Boolean(parentProfile)
      }
    });
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError' ||
      error.name === 'SessionExpiredError' ||
      error.name === 'InvalidTokenError'
    ) {
      return res.status(401).json({
        error: error.message,
        ...(error.code && { code: error.code })
      });
    }
    logError('Token verification error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * LOGOUT - Revoke the current server-side session
 * POST /api/auth/logout
 */
async function logout(req, res) {
  try {
    await revokeSession(req.authSession.session_id);
    clearSessionCookie(res);

    const io = req.app.get('io');
    if (io) {
      io.to(`session_${req.authSession.session_id}`).disconnectSockets(true);
    }

    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    logError('Logout error', error);
    res.status(500).json({ error: 'Logout failed' });
  }
}

function passwordFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(passwordHash).digest('hex');
}

function invalidResetLink() {
  const error = new Error('Invalid or expired reset link. Please request a new one.');
  error.name = 'InvalidResetTokenError';
  return error;
}

/**
 * FORGOT PASSWORD - Email a temporary password that must be changed after login
 * POST /api/auth/forgot-password
 */
async function forgotPassword(req, res) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const canReceive = await domainCanReceiveMail(email);
    if (!canReceive) {
      logError('Forgot password skipped for undeliverable domain', new Error('Domain cannot receive mail'));
      return res.status(404).json({
        code: 'ACCOUNT_NOT_REGISTERED',
        error: 'No account is registered with this email address.',
      });
    }
    const result = await requestTemporaryPassword({
      email,
      sendEmail: sendTemporaryPasswordEmail,
    });
    const { status, ...payload } = result;
    return res.status(status).json(payload);
  } catch (error) {
    logError('Forgot password error', error);
    res.status(500).json({ error: 'Unable to process the password reset request.' });
  }
}

/**
 * RESET PASSWORD - Set a new password and revoke every existing session
 * POST /api/auth/reset-password
 */
async function resetPassword(req, res) {
  try {
    const { token, password, confirmPassword } = req.body;
    if (!token || typeof token !== 'string') {
      throw invalidResetLink();
    }
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Password is required.' });
    }
    if (confirmPassword !== undefined && confirmPassword !== password) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const validation = await validateConfiguredPassword(password);
    if (!validation.isValid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw invalidResetLink();
    }

    if (decoded.purpose !== 'password_reset' || !decoded.userId) {
      throw invalidResetLink();
    }

    const user = await prisma.user.findUnique({
      where: { user_id: decoded.userId },
      select: { user_id: true, password_hash: true, is_active: true, login_blocked_until: true }
    });

    if (
      !user ||
      !user.is_active ||
      (user.login_blocked_until && user.login_blocked_until.getTime() > Date.now()) ||
      !decoded.passwordFingerprint ||
      decoded.passwordFingerprint !== passwordFingerprint(user.password_hash)
    ) {
      throw invalidResetLink();
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: {
          user_id: user.user_id,
          password_hash: user.password_hash
        },
        data: {
          password_hash: passwordHash,
          must_change_password: false,
          temporary_password_expires_at: null,
          temporary_password_encrypted: null
        }
      });

      if (result.count !== 1) return false;
      await tx.userSession.deleteMany({ where: { user_id: user.user_id } });
      return true;
    });

    if (!updated) {
      throw invalidResetLink();
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`user_${user.user_id}`).disconnectSockets(true);
    }

    res.json({ success: true, message: 'Password reset successfully. Please sign in with your new password.' });
  } catch (error) {
    if (error.name === 'InvalidResetTokenError') {
      return res.status(400).json({ error: error.message });
    }
    logError('Reset password error', error);
    res.status(500).json({ error: 'Unable to reset the password.' });
  }
}

/**
 * CHANGE PASSWORD - Update the signed-in user's password
 * POST /api/auth/change-password
 */
async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    if (typeof newPassword !== 'string' || !newPassword) {
      return res.status(400).json({ error: 'New password is required.' });
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'New password must be different from the current password.' });
    }

    const validation = await validateConfiguredPassword(newPassword);
    if (!validation.isValid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }

    const user = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: {
        user_id: true,
        password_hash: true,
        is_active: true
      }
    });

    if (!user || !user.is_active) {
      return res.status(403).json({ error: 'Account is disabled. Please contact administrator.' });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const otherSessions = await prisma.userSession.findMany({
      where: {
        user_id: user.user_id,
        session_id: { not: req.authSession.session_id }
      },
      select: { session_id: true }
    });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { user_id: user.user_id },
        data: {
          password_hash: passwordHash,
          must_change_password: false,
          temporary_password_expires_at: null,
          temporary_password_encrypted: null
        }
      });
      await tx.userSession.deleteMany({
        where: {
          user_id: user.user_id,
          session_id: { not: req.authSession.session_id }
        }
      });
    });

    const io = req.app.get('io');
    if (io) {
      otherSessions.forEach((session) => {
        io.to(`session_${session.session_id}`).disconnectSockets(true);
      });
    }

    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    logError('Change password error', error);
    res.status(500).json({ error: 'Unable to change the password.' });
  }
}

module.exports = {
  login,
  verifyOtp,
  verifyToken,
  logout,
  forgotPassword,
  resetPassword,
  changePassword
};
