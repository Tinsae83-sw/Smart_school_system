const crypto = require('crypto');
const prisma = require('../config/prisma');
const mailer = require('../config/mailer');
const { sendCredentialsEmail, isEmailConfigured } = mailer;
const { logError } = require('../utils/safeLog');

const ENCRYPTION_ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const SMTP_TIMEOUT_CODES = new Set(['ETIMEDOUT', 'ESOCKETTIMEDOUT']);
const SMTP_CONNECTION_CODES = new Set([
  'ECONNECTION',
  'ESOCKET',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

function getEncryptionKey() {
  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY;
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    const err = new Error('CREDENTIAL_ENCRYPTION_KEY is not configured.');
    err.code = 'CREDENTIAL_KEY_MISSING';
    throw err;
  }
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
}

/**
 * Encrypt a temporary password using AES-256-GCM.
 * Returns a versioned string `v1:<ivHex>:<tagHex>:<cipherHex>`, or null if
 * CREDENTIAL_ENCRYPTION_KEY is not configured (so account creation still works
 * in environments without the key yet).
 */
function encryptTemporaryPassword(plainPassword, { required = false } = {}) {
  if (!plainPassword) return null;
  let key;
  try {
    key = getEncryptionKey();
  } catch (err) {
    if (required) throw err;
    logError('Temporary password encryption skipped (key missing)', err);
    return null;
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainPassword), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt a temporary password produced by encryptTemporaryPassword.
 * Never log the return value.
 */
function decryptTemporaryPassword(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted temporary password format.');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGO, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function isTemporaryPasswordExpired(user) {
  if (!user?.temporary_password_expires_at) return false;
  return new Date(user.temporary_password_expires_at).getTime() <= Date.now();
}

function safeDeliveryReason(err) {
  if (!err) return 'Credential email could not be delivered.';
  if (err.code === 'EMAIL_REJECTED') return err.message || 'Mail server rejected recipient address.';
  if (err.code === 'EMAIL_NOT_CONFIGURED') return 'Email service is not configured.';
  const message = typeof err.message === 'string' ? err.message.trim() : '';
  if (/SMTP is not configured/i.test(message)) return 'Email service is not configured.';

  const code = typeof err.code === 'string'
    ? err.code.replace(/[^A-Z0-9_-]/gi, '').toUpperCase().slice(0, 40)
    : '';
  const detail = [code, message.replace(/[.!?]+$/, '')].filter(Boolean).join(': ');
  const diagnostic = detail ? ` (${detail})` : '';
  if (SMTP_TIMEOUT_CODES.has(code) || /\b(?:timeout|timed out)\b/i.test(message)) {
    return `Mail server connection timed out${diagnostic}. Check SMTP availability and retry.`.slice(0, 500);
  }
  if (SMTP_CONNECTION_CODES.has(code) || (err.command === 'CONN' && /connect|socket|network/i.test(message))) {
    return `Could not connect to the mail server${diagnostic}. Check the SMTP host and port, then retry.`.slice(0, 500);
  }
  if (code === 'EAUTH') {
    return `SMTP authentication failed${diagnostic}. Check the configured SMTP credentials, then retry.`.slice(0, 500);
  }
  return message ? message.slice(0, 500) : 'Credential email could not be delivered.';
}

function safeApprovalDeliveryReason(err) {
  if (!err || (!err.message && !err.code)) return 'Admission approval email could not be delivered.';
  return safeDeliveryReason(err);
}

async function recordCredentialDelivery({
  userId,
  role,
  email,
  channel = 'EMAIL',
  status,
  reason = null,
  attemptedBy = null,
}) {
  if (!userId || !prisma.credentialDelivery?.create) return null;
  try {
    return await prisma.credentialDelivery.create({
      data: {
        user_id: Number(userId),
        role: String(role || 'UNKNOWN'),
        email: String(email || ''),
        channel,
        status: status === 'SENT' ? 'SENT' : 'FAILED',
        reason: status === 'SENT' ? null : (reason ? String(reason).slice(0, 500) : null),
        attempted_by: attemptedBy ? Number(attemptedBy) : null,
      },
      select: {
        delivery_id: true,
        user_id: true,
        role: true,
        email: true,
        channel: true,
        status: true,
        reason: true,
        attempted_at: true,
        attempted_by: true,
        temp_password_viewed_at: true,
        temp_password_viewed_by: true,
      },
    });
  } catch (err) {
    logError('Failed to write CredentialDelivery row', err);
    return null;
  }
}

async function getCredentialDeliveryHistory(userId) {
  if (!userId || !prisma.credentialDelivery?.findMany) return [];
  try {
    return await prisma.credentialDelivery.findMany({
      where: { user_id: Number(userId) },
      orderBy: { attempted_at: 'desc' },
      select: {
        delivery_id: true,
        user_id: true,
        role: true,
        email: true,
        channel: true,
        status: true,
        reason: true,
        attempted_at: true,
        attempted_by: true,
        temp_password_viewed_at: true,
        temp_password_viewed_by: true,
      },
    });
  } catch (err) {
    logError('Failed to load CredentialDelivery history', err);
    return [];
  }
}

/**
 * Send credentials email (if SMTP is configured) and persist one CredentialDelivery row.
 * Never logs or returns the temporary password.
 */
async function sendAndRecordCredentials({
  userId,
  role,
  email,
  fullName,
  password,
  employeeId = undefined,
  expiresAt = undefined,
  attemptedBy = null,
}) {
  if (!isEmailConfigured()) {
    const reason = 'Email service is not configured.';
    const record = await recordCredentialDelivery({
      userId,
      role,
      email,
      status: 'FAILED',
      reason,
      attemptedBy,
    });
    return {
      role,
      email,
      status: 'FAILED',
      reason,
      delivery_id: record?.delivery_id || null,
      attempted_at: record?.attempted_at || new Date(),
    };
  }

  try {
    await sendCredentialsEmail(email, fullName, password, role, employeeId, expiresAt);
    const record = await recordCredentialDelivery({
      userId,
      role,
      email,
      status: 'SENT',
      reason: null,
      attemptedBy,
    });
    return {
      role,
      email,
      status: 'SENT',
      delivery_id: record?.delivery_id || null,
      attempted_at: record?.attempted_at || new Date(),
    };
  } catch (err) {
    const reason = safeDeliveryReason(err);
    logError(`${role} credential email failed`, err);
    const record = await recordCredentialDelivery({
      userId,
      role,
      email,
      status: 'FAILED',
      reason,
      attemptedBy,
    });
    return {
      role,
      email,
      status: 'FAILED',
      reason,
      delivery_id: record?.delivery_id || null,
      attempted_at: record?.attempted_at || new Date(),
    };
  }
}

async function sendAndRecordAdmissionApprovalEmail({
  userId,
  role,
  email,
  fullName,
  assignedClass = null,
  attemptedBy = null,
}) {
  let status = 'SENT';
  let reason = null;
  try {
    await mailer.sendAdmissionApprovedEmail(email, fullName, role, assignedClass);
  } catch (err) {
    status = 'FAILED';
    reason = safeApprovalDeliveryReason(err);
    logError(`${role} admission approval email failed`, err);
  }

  const record = await recordCredentialDelivery({
    userId,
    role,
    email,
    channel: 'APPROVAL',
    status,
    reason,
    attemptedBy,
  });
  return {
    role,
    email,
    channel: 'APPROVAL',
    status,
    reason,
    delivery_id: record?.delivery_id || null,
    attempted_at: record?.attempted_at || new Date(),
  };
}

async function clearTemporaryPasswordIfExpired(userId) {
  if (!userId || !prisma.user?.updateMany) return;
  try {
    await prisma.user.updateMany({
      where: {
        user_id: Number(userId),
        temporary_password_encrypted: { not: null },
        temporary_password_expires_at: { lte: new Date() },
      },
      data: { temporary_password_encrypted: null },
    });
  } catch (err) {
    logError('Failed to clear expired temporary_password_encrypted', err);
  }
}

async function getDeliverySummaryForUser(userId) {
  const history = await getCredentialDeliveryHistory(userId);
  const emailConfigured = isEmailConfigured();
  const credentialHistory = history.filter((row) => ['EMAIL', 'MANUAL'].includes(row.channel || 'EMAIL'));
  const hasFailedAttempt = credentialHistory.some((row) => row.status === 'FAILED');
  return {
    email_configured: emailConfigured,
    has_failed_attempt: hasFailedAttempt,
    can_view_temporary_password: !emailConfigured || hasFailedAttempt,
    latest_status: credentialHistory[0]?.status || null,
    history,
  };
}

/**
 * Reveal a user's current encrypted temporary password ONLY after:
 * 1) caller verifies authorization (ADMIN / REGISTRAR) and `confirmed === true`,
 * 2) at least one FAILED delivery attempt exists OR SMTP is not configured,
 * 3) account has not already changed its password and temp password is not expired.
 * Records `temp_password_viewed_at` / `temp_password_viewed_by` and never logs the password.
 */
async function revealTemporaryPassword({ userId, viewerUserId, req, writeAuditLog }) {
  const user = await prisma.user.findUnique({
    where: { user_id: Number(userId) },
    select: {
      user_id: true,
      role: true,
      email: true,
      is_active: true,
      must_change_password: true,
      temporary_password_expires_at: true,
      temporary_password_encrypted: true,
    },
  });
  if (!user) {
    const err = new Error('User not found.');
    err.status = 404;
    err.code = 'USER_NOT_FOUND';
    throw err;
  }
  if (user.is_active && !user.must_change_password) {
    const err = new Error('This account is already active and has changed its password.');
    err.status = 409;
    err.code = 'PASSWORD_ALREADY_CHANGED';
    throw err;
  }

  const emailConfigured = isEmailConfigured();
  const history = await getCredentialDeliveryHistory(user.user_id);
  const credentialHistory = history.filter((row) => ['EMAIL', 'MANUAL'].includes(row.channel || 'EMAIL'));
  const hasFailedAttempt = credentialHistory.some((row) => row.status === 'FAILED');
  if (emailConfigured && !hasFailedAttempt) {
    const err = new Error('Manual password view is only available after a failed resend attempt or when email is not configured.');
    err.status = 403;
    err.code = 'MANUAL_VIEW_NOT_ALLOWED';
    throw err;
  }

  if (isTemporaryPasswordExpired(user)) {
    await clearTemporaryPasswordIfExpired(user.user_id);
    const err = new Error('Temporary password has expired. Resend credentials to generate a new one.');
    err.status = 410;
    err.code = 'TEMP_PASSWORD_EXPIRED';
    throw err;
  }

  if (!user.temporary_password_encrypted) {
    const err = new Error('No stored temporary password is available for this user. Resend credentials to generate a new one.');
    err.status = 404;
    err.code = 'TEMP_PASSWORD_UNAVAILABLE';
    throw err;
  }

  const temporaryPassword = decryptTemporaryPassword(user.temporary_password_encrypted);
  const viewedAt = new Date();

  if (credentialHistory[0]?.delivery_id && prisma.credentialDelivery?.update) {
    await prisma.credentialDelivery.update({
      where: { delivery_id: credentialHistory[0].delivery_id },
      data: {
        temp_password_viewed_at: viewedAt,
        temp_password_viewed_by: viewerUserId ? Number(viewerUserId) : null,
      },
    }).catch((err) => logError('Failed to mark temp_password_viewed_at', err));
  } else if (prisma.credentialDelivery?.create) {
    await prisma.credentialDelivery.create({
      data: {
        user_id: user.user_id,
        role: user.role,
        email: user.email,
        channel: 'MANUAL',
        status: 'FAILED',
        reason: emailConfigured ? 'Manual view requested after failure.' : 'Email service is not configured.',
        attempted_by: viewerUserId ? Number(viewerUserId) : null,
        temp_password_viewed_at: viewedAt,
        temp_password_viewed_by: viewerUserId ? Number(viewerUserId) : null,
      },
    }).catch((err) => logError('Failed to write manual view CredentialDelivery row', err));
  }

  if (writeAuditLog) {
    await writeAuditLog({
      req,
      action: 'TEMPORARY_PASSWORD_VIEWED',
      targetType: 'USER',
      targetId: String(user.user_id),
      details: { role: user.role, email: user.email, email_configured: emailConfigured },
    });
  }

  return {
    user_id: user.user_id,
    role: user.role,
    email: user.email,
    temporary_password: temporaryPassword,
    temporary_password_expires_at: user.temporary_password_expires_at,
    viewed_at: viewedAt,
  };
}

module.exports = {
  encryptTemporaryPassword,
  decryptTemporaryPassword,
  isTemporaryPasswordExpired,
  recordCredentialDelivery,
  getCredentialDeliveryHistory,
  getDeliverySummaryForUser,
  revealTemporaryPassword,
  sendAndRecordCredentials,
  sendAndRecordAdmissionApprovalEmail,
  clearTemporaryPasswordIfExpired,
};
