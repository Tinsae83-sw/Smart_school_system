const express = require('express');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/schemaValidator');

const loginLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email ? `email:${email}` : `ip:${req.ip || 'unknown'}`;
  },
  handler: (req, res) => {
    const unlockAt = new Date(Date.now() + 60 * 60 * 1000);
    res.set('Retry-After', String(60 * 60));
    return res.status(429).json({
      error: 'Too many failed login attempts. Your account is temporarily locked.',
      code: 'LOGIN_RATE_LIMITED',
      retryAfter: 60 * 60,
      unlockAt: unlockAt.toISOString()
    });
  }
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many reset requests. Please try again in 15 minutes.' }
});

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
      otp: { type: 'string', maxLength: 12, label: 'OTP' },
      code: { type: 'string', maxLength: 12, label: 'Code' },
      email: { type: 'email', maxLength: 100, label: 'Email' },
      token: { type: 'string', maxLength: 4096, label: 'Token' }
    }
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
router.post('/forgot-password', forgotPasswordLimiter, forgotPasswordValidation, authController.forgotPassword);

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

module.exports = router;
