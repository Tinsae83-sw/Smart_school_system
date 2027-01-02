const nodemailer = require('nodemailer');

let transporter;

function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST || process.env.SMTP_URL);
}

/**
 * Ensures the mail server did not reject any recipient address.
 * Throws an error with code 'EMAIL_REJECTED' when info.rejected is non-empty.
 */
function assertMailAccepted(info) {
  const rejected = Array.isArray(info?.rejected) ? info.rejected : [];
  if (rejected.length > 0) {
    const error = new Error(`Mail server rejected recipient address: ${rejected.join(', ')}`);
    error.code = 'EMAIL_REJECTED';
    error.rejected = rejected;
    throw error;
  }
  return info;
}

function getTransporter() {
  if (transporter) return transporter;

  if (process.env.SMTP_URL) {
    transporter = nodemailer.createTransport(process.env.SMTP_URL, {
      connectionTimeout: 20000,
      greetingTimeout: 20000,
      socketTimeout: 60000
    });
  } else {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === 'true' || port === 465,
      connectionTimeout: 20000,
      greetingTimeout: 20000,
      socketTimeout: 60000,
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        : undefined
    });
  }

  return transporter;
}

async function sendPasswordResetEmail(email, resetUrl) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }

  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: 'Reset your Smart School Connect password',
    text: `Reset your password using the link below. This link expires in 30 minutes.\n\n${resetUrl}\n\nIf you did not request this reset, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Reset your password</h2>
        <p>We received a request to reset your Smart School Connect password.</p>
        <p>This link expires in 30 minutes.</p>
        <p><a href="${resetUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Reset password</a></p>
        <p>If you did not request this reset, you can ignore this email.</p>
      </div>
    `
  });
  return assertMailAccepted(info);
}

function getFrontendBaseUrl() {
  const configuredUrl = (process.env.FRONTEND_URL || '').split(',')[0].trim();
  return configuredUrl || process.env.APP_URL || 'http://localhost:3000';
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendTemporaryPasswordEmail(email, temporaryPassword, expiresAt) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }

  const loginUrl = new URL('/login', getFrontendBaseUrl()).toString();
  const expiryText = expiresAt
    ? `This temporary password expires on ${expiresAt.toUTCString()}.`
    : 'This temporary password expires soon.';

  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: 'Your temporary Smart School Connect password',
    text: `Your temporary password is: ${temporaryPassword}\n\n${expiryText}\n\nSign in at ${loginUrl} and you will be asked to choose a new password.\n\nIf you did not request this password reset, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Your temporary password</h2>
        <p>We received a request to reset your Smart School Connect password.</p>
        <p>Sign in with this temporary password:</p>
        <p><strong style="font-size:18px;letter-spacing:1px">${temporaryPassword}</strong></p>
        <p>${expiryText}</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
        <p>You will be required to choose a new password after signing in.</p>
        <p>If you did not request this password reset, you can ignore this email.</p>
      </div>
    `
  });
  return assertMailAccepted(info);
}

async function sendCredentialsEmail(email, fullName, password, role, employeeId = null, expiresAt = null) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }

  const loginUrl = new URL('/login', getFrontendBaseUrl()).toString();
  const roleLabel = String(role || 'STAFF').replace(/_/g, ' ');
  const expiryText = expiresAt
    ? `Temporary password expires on ${expiresAt.toUTCString()}.`
    : 'Change the temporary password after signing in.';
  const idLineText = employeeId ? `Employee ID: ${employeeId}\n` : '';
  const idRowHtml = employeeId
    ? `<tr><td style="padding:4px 16px 4px 0;color:#64748B">Employee ID</td><td><strong>${escapeHtml(employeeId)}</strong></td></tr>`
    : '';
  const safeName = escapeHtml(fullName);
  const safeRole = escapeHtml(roleLabel);
  const safeEmail = escapeHtml(email);
  const safePassword = escapeHtml(password);

  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: 'Your Smart School Connect account credentials',
    text: `Hello ${fullName},\n\nAn account has been created for you on Smart School Connect.\n\nRole: ${roleLabel}\n${idLineText}Username (Email): ${email}\nTemporary password: ${password}\n${expiryText}\n\nSign in at ${loginUrl} and change your password on first login.\n\nIf you did not expect this account, please contact your school administrator.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Your account credentials</h2>
        <p>Hello ${safeName},</p>
        <p>An account has been created for you on Smart School Connect.</p>
        <table style="border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Role</td><td><strong>${safeRole}</strong></td></tr>
          ${idRowHtml}
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Username (Email)</td><td><strong>${safeEmail}</strong></td></tr>
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Temporary password</td><td><strong style="font-size:16px;letter-spacing:1px">${safePassword}</strong></td></tr>
        </table>
        <p>${escapeHtml(expiryText)}</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
        <p>Please change your password after signing in. If you did not expect this account, contact your school administrator.</p>
      </div>
    `
  });
  return assertMailAccepted(info);
}

function formatAssignedClassText(assignedClass) {
  if (!assignedClass || !assignedClass.class_name) return null;
  const parts = [assignedClass.class_name];
  if (assignedClass.grade_level) parts.push(`Grade ${assignedClass.grade_level}`);
  if (assignedClass.stream) parts.push(assignedClass.stream);
  return parts.join(' — ');
}

