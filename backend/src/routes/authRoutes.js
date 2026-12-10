const express = require('express');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');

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
  message: { error: 'Too many login attempts. Please try again in 1 hour.' }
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

/**
 * AUTHENTICATION ROUTES
 * All routes are prefixed with /api/auth
 */

// Login - Authenticate user and return JWT token
// POST /api/auth/login
router.post('/login', loginLimiter, authController.login);

// Verify OTP - Verify OTP code for two-factor authentication
// POST /api/auth/verify-otp
router.post('/verify-otp', authController.verifyOtp);

// Forgot password - Email a temporary password
// POST /api/auth/forgot-password
router.post('/forgot-password', forgotPasswordLimiter, authController.forgotPassword);

// Reset password - Set a new password and revoke sessions
// POST /api/auth/reset-password
router.post('/reset-password', resetPasswordLimiter, authController.resetPassword);

// Change password - Update the signed-in user's password
// POST /api/auth/change-password
router.post('/change-password', changePasswordLimiter, authenticate, authController.changePassword);

// Verify Token - Verify JWT and server-side session validity
// GET /api/auth/verify
router.get('/verify', authController.verifyToken);

// Logout - Revoke the current session
// POST /api/auth/logout
router.post('/logout', authenticate, authController.logout);

module.exports = router;
