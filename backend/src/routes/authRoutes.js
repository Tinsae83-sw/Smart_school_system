const express = require('express');
const crypto = require('crypto');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const authController = require('../controllers/authController');
const profileController = require('../controllers/profileController');
const { authenticate, requireAdminForIdentityUpdate } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/schemaValidator');
const { getSetting } = require('../utils/systemSettings');

const loginAttempts = new Map();

async function loginLimiter(req, res, next) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const key = email ? `email:${email}` : `ip:${req.ip || 'unknown'}`;
  const threshold = (await getSetting('lockout_threshold')).attempts;
  const durationMinutes = (await getSetting('lockout_duration_minutes')).minutes;
  const now = Date.now();
  const active = loginAttempts.get(key);
  if (active && active.resetAt <= now) loginAttempts.delete(key);
  const entry = loginAttempts.get(key);
  if (entry && entry.count >= threshold) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      error: 'Too many failed login attempts. Your account is temporarily locked.',
      code: 'LOGIN_RATE_LIMITED',
      retryAfter,
      unlockAt: new Date(entry.resetAt).toISOString()
    });
  }
  const nextEntry = entry || { count: 0, resetAt: now + durationMinutes * 60 * 1000 };
  nextEntry.count += 1;
  loginAttempts.set(key, nextEntry);
  res.on('finish', () => {
    if (res.statusCode < 400) loginAttempts.delete(key);
  });
  next();
}

function resetLoginLimiter(email) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail) return;
  loginAttempts.delete(`email:${normalizedEmail}`);
}

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reset requests. Please try again in 15 minutes.' }
});

function createForgotPasswordEmailLimiter({
  limit = 5,
  windowMs = 15 * 60 * 1000,
  now = () => Date.now(),
} = {}) {
  const attempts = new Map();
  return (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) return next();

    const currentTime = now();
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= currentTime) attempts.delete(key);
    }

    const key = crypto.createHash('sha256').update(email).digest('hex');
    let entry = attempts.get(key);
    if (!entry || entry.resetAt <= currentTime) {
      entry = { count: 0, resetAt: currentTime + windowMs };
    }
    if (entry.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - currentTime) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Too many temporary-password requests for this email. Please try again later.',
        code: 'RECOVERY_EMAIL_RATE_LIMITED',
        retryAfter,
      });
    }

    entry.count += 1;
    attempts.set(key, entry);
    if (attempts.size > 10000) attempts.delete(attempts.keys().next().value);
    return next();
  };
}

const forgotPasswordEmailLimiter = createForgotPasswordEmailLimiter();

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reset attempts. Please try again in 15 minutes.' }
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many password change attempts. Please try again in 15 minutes.' }
});

// NOTE: login uses a plain string (not 'password' type) because existing
// accounts may hold passwords that predate the complexity rules; rejecting
// them at the schema layer would lock users out. Complexity is enforced on
// password *creation/change* endpoints below.
const loginValidation = validate({
  body: {
    fields: {
      email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Email' },
      password: { type: 'string', required: true, minLength: 1, maxLength: 128, label: 'Password' }
    },
    strict: true
  }
});

// Ensure req.body is at least an object so optional-body requests don't fail
// validation with "body is required" when every field is optional.
const ensureJsonBody = (req, res, next) => {
  if (req.body == null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    req.body = {};
  }
  next();
};

const verifyOtpValidation = validate({
  body: {
    fields: {
      otp: { type: 'string', required: true, pattern: /^\d{6}$/, label: 'OTP' },
      email: { type: 'email', required: true, maxLength: 100, label: 'Email' },
      password: { type: 'string', required: true, minLength: 1, maxLength: 128, label: 'Password' }
    },
    strict: true
  }
});

const forgotPasswordValidation = validate({
  body: {
    fields: {
      email: { type: 'email', required: true, normalize: 'lower', maxLength: 100, label: 'Email' }
    },
    strict: true
  }
});

const resetPasswordValidation = validate({
  body: {
    fields: {
      token: { type: 'string', required: true, minLength: 10, maxLength: 4096, label: 'Reset token' },
      password: { type: 'password', required: true, maxLength: 128, label: 'Password' },
      confirmPassword: { type: 'string', maxLength: 128, label: 'Confirm password' }
    },
    strict: true
  }
});

const changePasswordValidation = validate({
  body: {
    fields: {
      currentPassword: { type: 'string', required: true, minLength: 1, maxLength: 128, label: 'Current password' },
      newPassword: { type: 'password', required: true, maxLength: 128, label: 'New password' },
      confirmPassword: { type: 'string', maxLength: 128, label: 'Confirm password' }
    },
    strict: true
  }
});

const updateProfileValidation = validate({
  body: {
    fields: {
      first_name: { type: 'string', required: true, maxLength: 50, label: 'First name' },
      middle_name: { type: 'string', required: true, maxLength: 50, label: 'Middle name' },
      last_name: { type: 'string', required: true, maxLength: 50, label: 'Last name' },
      phone_number: { type: 'phone', maxLength: 20, label: 'Phone number' }
    },
    strict: true
  }
});

const uploadProfilePhoto = (req, res, next) => {
  req.upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload failed.' });
    }
    next();
  });
};

/**
 * AUTHENTICATION ROUTES
 * All routes are prefixed with /api/auth
 */

// Login - Authenticate user and return JWT token
// POST /api/auth/login
router.post('/login', loginLimiter, loginValidation, authController.login);

// Verify OTP - Verify OTP code for two-factor authentication
// POST /api/auth/verify-otp
router.post('/verify-otp', ensureJsonBody, verifyOtpValidation, authController.verifyOtp);

// Forgot password - Email a temporary password
// POST /api/auth/forgot-password
router.post('/forgot-password', forgotPasswordLimiter, forgotPasswordValidation, forgotPasswordEmailLimiter, authController.forgotPassword);

// Reset password - Set a new password and revoke sessions
// POST /api/auth/reset-password
router.post('/reset-password', resetPasswordLimiter, resetPasswordValidation, authController.resetPassword);

// Change password - Update the signed-in user's password
// POST /api/auth/change-password
router.post('/change-password', changePasswordLimiter, authenticate, changePasswordValidation, authController.changePassword);

// Verify Token - Verify JWT and server-side session validity
// GET /api/auth/verify
router.get('/verify', authController.verifyToken);

// Logout - Revoke the current session
// POST /api/auth/logout
router.post('/logout', authenticate, authController.logout);

// All signed-in users can view their profile; identity edits require ADMIN.
// GET, PUT /api/auth/profile and POST, DELETE /api/auth/profile/photo
router.get('/profile', authenticate, profileController.getProfile);
router.put('/profile', authenticate, ensureJsonBody, requireAdminForIdentityUpdate, updateProfileValidation, profileController.updateProfile);
router.post('/profile/photo', authenticate, uploadProfilePhoto, profileController.uploadPhoto);
router.delete('/profile/photo', authenticate, profileController.deletePhoto);

module.exports = router;
module.exports.resetLoginLimiter = resetLoginLimiter;
module.exports.createForgotPasswordEmailLimiter = createForgotPasswordEmailLimiter;
