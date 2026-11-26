const nodemailer = require('nodemailer');

let transporter;

function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST || process.env.SMTP_URL);
}

function getTransporter() {
  if (transporter) return transporter;

  if (process.env.SMTP_URL) {
    transporter = nodemailer.createTransport(process.env.SMTP_URL);
  } else {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === 'true' || port === 465,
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

  await getTransporter().sendMail({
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
}

module.exports = {
  isEmailConfigured,
  sendPasswordResetEmail
};
