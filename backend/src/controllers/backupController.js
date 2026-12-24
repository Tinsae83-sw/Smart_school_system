const { rateLimit } = require('express-rate-limit');
const {
  createBackup,
  provisionStatus,
  readManifest,
  restoreBackup,
} = require('../utils/backupRestore');
const { writeAuditLog } = require('../utils/auditLog');

const restoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many restore attempts. Try again later.' },
});

async function status(req, res) {
  try {
    const provision = await provisionStatus();
    const root = provision.provisioned ? provision.root : null;
    res.json({
      provisioned: provision.provisioned,
      reason: provision.reason || null,
      backups: root ? readManifest(root) : [],
    });
  } catch (error) {
    res.status(500).json({ error: 'Unable to inspect backup configuration.' });
  }
}

async function manual(req, res) {
  try {
    const entry = await createBackup('manual');
    await writeAuditLog({ req, action: 'BACKUP_CREATED', targetType: 'Backup', targetId: entry.id, details: { kind: entry.kind } });
    res.status(201).json(entry);
  } catch (error) {
    res.status(error.code === 'NOT_PROVISIONED' ? 503 : 500).json({ error: error.message, code: error.code });
  }
}

async function restore(req, res) {
  try {
    const result = await restoreBackup({
      id: req.params.id,
      password: req.body?.password,
      confirmation: req.body?.confirmation,
      req,
      io: req.app.get('io'),
    });
    res.json(result);
  } catch (error) {
    res.status(error.status || (error.code === 'NOT_PROVISIONED' ? 503 : 400)).json({ error: error.message, code: error.code });
  }
}

module.exports = { manual, restore, restoreLimiter, status };
