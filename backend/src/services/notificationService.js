const crypto = require('crypto');
const prisma = require('../config/prisma');
const mailer = require('../config/mailer');
const { logError } = require('../utils/safeLog');
const { rolesForAudience } = require('../utils/schoolCommunications');

const MAX_EMAIL_ATTEMPTS = 5;
const OUTBOX_BATCH_SIZE = 25;
const OUTBOX_POLL_INTERVAL_MS = 15000;
const PROCESSING_STALE_MS = 10 * 60 * 1000;
const RETRY_DELAYS_MS = [60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000, 60 * 60 * 1000];

const USER_ROLES = new Set([
  'ADMIN', 'PRINCIPAL', 'VP_ACADEMIC', 'VP_ADMINISTRATION', 'DEPARTMENT_HEAD',
  'TEACHER', 'STUDENT', 'PARENT', 'PTSA_REPRESENTATIVE', 'SIC_MEMBER',
  'NON_ACADEMIC_STAFF', 'FINANCIAL_OFFICER', 'REGISTRAR',
]);

const EMAIL_TRANSLATIONS = {
  en: {
    hello: 'Hello',
    whatHappened: 'What happened',
    concerns: 'This concerns',
    happenedAt: 'Date and time (Africa/Addis_Ababa)',
    reason: 'Reason or comments',
    action: 'What you need to do',
    noAction: 'No action is required.',
    deadline: 'Please act by',
    open: 'Open details',
    link: 'If the button does not work, open this link',
    signIn: 'Sign in may be required to view this page.',
    preference: 'You can change notification preferences after signing in.',
    help: 'For help, contact the school office.',
    signature: 'Smart School Connect',
  },
  am: {
    hello: 'ሰላም',
    whatHappened: 'የተፈጠረው',
    concerns: 'ይህ የሚመለከተው',
    happenedAt: 'ቀን እና ሰዓት (Africa/Addis_Ababa)',
    reason: 'ምክንያት ወይም አስተያየት',
    action: 'ማድረግ ያለብዎት',
    noAction: 'ምንም እርምጃ አያስፈልግም።',
    deadline: 'እባክዎ ከዚህ ቀን በፊት ይፈጽሙ',
    open: 'ዝርዝሩን ይክፈቱ',
    link: 'አዝራሩ ካልሰራ ይህን አገናኝ ይክፈቱ',
    signIn: 'ይህን ገጽ ለማየት መግባት ሊያስፈልግ ይችላል።',
    preference: 'ከገቡ በኋላ የማሳወቂያ ምርጫዎችን መቀየር ይችላሉ።',
    help: 'እርዳታ ከፈለጉ የትምህርት ቤቱን ቢሮ ያነጋግሩ።',
    signature: 'Smart School Connect',
  },
};

function preferenceCategory(event) {
  const key = String(event || '').toLowerCase();
  if (key.includes('assignment')) return 'assignments';
  if (key.includes('grade') || key.includes('mark') || key.includes('result')) return 'grades';
  if (key.includes('attendance') || key.includes('absence') || key.includes('risk')) return 'attendance';
  if (key.includes('conduct') || key.includes('disciplin')) return 'conduct';
  if (key.includes('announcement') || key.includes('urgent_alert')) return 'announcements';
  return null;
}

function safeMailError(error) {
  const code = String(error?.code || '').replace(/[^A-Z0-9_-]/gi, '').slice(0, 40);
  const message = String(error?.message || '');
  if (/SMTP is not configured/i.test(message)) return 'SMTP is not configured.';
  if (/missing or invalid/i.test(message)) return 'Recipient email address is missing or invalid.';
  if (/frontend link/i.test(message)) return 'A valid frontend link is required for notification email.';
  if (/safe summary/i.test(message)) return 'A safe summary is required for sensitive notification email.';
  return code ? `SMTP delivery failed (${code}).` : 'SMTP delivery failed.';
}

function shouldEmail(event, data, urgency) {
  if (data.sendEmail === false) return false;
  if (data.sendEmail === true) return true;
  if (urgency === 'URGENT') return true;

  const key = String(event || '').toLowerCase();
  if (/(message|chat|submission_receipt|routine_submission)/.test(key)) return false;
  return /(decision|deadline|absence|risk|grade|incident|conference|meeting|urgent|correction|reject|approv|leave|purchase|budget|grievance|survey|assignment)/.test(key);
}

