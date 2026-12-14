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

const SQL_FILES = ['transport-schema.sql', 'ptsa-meeting-mode.sql'];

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

applySqlScripts().finally(() => {
  require('./server');
});
