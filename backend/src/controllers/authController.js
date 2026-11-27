const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config/jwt');
const { isEmailConfigured, sendPasswordResetEmail } = require('../config/mailer');
const { validateEmail, validatePassword } = require('../middleware/validators');
const {
  createLoginSession,
  verifyAccessToken,
  revokeSession
} = require('../utils/authSession');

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
        is_active: true
      }
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Check if user is active
    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is disabled. Please contact administrator.' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate a unique token and persist its server-side session
    const token = generateToken(user);
    await createLoginSession(user, token, req);

    // Return user data and token
    res.json({
      token,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone_number: user.phone_number
      },
      requiresOtp: false
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * VERIFY OTP - Verify OTP code (optional feature)
 * POST /api/auth/verify-otp
 */
function verifyOtp(req, res) {
  res.status(501).json({ error: 'OTP verification is not enabled' });
}

/**
 * VERIFY TOKEN - Verify JWT token (for middleware)
 * GET /api/auth/verify
 */
async function verifyToken(req, res) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const { user } = await verifyAccessToken(authHeader.substring(7));

    res.json({
      valid: true,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role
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
    console.error('Token verification error:', error);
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

    const io = req.app.get('io');
    if (io) {
      io.to(`session_${req.authSession.session_id}`).disconnectSockets(true);
    }

    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
}

function passwordFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(passwordHash).digest('hex');
}

function getFrontendBaseUrl() {
  const configuredUrl = (process.env.FRONTEND_URL || '').split(',')[0].trim();
  return configuredUrl || process.env.APP_URL || 'http://localhost:3000';
}

function invalidResetLink() {
  const error = new Error('Invalid or expired reset link. Please request a new one.');
  error.name = 'InvalidResetTokenError';
  return error;
}

/**
 * FORGOT PASSWORD - Send a short-lived password reset link
 * POST /api/auth/forgot-password
 */
async function forgotPassword(req, res) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    const genericMessage = 'If an active account exists for that email, a reset link has been sent.';
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        user_id: true,
        email: true,
        password_hash: true,
        is_active: true
      }
    });

    if (!user || !user.is_active) {
      return res.json({ success: true, message: genericMessage });
    }

    const resetToken = jwt.sign(
      {
        userId: user.user_id,
        email: user.email,
        purpose: 'password_reset',
        passwordFingerprint: passwordFingerprint(user.password_hash)
      },
      JWT_SECRET,
      { expiresIn: '30m' }
    );

    const resetUrl = new URL('/reset-password', getFrontendBaseUrl());
    resetUrl.searchParams.set('token', resetToken);

    try {
      await sendPasswordResetEmail(user.email, resetUrl.toString());
    } catch (mailError) {
      console.error('Password reset email failed:', mailError);
      if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
        console.error('Configure SMTP_HOST/SMTP_URL and SMTP credentials to enable password reset emails.');
      }
    }

    res.json({
      success: true,
      message: genericMessage,
      ...(process.env.NODE_ENV !== 'production' && { resetUrl: resetUrl.toString() })
    });
  } catch (error) {
    console.error('Forgot password error:', error);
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

    const validation = validatePassword(password);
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
      select: { user_id: true, password_hash: true, is_active: true }
    });

    if (
      !user ||
      !user.is_active ||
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
        data: { password_hash: passwordHash }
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
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Unable to reset the password.' });
  }
}

module.exports = {
  login,
  verifyOtp,
  verifyToken,
  logout,
  forgotPassword,
  resetPassword
};