function isGlobalAudienceEvent(event) {
  return /(announcement|urgent_alert|survey|school_event)/i.test(String(event || ''));
}

function isSensitiveEvent(event) {
  return /(disciplin|incident|risk|grievance)/i.test(String(event || ''));
}

function normalizeUrgency(value) {
  const urgency = String(value || 'ROUTINE').toUpperCase();
  return ['ROUTINE', 'IMPORTANT', 'URGENT'].includes(urgency) ? urgency : 'ROUTINE';
}

function normalizeLanguage(value) {
  const language = String(value || '').trim().toLowerCase();
  return language === 'am' || language === 'amh' || language.includes('amharic') ? 'am' : 'en';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFrontendBaseUrl() {
  const configured = String(process.env.FRONTEND_URL || '').split(',')[0].trim();
  const value = configured || process.env.APP_URL || 'http://localhost:3000';
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('FRONTEND_URL must use HTTP or HTTPS');
  }
  return url.origin;
}

function buildFrontendLink(pathValue) {
  if (typeof pathValue !== 'string' || !pathValue.startsWith('/') || pathValue.startsWith('//') || pathValue.includes('\\')) {
    return null;
  }
  try {
    const baseUrl = getFrontendBaseUrl();
    const url = new URL(pathValue, baseUrl);
    if (url.origin !== baseUrl) return null;
    if ([...url.searchParams.keys()].some((key) => /token|secret|otp|password|credential|session/i.test(key))) return null;
    if (/eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/.test(url.href)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function formatAddisDate(value, language) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'am' ? 'am-ET' : 'en-ET', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Addis_Ababa',
  }).format(date);
}

function hasSecretField(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 5) return false;
  for (const [key, nested] of Object.entries(value)) {
    if (/password|passwd|otp|token|credential|secret|reset.?link/i.test(key)) return true;
    if (hasSecretField(nested, depth + 1)) return true;
  }
  return false;
}

function containsCredentialText(value) {
  const texts = [value?.title, value?.content, value?.summary, value?.safeSummary, value?.subject]
    .filter((item) => typeof item === 'string');
  if (texts.some((text) => /\b(?:temporary password|password is|one[- ]time password|otp code|verification code|reset token|access token)\b/i.test(text))) {
    return true;
  }
  const containsSensitiveLink = (item, depth = 0) => {
    if (depth > 5 || item === null || item === undefined) return false;
    if (typeof item === 'string') {
      return /(?:[?&](?:token|otp|password|secret|credential)=)|eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/i.test(item);
    }
    if (Array.isArray(item)) return item.some((nested) => containsSensitiveLink(nested, depth + 1));
    if (typeof item === 'object') return Object.values(item).some((nested) => containsSensitiveLink(nested, depth + 1));
    return false;
  };
  return containsSensitiveLink(value);
}

function sanitizeMetadata(value, depth = 0) {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeMetadata(item, depth + 1));
  const clean = {};
  for (const [key, item] of Object.entries(value)) {
    if (/password|passwd|otp|token|credential|secret|reset.?link/i.test(key)) continue;
    clean[key] = sanitizeMetadata(item, depth + 1);
  }
  return clean;
}

function makeTemplateData(event, data, language, linkUrl) {
  const localized = data.translations?.[language] && typeof data.translations[language] === 'object'
    ? data.translations[language]
    : {};
  const sensitive = isSensitiveEvent(event);
  const safeSummary = sensitive ? data.safeSummary : (data.safeSummary || localized.summary || data.summary || data.content);
  if (sensitive && !data.safeSummary) {
    return { error: 'A safe summary is required for sensitive notification email.' };
  }

  return {
    subject: String(localized.subject || data.subject || data.title || event).slice(0, 200),
    summary: String(safeSummary || data.title || event).slice(0, 2000),
    concernedParty: String(localized.concernedParty || data.concernedParty || '').slice(0, 200),
    happenedAt: formatAddisDate(data.happenedAt || data.occurredAt, language),
    publicReason: String(localized.publicReason || data.publicReason || '').slice(0, 1000),
    actionRequired: String(localized.actionRequired || data.actionRequired || '').slice(0, 1000),
    deadline: formatAddisDate(data.deadline, language),
    linkUrl,
    noSignIn: Boolean(data.noSignIn),
    preferencesUrl: buildFrontendLink('/settings/notifications'),
    translationReviewRequired: language === 'am',
  };
}

