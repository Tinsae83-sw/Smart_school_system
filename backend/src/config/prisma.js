const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

// Load environment variables
require("dotenv").config();

// Create PostgreSQL connection pool optimised for Neon serverless.
// Neon has a cold-start latency of 3-7 s; all timeouts must be larger than that.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,                        // Neon free tier: keep connections low to avoid exhaustion
  min: 0,                         // Allow pool to drain when idle (Neon scales to zero)
  idleTimeoutMillis: 30000,       // Keep pooled connections alive longer between bursts
  connectionTimeoutMillis: 60000, // Up to 60 s to establish a connection (covers cold start)
  statement_timeout: 60000,       // 60 s per statement – cold start + query must fit here
  query_timeout: 60000,           // 60 s pool-level query timeout
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

pool.on('error', (err) => {
  console.error('⚠️ Unexpected PostgreSQL pool error:', err.message);
});

// Create adapter with pool
const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
  // Query events are emitted programmatically only (consumed by the slow-query
  // handler below) so SQL parameters — which can contain password hashes and
  // other sensitive values — are never written to stdout by Prisma itself.
  // Prisma 'error' events are intentionally NOT sent to stdout: they dump full
  // unsanitized error objects. Callers log failures through utils/safeLog instead.
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'stdout', level: 'warn' }
  ],
  errorFormat: 'minimal',
});

// Don't auto-connect - let the application handle connection when needed
// Prisma will connect lazily on first query

// Handle disconnection errors
prisma.$on('query', (e) => {
  // Only the SQL shape is logged — `e.params` (which can contain password
  // hashes and other sensitive values) is deliberately never printed.
  if (e.duration > 3000) {
    const query = String(e.query || '').replace(/\s+/g, ' ').slice(0, 300);
    console.log(`⚠️ Slow query: ${query}… took ${Math.round(e.duration)}ms`);
  }
});

// Neon serverless can drop pooled connections when its compute suspends or the
// pooler recycles. Retry once on transient connection errors so a single dropped
// connection doesn't fail the whole request.
const TRANSIENT_ERROR = /Connection terminated|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EPIPE|P1001|P1017|P2024|Connection refused|timeout exceeded/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    const msg = `${err?.message || ''} ${err?.code || ''}`;
    if (TRANSIENT_ERROR.test(msg)) {
      await sleep(750);
      return await fn();
    }
    throw err;
  }
}

function wrapDelegate(delegate) {
  return new Proxy(delegate, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value === 'function') {
        return (...args) => withRetry(() => value.apply(target, args));
      }
      return value;
    },
  });
}

// Wrapped calls return ordinary promises, so `$transaction([a, b])` is rejected
// after the queries have already started. Use `$transaction(async (tx) => …)`.
const resilientPrisma = new Proxy(prisma, {
  get(target, prop) {
    const value = target[prop];
    if (typeof value === 'function') {
      // Top-level methods like $queryRaw, $connect, $transaction
      return (...args) => withRetry(() => value.apply(target, args));
    }
    if (value && typeof value === 'object') {
      return wrapDelegate(value);
    }
    return value;
  },
});

module.exports = resilientPrisma;
