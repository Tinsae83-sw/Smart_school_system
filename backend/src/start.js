/**
 * Start the API.
 *
 * The database changes below must never stop the API from starting.
 * If a script fails we log the reason and start the server anyway.
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

// Keep additive SQL migrations ordered after the base Prisma schema exists.
const SQL_FILES = [
  'transport-schema.sql',
  'ptsa-meeting-mode.sql',
  'role-permissions-schema.sql',
  'notification-outbox.sql',
  'registration-emergency-contact.sql',
  'student-number-deferred.sql',
  'student-enrollment-history.sql',
  'student-transfers.sql',
  'transcript-snapshot.sql',
  'staff-role-handover.sql',
  'student-promotion.sql',
];

async function runFile(fileName, useSsl) {
  const filePath = path.join(__dirname, '..', 'prisma', fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined
  });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

async function applySqlScripts() {
  if (!process.env.DATABASE_URL) {
    console.warn('[start] DATABASE_URL is not set. Skip the SQL scripts.');
    return;
  }

  for (const fileName of SQL_FILES) {
    try {
      try {
        await runFile(fileName, false);
      } catch (firstError) {
        // A hosted database often needs SSL. Try again with SSL before we give up.
        await runFile(fileName, true);
      }
      console.log(`[start] Applied prisma/${fileName}`);
    } catch (error) {
      console.error(`[start] Could not apply prisma/${fileName}: ${error.message}`);
    }
  }
}

async function seedPermissions() {
  try {
    const prisma = require('./config/prisma');
    const { DEFAULT_ROLE_PERMISSIONS, listAdminEditedRoles } = require('./utils/permissions');
    // Never give back a permission that an administrator removed.
    const editedRoles = await listAdminEditedRoles(prisma);
    let count = 0;
    for (const [role, permissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      if (editedRoles.includes(role)) continue;
      try {
        const result = await prisma.rolePermission.createMany({
          data: permissions.map((permission) => ({ role, permission })),
          skipDuplicates: true,
        });
        count += result.count;
      } catch (error) {
        console.error(`[start] Could not seed permissions for ${role}: ${error.message}`);
      }
    }
    console.log(`[start] Seeded ${count} role permission grants.`);
  } catch (error) {
    console.error(`[start] Could not seed role permissions: ${error.message}`);
  }
}

applySqlScripts()
  .then(seedPermissions)
  .finally(() => {
    require('./server');
  });
