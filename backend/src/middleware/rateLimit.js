/**
 * In-memory fixed-window rate limiter with automatic expired key eviction.
 */
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 30,
  maxTrackedKeys = 5000,
  message = 'Too many authentication attempts. Try again later.',
} = {}) {
  const hits = new Map();

  function evictExpired(now = Date.now()) {
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }

  function check(key, now = Date.now()) {
    if (hits.size >= maxTrackedKeys) {
      evictExpired(now);
    }

    const record = hits.get(key);
    if (!record || now >= record.resetAt) {
      if (hits.size >= maxTrackedKeys) {
        // Evict oldest key as bounded fallback if all active entries are non-expired
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: max - 1 };
    }

    record.count += 1;
    if (record.count > max) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
      };
    }

    return { allowed: true, remaining: max - record.count };
  }

  function middleware(req, res, next) {
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp =
      typeof forwardedFor === 'string' && forwardedFor.trim()
        ? forwardedFor.split(',')[0].trim()
        : req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${clientIp}:${req.baseUrl || ''}${req.path || ''}`;
    const result = check(key);

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      return res.status(429).json({ error: message });
    }
    return next();
  }

  middleware.check = check;
  middleware.evictExpired = evictExpired;
  middleware._store = hits;

  return middleware;
}

module.exports = { createRateLimiter };
