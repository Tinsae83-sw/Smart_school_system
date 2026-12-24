const { ALLOWED_KEYS, getSettings, setSetting } = require('../utils/systemSettings');
const { writeAuditLog } = require('../utils/auditLog');
const prisma = require('../config/prisma');

async function getPublicStatus(req, res) {
  try {
    const settings = await getSettings();
    res.json({
      settings,
      gateways: {
        email: {
          configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
          enabled: settings.email_gateway_status.enabled,
        },
        sms: {
          configured: false,
          enabled: false,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to load system settings.' });
  }
}

async function updateSetting(req, res) {
  const key = String(req.params.key || '');
  if (!ALLOWED_KEYS.includes(key)) return res.status(400).json({ error: 'Unknown setting key.' });
  try {
    const value = await prisma.$transaction(async (tx) => {
      const actorId = req.user.user_id;
      await setSetting(key, req.body, actorId, tx);
      await writeAuditLog({
        client: tx,
        req,
        action: 'SYSTEM_SETTING_UPDATED',
        targetType: 'SystemSetting',
        targetId: key,
        details: { key },
      });
      return req.body;
    });
    res.json({ key, value });
  } catch (error) {
    res.status(error instanceof TypeError ? 400 : 500).json({ error: error instanceof TypeError ? error.message : 'Unable to update setting.' });
  }
}

module.exports = { getPublicStatus, updateSetting };
