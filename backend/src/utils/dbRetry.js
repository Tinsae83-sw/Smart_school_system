/**
 * Retry helper for transient database/connection failures.
 *
 * Neon serverless Postgres auto-suspends when idle; the first queries after a
 * cold start can fail with auth timeouts or dropped sockets. These helpers
 * detect those specific failures and retry with backoff. Permanent errors
 * (constraint violations, not-found, etc.) are never retried.
 */

const TRANSIENT_CODES = new Set([
  'P1001', // can't reach database server
  'P1002', // database timeout
  'P1008', // operations timed out
  'P1017', // server closed the connection
  'P2024', // timed out fetching connection from pool
  '08P01', // postgres: authentication timed out / protocol violation
  '57P01', // postgres: admin shutdown
  '57P02', // postgres: crash shutdown
  '57P03', // postgres: cannot connect now
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED'
]);

const TRANSIENT_MESSAGE = /connection terminated|server has closed the connection|authentication timed out|socket disconnected|can'?t reach database|timed out fetching|econnreset|etimedout|econnrefused/i;

function isTransientDbError(err) {
  if (!err || typeof err !== 'object') return false;

  const codes = [
    err.code,
    err.cause?.code,
    err.cause?.originalCode,
    err.meta?.driverAdapterError?.cause?.code
  ].filter(Boolean).map(String);

  if (codes.some((code) => TRANSIENT_CODES.has(code))) return true;
  return TRANSIENT_MESSAGE.test(String(err.message || ''));
}

/**
 * @param {() => Promise<T>} fn
 * @param {{ retries?: number, delayMs?: number }} options
 * @returns {Promise<T>}
 */
async function withDbRetry(fn, { retries = 2, delayMs = 2000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isTransientDbError(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
    }
  }
}

module.exports = { isTransientDbError, withDbRetry };
