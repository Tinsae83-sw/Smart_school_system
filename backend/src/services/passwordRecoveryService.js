const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { logError } = require('../utils/safeLog');
const { generateTemporaryPassword, getTemporaryPasswordExpiry } = require('../utils/temporaryPassword');

function admissionStatuses(user) {
  if (user.role === 'STUDENT') {
    return [user.student?.admission_application?.status].filter(Boolean);
  }
  if (user.role === 'PARENT') {
    return (user.parent?.student_parents || [])
      .map((relation) => relation.student?.admission_application?.status)
      .filter(Boolean);
  }
  return [];
}

function getRecoveryRestriction(user, now = new Date()) {
  if (!user) {
    return {
      status: 404,
      code: 'ACCOUNT_NOT_REGISTERED',
      error: 'No account is registered with this email address.',
    };
  }

  const statuses = admissionStatuses(user);
  if (!user.is_active) {
    if (statuses.some((status) => ['PENDING_APPROVAL', 'INCOMPLETE'].includes(status))) {
      return {
        status: 403,
        code: 'ADMISSION_PENDING',
        error: 'Your admission is awaiting approval or requires corrections. Please contact the admissions office.',
      };
    }
    if (statuses.includes('REJECTED')) {
      return {
        status: 403,
        code: 'ADMISSION_REJECTED',
        error: 'Your admission application was not approved. Please contact the admissions office.',
      };
    }
    return {
      status: 403,
      code: 'ACCOUNT_DEACTIVATED',
      error: 'This account is deactivated. Please contact the administrator.',
    };
  }

  if (user.login_blocked_until && user.login_blocked_until > now) {
    return {
      status: 423,
      code: 'ACCOUNT_LOCKED',
      retryAt: user.login_blocked_until.toISOString(),
      retryAfter: Math.max(1, Math.ceil((user.login_blocked_until.getTime() - now.getTime()) / 1000)),
      error: 'This account is locked. Try again after the time shown.',
    };
  }

  if (user.role === 'STUDENT') {
    if (statuses.includes('REJECTED')) {
      return {
        status: 403,
        code: 'ADMISSION_REJECTED',
        error: 'Your admission application was not approved. Please contact the admissions office.',
      };
    }
    if (statuses.length !== 1 || statuses[0] !== 'ACTIVE') {
      return {
        status: 403,
        code: 'ADMISSION_PENDING',
        error: 'Your admission is awaiting approval or requires corrections. Please contact the admissions office.',
      };
    }
  }

  if (user.role === 'PARENT') {
    if (statuses.includes('REJECTED') && !statuses.includes('ACTIVE')) {
      return {
        status: 403,
        code: 'ADMISSION_REJECTED',
        error: 'The linked admission application was not approved. Please contact the admissions office.',
      };
    }
    if (!statuses.includes('ACTIVE')) {
      return {
        status: 403,
        code: 'ADMISSION_PENDING',
        error: 'The linked admission is awaiting approval. Please contact the admissions office.',
      };
    }
  }

  return null;
}

async function requestTemporaryPassword({
  db = prisma,
  email,
  sendEmail,
  now = () => new Date(),
  generatePassword = generateTemporaryPassword,
  getExpiry = getTemporaryPasswordExpiry,
} = {}) {
  const user = await db.user.findUnique({
    where: { email },
    select: {
      user_id: true,
      email: true,
      full_name: true,
      password_hash: true,
      is_active: true,
      role: true,
      login_blocked_until: true,
      must_change_password: true,
      temporary_password_expires_at: true,
      student: {
        select: {
          admission_application: { select: { status: true } },
        },
      },
      parent: {
        select: {
          student_parents: {
            select: {
              student: {
                select: {
                  admission_application: { select: { status: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  const restriction = getRecoveryRestriction(user, now());
  if (restriction) return restriction;

  const temporaryPassword = generatePassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 10);
  const expiresAt = getExpiry(now());

  try {
    if (typeof sendEmail !== 'function') throw new Error('Temporary password email sender is unavailable.');
    await sendEmail(user.email, temporaryPassword, expiresAt, user.full_name);
  } catch {
    logError('Temporary password email delivery failed', new Error('The configured mailer could not send the recovery email.'));
    return {
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
      error: 'We could not send the temporary password. Your current password was not changed. Please try again later.',
    };
  }

  try {
    const updated = await db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: {
          user_id: user.user_id,
          password_hash: user.password_hash,
          is_active: true,
          OR: [
            { login_blocked_until: null },
            { login_blocked_until: { lte: now() } },
          ],
        },
        data: {
          password_hash: passwordHash,
          must_change_password: true,
          temporary_password_expires_at: expiresAt,
          login_failed_attempts: 0,
          login_blocked_until: null,
        },
      });
      if (result.count !== 1) return false;
      await tx.userSession.deleteMany({ where: { user_id: user.user_id } });
      return true;
    });

    if (!updated) {
      return {
        status: 409,
        code: 'ACCOUNT_CHANGED',
        error: 'Account status changed while processing. No password change was made; please try again.',
      };
    }
  } catch (error) {
    logError('Temporary password persistence failed', error);
    return {
      status: 500,
      code: 'PASSWORD_UPDATE_FAILED',
      error: 'We could not update the password after sending the email. Please contact the administrator.',
    };
  }

  return {
    status: 200,
    code: 'TEMPORARY_PASSWORD_SENT',
    success: true,
    message: 'A temporary password was sent to your registered email. You must change it after signing in.',
  };
}

module.exports = { requestTemporaryPassword, getRecoveryRestriction };