async function sendAdmissionApprovedEmail(email, fullName, role, assignedClass = null) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }
  const loginUrl = new URL('/login', getFrontendBaseUrl()).toString();
  const roleLabel = String(role || '').replace(/_/g, ' ');
  const safeName = escapeHtml(fullName);
  const safeRole = escapeHtml(roleLabel);
  const classSummary = formatAssignedClassText(assignedClass);
  const classText = classSummary
    ? `Assigned class: ${classSummary}.`
    : 'No class has been assigned yet. The Registrar will assign a class soon and send a follow-up email.';
  const classHtml = classSummary
    ? `<p><strong>Assigned class:</strong> ${escapeHtml(classSummary)}</p>`
    : '<p><strong>Class assignment:</strong> Not assigned yet. The Registrar will assign a class soon and notify you by email.</p>';

  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: 'Your Smart School Connect registration is approved',
    text: `Hello ${fullName},\n\nYour ${roleLabel} registration has been approved.\n${classText}\n\nYou can now log in at ${loginUrl}.\n\nIf you have forgotten or not received your temporary password, use Forgot password or contact the registrar.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Registration approved</h2>
        <p>Hello ${safeName},</p>
        <p>Your <strong>${safeRole}</strong> registration has been approved.</p>
        ${classHtml}
        <p>You can now log in to Smart School Connect.</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Log in</a></p>
      </div>
    `
  });
  return assertMailAccepted(info);
}

async function sendClassAssignedEmail(email, fullName, role, assignedClass) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }
  const loginUrl = new URL('/login', getFrontendBaseUrl()).toString();
  const safeName = escapeHtml(fullName);
  const classSummary = formatAssignedClassText(assignedClass) || 'Updated class';
  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: `Class assignment update: ${classSummary}`,
    text: `Hello ${fullName},\n\nA class has been assigned (${role}): ${classSummary}.\n\nSign in at ${loginUrl} to view your schedule.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Class assigned</h2>
        <p>Hello ${safeName},</p>
        <p><strong>Assigned class:</strong> ${escapeHtml(classSummary)}</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
      </div>
    `
  });
  return assertMailAccepted(info);
}

async function sendAdmissionStatusEmail(email, fullName, status, reason, applicationNumber) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }
  const loginUrl = new URL('/login', getFrontendBaseUrl()).toString();
  const safeName = escapeHtml(fullName);
  const safeStatus = escapeHtml(status);
  const safeReason = escapeHtml(reason || '');
  const safeApplicationNumber = escapeHtml(applicationNumber || '');
  const subject = status === 'INCOMPLETE'
    ? `Action required for admission ${applicationNumber}`
    : `Admission ${applicationNumber} update`;

  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject,
    text: `Hello ${fullName},\n\nAdmission ${applicationNumber}: ${status}.\n\n${reason || 'Please contact the Registrar for more information.'}\n\nSign in at ${loginUrl} for the application page.\n`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>Admission update</h2>
        <p>Hello ${safeName},</p>
        <p><strong>Application ${safeApplicationNumber}</strong> is <strong>${safeStatus}</strong>.</p>
        <p>${safeReason || 'Please contact the Registrar for more information.'}</p>
        <p><a href="${loginUrl}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
      </div>
    `,
  });
  return assertMailAccepted(info);
}

async function sendMeetingInvitationEmail(email, details) {
  if (!isEmailConfigured()) {
    throw new Error('SMTP is not configured');
  }

  const { title, date, time, location, meetingType, meetingLink, description } = details;
  const isOnline = meetingType === 'ONLINE';
  const placeText = isOnline
    ? `Join online: ${meetingLink}`
    : `Location: ${location || 'Main Hall'}`;
  const joinRowHtml = isOnline
    ? `<tr><td style="padding:4px 16px 4px 0;color:#64748B">Join link</td><td><a href="${meetingLink}">${meetingLink}</a></td></tr>`
    : `<tr><td style="padding:4px 16px 4px 0;color:#64748B">Location</td><td><strong>${location || 'Main Hall'}</strong></td></tr>`;

  return getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: `PTSA meeting invitation: ${title}`,
    text: `You are invited to a PTSA meeting.\n\nTitle: ${title}\nDate: ${date}\nTime: ${time}\n${placeText}\n${description ? `\nDetails: ${description}\n` : ''}\nThank you.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#16233E;line-height:1.6">
        <h2>PTSA meeting invitation</h2>
        <p>You are invited to a PTSA meeting.</p>
        <table style="border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Title</td><td><strong>${title}</strong></td></tr>
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Date</td><td><strong>${date}</strong></td></tr>
          <tr><td style="padding:4px 16px 4px 0;color:#64748B">Time</td><td><strong>${time}</strong></td></tr>
          ${joinRowHtml}
        </table>
        ${description ? `<p>${description}</p>` : ''}
        ${isOnline ? `<p><a href="${meetingLink}" style="display:inline-block;background:#F4B942;color:#16233E;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Join the meeting</a></p>` : ''}
        <p>Thank you.</p>
      </div>
    `
  });
}

async function sendOtpEmail(email, otp, expiresAt) {
  if (!isEmailConfigured()) throw new Error('SMTP is not configured');
  return getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to: email,
    subject: 'Your Smart School Connect login code',
    text: `Your login code is ${otp}. It expires at ${expiresAt.toUTCString()}.`,
  });
}

async function sendNotificationEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) throw new Error('SMTP is not configured');
  if (!to || !subject || !text || !html) {
    throw new Error('Notification email is missing a required field');
  }
  return getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@smartschool.local',
    to,
    subject,
    text,
    html,
  });
}

module.exports = {
  isEmailConfigured,
  assertMailAccepted,
  sendPasswordResetEmail,
  sendTemporaryPasswordEmail,
  sendOtpEmail,
  sendCredentialsEmail,
  sendAdmissionApprovedEmail,
  sendClassAssignedEmail,
  sendAdmissionStatusEmail,
  sendMeetingInvitationEmail,
  sendNotificationEmail,
};
