const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const util = require('util');
const bcrypt = require('bcrypt');
const prisma = require('../config/prisma');
const { setMaintenanceMode } = require('./maintenanceMode');
const { logError } = require('./safeLog');

const execFileAsync = util.promisify(execFile);
let running = false;
let scheduledTimer = null;

function backupRoot() {
  if (process.env.NODE_ENV === 'production' && !process.env.BACKUP_DIR) {
    throw new Error('BACKUP_DIR must be configured in production.');
  }
  const root = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.resolve(__dirname, '../../backups');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  return root;
}

function manifestPath(root) {
  return path.join(root, 'backups.json');
}

function readManifest(root) {
  const file = manifestPath(root);
  if (!fs.existsSync(file)) return [];
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeManifest(root, manifest) {
  fs.writeFileSync(manifestPath(root), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
}

function externalAuditPath(root) {
  return path.join(root, 'restore-audit.log');
}

function appendExternalAudit(root, event) {
  fs.appendFileSync(
    externalAuditPath(root),
    `${JSON.stringify({ timestamp: new Date().toISOString(), ...event })}\n`,
    { mode: 0o600 }
  );
}

async function toolPath(name, overrideName) {
  const override = process.env[overrideName];
  if (override) {
    if (!fs.existsSync(override)) throw new Error(`${name} executable was not found.`);
    return override;
  }
  const executable = name;
  await execFileAsync(executable, ['--version'], { timeout: 10000 });
  return executable;
}

/**
 * Runs pg_dump or pg_restore. The error of a failed command contains its whole
 * command line, including the database password, so callers only get a plain
 * message. The details go to the log, which removes credentials.
 */
async function runTool(executable, args, options) {
  try {
    return await execFileAsync(executable, args, options);
  } catch (error) {
    logError('Backup tool failed', error);
    // No `cause`: it would carry the password along to every caller.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(`${path.parse(executable).name} failed. See the server log for details.`);
  }
}

async function provisionStatus() {
  try {
    const root = backupRoot();
    const dump = await toolPath('pg_dump', 'PG_DUMP_PATH');
    const restore = await toolPath('pg_restore', 'PG_RESTORE_PATH');
    return { provisioned: true, root, dump, restore };
  } catch (error) {
    return { provisioned: false, reason: error.message };
  }
}

function checksum(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function checksumMatches(file, expected) {
  return checksum(file) === expected;
}

async function createBackupInternal(kind = 'manual') {
  const status = await provisionStatus();
  if (!status.provisioned) {
    const error = new Error(status.reason);
    error.code = 'NOT_PROVISIONED';
    throw error;
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured.');
  const root = status.root;
  const id = `${kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const file = path.join(root, `${id}.dump`);
  await runTool(status.dump, [`--dbname=${process.env.DATABASE_URL}`, '--format=custom', `--file=${file}`], { timeout: 30 * 60 * 1000 });
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) throw new Error('Backup archive was not created.');
  await runTool(status.restore, ['--list', file], { timeout: 10 * 60 * 1000 });
  const sha256 = checksum(file);
  const manifest = readManifest(root);
  manifest.unshift({ id, kind, file, sha256, status: 'verified', created_at: new Date().toISOString(), size: fs.statSync(file).size });
  writeManifest(root, manifest);
  await enforceRetention(root, manifest);
  return manifest[0];
}

async function createBackup(kind = 'manual') {
  if (running) throw new Error('A backup or restore job is already running.');
  running = true;
  try {
    return await createBackupInternal(kind);
  } finally {
    running = false;
  }
}

async function enforceRetention(root, manifest) {
  const limit = Math.max(1, Number(process.env.BACKUP_RETENTION_COUNT || 10));
  const kept = manifest.slice(0, limit);
  for (const entry of manifest.slice(limit)) {
    if (entry.file && fs.existsSync(entry.file)) fs.unlinkSync(entry.file);
  }
  writeManifest(root, kept);
}

function findBackup(root, id) {
  return readManifest(root).find((entry) => entry.id === id);
}

async function restoreBackup({ id, password, confirmation, req, io }) {
  if (running) throw new Error('A backup or restore job is already running.');
  if (confirmation !== 'RESTORE') throw new Error('Typed confirmation must be RESTORE.');
  const admin = await prisma.user.findUnique({ where: { user_id: req.user.user_id }, select: { password_hash: true, role: true } });
  if (!admin || admin.role !== 'ADMIN' || !(await bcrypt.compare(password || '', admin.password_hash))) {
    const error = new Error('Administrator password is invalid.');
    error.status = 403;
    throw error;
  }
  const root = backupRoot();
  const entry = findBackup(root, id);
  if (!entry || !fs.existsSync(entry.file)) throw new Error('Backup archive not found.');
  const status = await provisionStatus();
  if (!status.provisioned) {
    const error = new Error(status.reason);
    error.code = 'NOT_PROVISIONED';
    throw error;
  }

  running = true;
  setMaintenanceMode(true);
  appendExternalAudit(root, { action: 'RESTORE_STARTED', actor_id: req.user.user_id, backup_id: id });
  let safety = null;
  try {
    if (checksum(entry.file) !== entry.sha256) throw new Error('Backup checksum verification failed.');
    await runTool(status.restore, ['--list', entry.file], { timeout: 10 * 60 * 1000 });

    safety = await createBackupInternal('pre-restore-safety');
    await runTool(status.restore, ['--clean', '--if-exists', '--no-owner', '--no-privileges', `--dbname=${process.env.DATABASE_URL}`, entry.file], { timeout: 60 * 60 * 1000 });
    await prisma.userSession.deleteMany({});
    io?.disconnectSockets(true);
    appendExternalAudit(root, { action: 'RESTORE_SUCCEEDED', actor_id: req.user.user_id, backup_id: id, safety_backup_id: safety.id });

    try {
      await prisma.auditLog.create({
        data: {
          user_id: req.user.user_id,
          action: 'RESTORE_SUCCEEDED',
          target_type: 'Backup',
          target_id: id,
          ip_address: req.ip || null,
          user_agent: req.get('user-agent') || null,
          details: { external_audit_copied: true, safety_backup_id: safety.id },
        },
      });
    } catch {
      appendExternalAudit(root, { action: 'RESTORE_AUDIT_COPY_FAILED', backup_id: id });
    }
    return { restored: true, safety_backup_id: safety.id };
  } catch (error) {
    appendExternalAudit(root, { action: 'RESTORE_FAILED', actor_id: req.user.user_id, backup_id: id, error: error.message });
    if (safety?.file) {
      try {
        await runTool(status.restore, ['--clean', '--if-exists', '--no-owner', '--no-privileges', `--dbname=${process.env.DATABASE_URL}`, safety.file], { timeout: 60 * 60 * 1000 });
        appendExternalAudit(root, { action: 'RESTORE_RECOVERY_SUCCEEDED', safety_backup_id: safety.id });
      } catch (recoveryError) {
        appendExternalAudit(root, { action: 'RESTORE_RECOVERY_FAILED', safety_backup_id: safety.id, error: recoveryError.message });
      }
    }
    throw error;
  } finally {
    running = false;
    setMaintenanceMode(false);
  }
}

function startScheduledBackups() {
  if (scheduledTimer) return scheduledTimer;
  const minutes = Number(process.env.BACKUP_SCHEDULE_MINUTES || 0);
  if (!Number.isInteger(minutes) || minutes <= 0) return null;
  scheduledTimer = setInterval(async () => {
    if (running) return;
    try {
      running = true;
      await createBackupInternal('scheduled');
    } catch (error) {
      try {
        appendExternalAudit(backupRoot(), { action: 'SCHEDULED_BACKUP_FAILED', error: error.message });
      } catch {
        // No private audit location is configured.
      }
    } finally {
      running = false;
    }
  }, minutes * 60 * 1000);
  if (typeof scheduledTimer.unref === 'function') scheduledTimer.unref();
  return scheduledTimer;
}

module.exports = {
  checksum,
  checksumMatches,
  backupRoot,
  createBackup,
  findBackup,
  provisionStatus,
  readManifest,
  restoreBackup,
  startScheduledBackups,
};
