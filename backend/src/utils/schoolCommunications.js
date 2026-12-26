const { logError } = require('./safeLog');
const notificationService = require('../services/notificationService');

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
async function notifyAudience(targetAudience, { kind, title, content, refId = null }, _io) {
  try {
    const audience = String(targetAudience || 'ALL').toUpperCase();
    const result = await notificationService.dispatchNotification({
      event: String(kind || 'ANNOUNCEMENT').toUpperCase(),
      audience,
      data: {
        title: String(title || 'School announcement').slice(0, 200),
        content: String(content || '').slice(0, 500),
        summary: String(content || '').slice(0, 500),
        sendEmail: String(kind || '').toUpperCase() === 'URGENT_ALERT',
        linkPath: refId ? `/notifications/${refId}` : '/notifications',
        metadata: {
          kind: String(kind || 'ANNOUNCEMENT'),
          ref_id: refId,
          target_audience: audience,
        },
      },
      urgency: String(kind || '').toUpperCase() === 'URGENT_ALERT' ? 'URGENT' : 'IMPORTANT',
      dedupeKey: `${String(kind || 'ANNOUNCEMENT').toLowerCase()}-${refId || 'none'}-${audience}`,
    });
    return { delivered: result.delivered || 0 };
  } catch (error) {
    logError('Audience notification fan-out error:', error);
    return { delivered: 0 };
  }
}

module.exports = { notifyAudience, AUDIENCE_ROLES, rolesForAudience };
