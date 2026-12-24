const prisma = require('../config/prisma');
const { logError } = require('./safeLog');
const { emitNewNotifications } = require('./notificationEvents');

/**
 * Shared helpers for school-wide communications created by the Principal
 * (SchoolAnnouncement, UrgentAlert, SchoolEvent) so every target audience
 * actually receives them.
 */

// Maps the principal-facing target_audience values to UserRole lists.
// ALL => every school role (platform ADMIN excluded).
const AUDIENCE_ROLES = {
  ALL: null,
  STUDENTS: ['STUDENT'],
  TEACHERS: ['TEACHER'],
  PARENTS: ['PARENT'],
  NON_ACADEMIC_STAFF: ['NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER', 'REGISTRAR'],
  STAFF: [
    'PRINCIPAL',
    'VP_ACADEMIC',
    'VP_ADMINISTRATION',
    'DEPARTMENT_HEAD',
    'TEACHER',
    'FINANCIAL_OFFICER',
    'NON_ACADEMIC_STAFF',
    'REGISTRAR',
    'SIC_MEMBER',
    'PTSA_REPRESENTATIVE',
  ],
};

function rolesForAudience(targetAudience) {
  const key = String(targetAudience || 'ALL').toUpperCase();
  if (key === 'ALL') return null;
  const exactRole = [
    'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD',
    'TEACHER', 'STUDENT', 'PARENT', 'PTSA_REPRESENTATIVE', 'SIC_MEMBER',
    'NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER', 'REGISTRAR',
  ].includes(key);
  if (exactRole) return [key];
  if (key === 'STUDENTS') return ['STUDENT'];
  if (key === 'TEACHERS') return ['TEACHER'];
  if (key === 'PARENTS') return ['PARENT'];
  // Unknown audiences resolve to an empty role list (deliver to nobody)
  // rather than accidentally broadcasting to every user.
  return AUDIENCE_ROLES[key] || [];
}

/**
 * Fan out a school communication (announcement / urgent alert / event)
 * to every user matching the target audience via the Notification table.
 * Never throws — delivery must not break the originating request.
 */
async function notifyAudience(targetAudience, { kind, title, content, refId = null }, io) {
  try {
    const roles = rolesForAudience(targetAudience);
    const users = await prisma.user.findMany({
      where: roles ? { role: { in: roles } } : { role: { not: 'ADMIN' } },
      select: { user_id: true },
    });
    if (users.length === 0) return { delivered: 0 };

    const cleanTitle = String(title || 'School announcement').slice(0, 200);
    const cleanContent = String(content || '').slice(0, 500) || cleanTitle;

    await prisma.notification.createMany({
      data: users.map((u) => ({
        user_id: u.user_id,
        type: 'SYSTEM',
        title: cleanTitle,
        content: cleanContent,
        is_read: false,
        is_sent: false,
        metadata: {
          kind: String(kind || 'ANNOUNCEMENT'),
          ref_id: refId,
          target_audience: String(targetAudience || 'ALL').toUpperCase(),
        },
      })),
    });
    emitNewNotifications(io, users.map((user) => user.user_id));

    return { delivered: users.length };
  } catch (error) {
    logError('Audience notification fan-out error:', error);
    return { delivered: 0 };
  }
}

module.exports = { notifyAudience, AUDIENCE_ROLES, rolesForAudience };
