const dns = require('dns').promises;
const { logError } = require('./safeLog');

const cache = new Map(); // domain -> { ok: boolean, expires: number }
const CACHE_MS = 10 * 60 * 1000;
const DNS_TIMEOUT_MS = 3000;
const DOMAIN_REJECT_MESSAGE = "This email's domain cannot receive mail. Please check the address.";

const DEFINITIVE_NEGATIVE_CODES = new Set([
  'ENOTFOUND',
  'ENODATA',
  'NXDOMAIN',
  'REFUSED',
]);

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('DNS lookup timed out');
      err.code = 'ETIMEDOUT';
      reject(err);
    }, timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Checks whether an email address's domain has MX (or fallback A/AAAA) DNS records.
 * - Uses a 10-minute cache for definitive answers.
 * - Uses a 3-second DNS timeout; timeouts and transient DNS errors fall back to true
 *   so a slow/unresponsive DNS server never stalls or breaks valid requests.
 */
async function domainCanReceiveMail(email, {
  resolver = dns,
  timeoutMs = DNS_TIMEOUT_MS,
  now = () => Date.now(),
  useCache = true,
} = {}) {
  const parts = String(email || '').trim().split('@');
  const domain = parts.length === 2 ? parts[1].toLowerCase() : '';
  if (!domain) return false;

  if (useCache) {
    const cached = cache.get(domain);
    if (cached && cached.expires > now()) return cached.ok;
  }

  let ok = false;
  let inconclusive = false;

  try {
    const mx = await withTimeout(resolver.resolveMx(domain), timeoutMs);
    ok = Array.isArray(mx) && mx.length > 0;
  } catch (mxError) {
    if (mxError?.code === 'ETIMEDOUT' || mxError?.code === 'EAI_AGAIN' || mxError?.code === 'SERVFAIL') {
      inconclusive = true;
    } else if (!DEFINITIVE_NEGATIVE_CODES.has(mxError?.code)) {
      inconclusive = true;
    }

    if (!inconclusive) {
      try {
        const addrs = await withTimeout(resolver.resolve(domain), timeoutMs);
        ok = Array.isArray(addrs) && addrs.length > 0;
      } catch (aError) {
        if (
          aError?.code === 'ETIMEDOUT' ||
          aError?.code === 'EAI_AGAIN' ||
          aError?.code === 'SERVFAIL' ||
          !DEFINITIVE_NEGATIVE_CODES.has(aError?.code)
        ) {
          inconclusive = true;
        } else {
          ok = false;
        }
      }
    }
  }

  if (inconclusive) {
    logError(`DNS lookup inconclusive for domain "${domain}"; falling back to format check`, new Error('DNS timeout or transient error'));
    return true;
  }

  if (useCache) {
    cache.set(domain, { ok, expires: now() + CACHE_MS });
  }
  return ok;
}

function clearDomainCache() {
  cache.clear();
}

module.exports = {
  DOMAIN_REJECT_MESSAGE,
  CACHE_MS,
  DNS_TIMEOUT_MS,
  domainCanReceiveMail,
  clearDomainCache,
};