function renderNotificationEmail({ event, urgency, recipientName, language, templateData }) {
  const copy = EMAIL_TRANSLATIONS[language] || EMAIL_TRANSLATIONS.en;
  const subjectPrefix = urgency === 'URGENT' ? (language === 'am' ? 'አስቸኳይ: ' : '[Urgent] ')
    : urgency === 'IMPORTANT' ? (language === 'am' ? 'አስፈላጊ: ' : '[Important] ')
      : '';
  const subject = `${subjectPrefix}${templateData.subject || event}`.slice(0, 255);
  const greeting = `${copy.hello} ${recipientName || ''}`.trim();
  const action = templateData.actionRequired || copy.noAction;
  const concernedParty = templateData.concernedParty || recipientName || (language === 'am' ? 'እርስዎ' : 'you');
  const lines = [
    greeting,
    '',
    `${copy.whatHappened}: ${templateData.summary}`,
    `${copy.concerns}: ${concernedParty}`,
    templateData.happenedAt ? `${copy.happenedAt}: ${templateData.happenedAt}` : '',
    templateData.publicReason ? `${copy.reason}: ${templateData.publicReason}` : '',
    `${copy.action}: ${action}`,
    templateData.deadline ? `${copy.deadline}: ${templateData.deadline}` : '',
    '',
    templateData.linkUrl ? `${copy.link}: ${templateData.linkUrl}` : '',
    templateData.linkUrl && !templateData.noSignIn ? copy.signIn : '',
    templateData.preferencesUrl && !templateData.noSignIn ? `${copy.preference} ${templateData.preferencesUrl}` : '',
    copy.help,
    copy.signature,
  ].filter((line) => line !== '');

  const paragraphs = [
    `<p><strong>${escapeHtml(copy.whatHappened)}:</strong> ${escapeHtml(templateData.summary)}</p>`,
    `<p><strong>${escapeHtml(copy.concerns)}:</strong> ${escapeHtml(concernedParty)}</p>`,
    templateData.happenedAt ? `<p><strong>${escapeHtml(copy.happenedAt)}:</strong> ${escapeHtml(templateData.happenedAt)}</p>` : '',
    templateData.publicReason ? `<p><strong>${escapeHtml(copy.reason)}:</strong> ${escapeHtml(templateData.publicReason)}</p>` : '',
    `<p><strong>${escapeHtml(copy.action)}:</strong> ${escapeHtml(action)}</p>`,
    templateData.deadline ? `<p><strong>${escapeHtml(copy.deadline)}:</strong> ${escapeHtml(templateData.deadline)}</p>` : '',
  ].filter(Boolean).join('');
  const linkSection = templateData.linkUrl
    ? `<p><a href="${escapeHtml(templateData.linkUrl)}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(copy.open)}</a></p><p>${escapeHtml(copy.link)}: <a href="${escapeHtml(templateData.linkUrl)}">${escapeHtml(templateData.linkUrl)}</a></p>${!templateData.noSignIn ? `<p>${escapeHtml(copy.signIn)}</p>` : ''}`
    : '';
  const preferenceSection = templateData.preferencesUrl && !templateData.noSignIn
    ? `<p>${escapeHtml(copy.preference)} <a href="${escapeHtml(templateData.preferencesUrl)}">${escapeHtml(templateData.preferencesUrl)}</a></p>`
    : '';
  const html = `<div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6"><p>${escapeHtml(greeting)},</p>${paragraphs}${linkSection}${preferenceSection}<p>${escapeHtml(copy.help)}</p><p>${escapeHtml(copy.signature)}</p></div>`;

  return {
    subject,
    text: lines.join('\n'),
    html,
    language,
    templateKey: `notification.${language}`,
    humanReviewRequired: language === 'am',
  };
}

function recipientKey(recipient) {
  if (Number.isInteger(recipient.user_id)) return `user:${recipient.user_id}`;
  if (Number.isInteger(recipient.userId)) return `user:${recipient.userId}`;
  const email = String(recipient.email || '').trim().toLowerCase();
  return `email:${crypto.createHash('sha256').update(email || String(recipient.name || 'unknown')).digest('hex')}`;
}

function normalizedName(recipient) {
  return String(recipient.full_name || recipient.fullName || recipient.name || '').trim().slice(0, 200) || null;
}

function normalizedEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function loadPreferences(db, users) {
  const studentIds = users.map((user) => user.student?.student_id).filter(Number.isInteger);
  const parentIds = users.map((user) => user.parent?.parent_id).filter(Number.isInteger);
  const [students, parents] = await Promise.all([
    studentIds.length ? db.studentNotificationPreference.findMany({ where: { student_id: { in: studentIds } } }) : [],
    parentIds.length ? db.parentNotificationPreference.findMany({ where: { parent_id: { in: parentIds } } }) : [],
  ]);
  return {
    students: new Map(students.map((row) => [row.student_id, row])),
    parents: new Map(parents.map((row) => [row.parent_id, row])),
  };
}

function channelAllowed(user, preferences, category, channel) {
  if (!category || !['STUDENT', 'PARENT'].includes(user.role)) return true;
  const field = `${channel}_${category}`;
  const settings = user.role === 'STUDENT'
    ? preferences.students.get(user.student?.student_id)
    : preferences.parents.get(user.parent?.parent_id);
  return settings?.[field] !== false;
}

function normalizeRecipientDescriptor(value) {
  if (Number.isInteger(value)) return { userId: value };
  if (!value || typeof value !== 'object') return null;
  return {
    userId: Number.isInteger(value.user_id) ? value.user_id : value.userId,
    studentId: Number.isInteger(value.student_id) ? value.student_id : value.studentId,
    department: value.department,
    emailOnly: value.emailOnly === true,
    email: value.email,
    fullName: value.full_name || value.fullName || value.name,
    language: value.language || value.preferred_language,
  };
}

async function resolveRecipients(db, { recipients, role, audience, event, data }) {
  const descriptors = (Array.isArray(recipients) ? recipients : recipients ? [recipients] : [])
    .map(normalizeRecipientDescriptor)
    .filter(Boolean);
  const explicitIds = new Set(descriptors.map((item) => item.userId).filter(Number.isInteger));
  const scopes = new Map(descriptors.filter((item) => item.userId).map((item) => [item.userId, item]));
  const emailOnlyRecipients = descriptors.filter((item) => item.emailOnly && !item.userId);

  const requestedRoles = new Set();
  if (role) {
    const roleName = String(role).toUpperCase();
    if (USER_ROLES.has(roleName)) requestedRoles.add(roleName);
  }
  if (audience) {
    const roles = rolesForAudience(audience);
    if (roles === null) {
      requestedRoles.add('__ALL_NON_ADMIN__');
    } else {
      for (const audienceRole of roles) {
        if (USER_ROLES.has(audienceRole)) requestedRoles.add(audienceRole);
      }
    }
  }

  const globalEvent = isGlobalAudienceEvent(event);
  const studentScope = Number.isInteger(data.studentId) ? data.studentId : null;
  const scopedStudentIds = [...new Set([
    ...(studentScope ? [studentScope] : []),
    ...descriptors.map((item) => item.studentId).filter(Number.isInteger),
  ])];
  const scopedParents = new Map();
  if (scopedStudentIds.length) {
    const links = await db.studentParent.findMany({
      where: { student_id: { in: scopedStudentIds } },
      select: { student_id: true, parent_id: true },
    });
    for (const link of links) {
      if (!scopedParents.has(link.student_id)) scopedParents.set(link.student_id, new Set());
      scopedParents.get(link.student_id).add(link.parent_id);
    }
  }

  let users = [];
  if (explicitIds.size || requestedRoles.size) {
    const roleCondition = requestedRoles.size
      ? [...requestedRoles].includes('__ALL_NON_ADMIN__')
        ? { not: 'ADMIN' }
        : { in: [...requestedRoles] }
      : undefined;
    const where = {
      is_active: true,
      OR: [
        ...(explicitIds.size ? [{ user_id: { in: [...explicitIds] } }] : []),
        ...(roleCondition ? [{ role: roleCondition }] : []),
      ],
    };
    users = await db.user.findMany({
      where,
      select: {
        user_id: true,
        full_name: true,
        email: true,
        role: true,
        preferred_language: true,
        parent: { select: { parent_id: true, preferred_language: true } },
        student: { select: { student_id: true } },
        teacher: { select: { teacher_settings: { select: { language: true } } } },
        department_head: { select: { department: true } },
      },
    });
  }

  const filteredUsers = users.filter((user) => {
    const descriptor = scopes.get(user.user_id) || {};
    if (user.role === 'PARENT' && !globalEvent) {
      if (descriptor.studentId && studentScope && descriptor.studentId !== studentScope) return false;
      const targetStudentId = studentScope || descriptor.studentId;
      if (!targetStudentId || !scopedParents.get(targetStudentId)?.has(user.parent?.parent_id)) return false;
    }
    if (user.role === 'DEPARTMENT_HEAD' && !globalEvent) {
      const scopedDepartment = String(data.department || '').trim().toLowerCase();
      const descriptorDepartment = String(descriptor.department || '').trim().toLowerCase();
      if (scopedDepartment && descriptorDepartment && scopedDepartment !== descriptorDepartment) return false;
      const targetDepartment = scopedDepartment || descriptorDepartment;
      if (!targetDepartment || String(user.department_head?.department || '').trim().toLowerCase() !== targetDepartment) return false;
    }
    return true;
  });

  const uniqueUsers = [...new Map(filteredUsers.map((user) => [user.user_id, user])).values()];
  const emailOnly = emailOnlyRecipients.map((item) => ({
    user_id: null,
    full_name: normalizedName(item),
    email: item.email,
    role: null,
    preferred_language: item.language,
    emailOnly: true,
  }));
  return { users: uniqueUsers, emailOnly };
}

function buildNotificationType(event) {
  const key = String(event || '').toLowerCase();
  if (key.includes('assignment')) return 'ASSIGNMENT';
  if (key.includes('attendance') || key.includes('absence')) return 'ATTENDANCE';
  if (key.includes('grade') || key.includes('mark') || key.includes('result')) return 'GRADE';
  if (key.includes('message') || key.includes('chat')) return 'MESSAGE';
  if (key.includes('payment') || key.includes('purchase')) return 'PAYMENT';
  if (key.includes('evaluation')) return 'EVALUATION';
  return 'SYSTEM';
}

function safeMetadata(data, actorId) {
  const metadata = sanitizeMetadata(data.metadata || {});
  return {
    ...(metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {}),
    ...(Number.isInteger(actorId) ? { actor_id: actorId } : {}),
  };
}

function createNotificationService({
  db = prisma,
  emailSender = mailer,
  socketServer = null,
  now = () => new Date(),
  autoProcess = true,
} = {}) {
  let io = socketServer;
  let worker = null;
  let workerRunning = false;

  // Dispatch only after the domain transaction commits; notification failures are isolated here.
  async function dispatchNotification({ event, recipients, role, audience, data = {}, actorId, urgency, dedupeKey } = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
    const eventKey = String(event || '').trim();
    if (!eventKey) return { delivered: 0, reason: 'missing_event' };
    if (hasSecretField(data) || containsCredentialText(data) || /(credential|password|otp|reset)/i.test(eventKey)) {
      logError(
        'Notification dispatch rejected',
        new Error('Credential-bearing data must use the existing credential mailer.')
      );
      return { delivered: 0, reason: 'sensitive_event' };
    }
    const level = normalizeUrgency(urgency);
    const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) return { delivered: 0, reason: 'invalid_expiry' };
    if (expiresAt && expiresAt <= now()) return { delivered: 0, reason: 'expired' };

    try {
      const { users, emailOnly } = await resolveRecipients(db, {
        recipients, role, audience, event: eventKey, data,
      });
      if (users.length === 0 && emailOnly.length === 0) return { delivered: 0, reason: 'no_active_recipients' };

      const category = preferenceCategory(eventKey);
      const preferences = await loadPreferences(db, users);
      const wantsEmail = shouldEmail(eventKey, data, level);
      const safeLink = data.linkPath ? buildFrontendLink(data.linkPath) : null;
      let inAppCreated = 0;
      let emailQueued = 0;
      let skippedByPreferences = 0;
      const emitTo = [];
      const deliveredRecipients = new Set();
      const targets = [
        ...users.map((user) => ({ ...user, emailOnly: false })),
        ...emailOnly,
      ];

      for (const target of targets) {
        const key = recipientKey(target);
        const user = target.emailOnly ? null : target;
        const inAppAllowed = user && channelAllowed(user, preferences, category, 'in_app');
        const emailAllowed = wantsEmail && (!user || channelAllowed(user, preferences, category, 'email'));
        if (!inAppAllowed && !emailAllowed) {
          skippedByPreferences += 1;
          continue;
        }

        const recipientLanguage = normalizeLanguage(
          target.parent?.preferred_language ||
          target.teacher?.teacher_settings?.language ||
          target.preferred_language ||
          target.language
        );
        const templateData = emailAllowed
          ? makeTemplateData(eventKey, data, recipientLanguage, safeLink)
          : null;
        const notificationTitle = String(data.title || eventKey).slice(0, 200);
        const notificationContent = String(data.content || data.summary || data.title || eventKey).slice(0, 500);
        const itemDedupeKey = dedupeKey === undefined || dedupeKey === null
          ? null
          : String(dedupeKey).slice(0, 255);
        let createdNotificationId = null;
        let createdInApp = false;
        let createdOutbox = false;

        try {
          await db.$transaction(async (tx) => {
            if (inAppAllowed) {
              const existingNotification = itemDedupeKey
                ? await tx.notification.findFirst({ where: { user_id: user.user_id, dedupe_key: itemDedupeKey } })
                : null;
              if (!existingNotification) {
                const notification = await tx.notification.create({
                  data: {
                    user_id: user.user_id,
                    type: buildNotificationType(eventKey),
                    title: notificationTitle,
                    content: notificationContent,
                    is_read: false,
                    is_sent: false,
                    event_key: eventKey.slice(0, 100),
                    urgency: level,
                    expires_at: expiresAt,
                    link_url: safeLink,
                    dedupe_key: itemDedupeKey,
                    metadata: safeMetadata(data, actorId),
                  },
                  select: { notification_id: true },
                });
                createdNotificationId = notification.notification_id;
                createdInApp = true;
              } else {
                createdNotificationId = existingNotification.notification_id;
              }
            }

            if (emailAllowed) {
              const existingOutbox = itemDedupeKey
                ? await tx.notificationEmailOutbox.findFirst({
                    where: { recipient_key: key, dedupe_key: itemDedupeKey },
                    select: { outbox_id: true },
                  })
                : null;
              if (!existingOutbox) {
                const emailAddress = normalizedEmail(target.email);
                const emailError = !validEmail(emailAddress)
                  ? 'Recipient email address is missing or invalid.'
                  : templateData.error || (!safeLink ? 'A valid frontend link is required for notification email.' : null);
                const renderedData = templateData.error
                  ? { subject: String(data.subject || notificationTitle), summary: '' }
                  : templateData;
                await tx.notificationEmailOutbox.create({
                  data: {
                    notification_id: createdNotificationId,
                    recipient_user_id: user?.user_id || null,
                    recipient_key: key,
                    recipient_email: emailAddress,
                    recipient_name: normalizedName(target),
                    event_key: eventKey.slice(0, 100),
                    dedupe_key: itemDedupeKey,
                    template_key: `notification.${recipientLanguage}`,
                    template_data: {
                      ...renderedData,
                      translationReviewRequired: recipientLanguage === 'am',
                    },
                    language: recipientLanguage,
                    urgency: level,
                    status: emailError ? 'FAILED' : 'PENDING',
                    last_error: emailError,
                  },
                });
                createdOutbox = !emailError;
              }
            }
          });
        } catch (error) {
          if (error?.code === 'P2002' && itemDedupeKey) continue;
          logError('Notification recipient persistence failed', error);
          continue;
        }

        if (createdInApp) {
          inAppCreated += 1;
          emitTo.push(user.user_id);
        }
        if (createdOutbox) emailQueued += 1;
        if (autoProcess && (createdInApp || createdOutbox)) {
          deliveredRecipients.add(key);
          setImmediate(() => {
            processOutbox().catch((error) => logError('Notification outbox background run failed', error));
          });
        } else if (createdInApp || createdOutbox) {
          deliveredRecipients.add(key);
        }
      }

      if (io) {
        for (const userId of new Set(emitTo)) {
          io.to(`user_${userId}`).emit('new_notification');
        }
      }

      return {
        delivered: deliveredRecipients.size,
        inAppCreated,
        emailQueued,
        skippedByPreferences,
      };
    } catch (error) {
      logError('Notification dispatch failed safely', error);
      return { delivered: 0, reason: 'dispatch_failed' };
    }
  }

  async function processOutbox() {
    if (workerRunning) return { processed: 0, alreadyRunning: true };
    workerRunning = true;
    let processed = 0;
    const currentTime = now();
    const staleBefore = new Date(currentTime.getTime() - PROCESSING_STALE_MS);

    try {
      const jobs = await db.notificationEmailOutbox.findMany({
        where: {
          OR: [
            { status: 'PENDING' },
            { status: 'RETRY', OR: [{ next_retry_at: null }, { next_retry_at: { lte: currentTime } }] },
            { status: 'PROCESSING', updated_at: { lte: staleBefore } },
          ],
        },
        orderBy: { created_at: 'asc' },
        take: OUTBOX_BATCH_SIZE,
      });

      for (const job of jobs) {
        const claimWhere = { outbox_id: job.outbox_id, status: job.status, attempts: job.attempts };
        if (job.status === 'PROCESSING') claimWhere.updated_at = job.updated_at;
        const claimed = await db.notificationEmailOutbox.updateMany({
          where: claimWhere,
          data: { status: 'PROCESSING' },
        });
        if (!claimed.count) continue;
        processed += 1;

        const address = normalizedEmail(job.recipient_email);
        try {
          if (!validEmail(address)) throw new Error('Recipient email address is missing or invalid.');
          if (job.template_data?.error) throw new Error(String(job.template_data.error));
          if (!job.template_data?.linkUrl) throw new Error('A valid frontend link is required for notification email.');
          const rendered = renderNotificationEmail({
            event: job.event_key,
            urgency: job.urgency,
            recipientName: job.recipient_name,
            language: normalizeLanguage(job.language),
            templateData: job.template_data,
          });
          await emailSender.sendNotificationEmail({
            to: address,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
          });
          await db.notificationEmailOutbox.update({
            where: { outbox_id: job.outbox_id },
            data: {
              status: 'SENT',
              attempts: job.attempts + 1,
              last_error: null,
              next_retry_at: null,
              sent_at: now(),
            },
          });
        } catch (error) {
          const attempts = job.attempts + 1;
          const permanent = /missing or invalid|valid frontend link|required for sensitive/i.test(error.message) || attempts >= MAX_EMAIL_ATTEMPTS;
          const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
          await db.notificationEmailOutbox.update({
            where: { outbox_id: job.outbox_id },
            data: {
              status: permanent ? 'FAILED' : 'RETRY',
              attempts,
              last_error: safeMailError(error),
              next_retry_at: permanent ? null : new Date(now().getTime() + delay),
            },
          });
          logError('Notification email delivery attempt failed', new Error(safeMailError(error)));
        }
      }
      return { processed };
    } catch (error) {
      logError('Notification outbox read failed', error);
      return { processed, reason: 'outbox_read_failed' };
    } finally {
      workerRunning = false;
    }
  }

  function startOutboxWorker() {
    if (worker) return worker;
    worker = setInterval(() => {
      processOutbox().catch((error) => logError('Notification outbox worker failed', error));
    }, OUTBOX_POLL_INTERVAL_MS);
    worker.unref?.();
    processOutbox().catch((error) => logError('Notification outbox startup pass failed', error));
    return worker;
  }

  function stopOutboxWorker() {
    if (!worker) return;
    clearInterval(worker);
    worker = null;
  }

  async function getFailedEmails({ take = 100 } = {}) {
    return db.notificationEmailOutbox.findMany({
      where: { status: 'FAILED' },
      orderBy: { updated_at: 'desc' },
      take: Math.max(1, Math.min(Number(take) || 100, 500)),
      select: {
        outbox_id: true,
        recipient_user_id: true,
        recipient_email: true,
        recipient_name: true,
        event_key: true,
        status: true,
        attempts: true,
        last_error: true,
        next_retry_at: true,
        created_at: true,
        updated_at: true,
      },
    });
  }

  async function retryFailedEmail(outboxId) {
    const id = Number(outboxId);
    if (!Number.isSafeInteger(id) || id <= 0) return { retried: false, reason: 'invalid_id' };
    const result = await db.notificationEmailOutbox.updateMany({
      where: { outbox_id: id, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, last_error: null, next_retry_at: null },
    });
    if (result.count) {
      if (autoProcess) {
        setImmediate(() => {
          processOutbox().catch((error) => logError('Notification email manual retry failed', error));
        });
      }
    }
    return { retried: result.count > 0 };
  }

  return {
    dispatchNotification,
    processOutbox,
    startOutboxWorker,
    stopOutboxWorker,
    getFailedEmails,
    retryFailedEmail,
    setSocketServer(socketServer) {
      io = socketServer;
    },
  };
}

const defaultService = createNotificationService();

module.exports = {
  ...defaultService,
  createNotificationService,
  escapeHtml,
  renderNotificationEmail,
  preferenceCategory,
  shouldEmail,
  normalizeLanguage,
  MAX_EMAIL_ATTEMPTS,
};
