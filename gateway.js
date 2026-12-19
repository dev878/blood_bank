/**
 * BloodBridge API Gateway + Process Manager
 *
 * Hardened reverse proxy using Node's built-in http module:
 * - Strict CORS allowlist (no wildcard origin reflection)
 * - Strips external x-internal-secret headers before forwarding
 * - Ephemeral cryptographically random INTERNAL_SECRET propagated to child services
 * - Rate limiting on /api/auth/login & /api/auth/register
 * - Security response headers, request timeout, and graceful child shutdown
 */

const crypto = require('crypto');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const GATEWAY_PORT = process.env.PORT || 10000;
const UPSTREAM_TIMEOUT_MS = 15000;
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

const DEFAULT_ALLOWED_ORIGINS = [
  'https://blood-bank-frontend-chi.vercel.app',
  'https://blood-bank-frontend-dev878s-projects.vercel.app',
];
const DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
];

const ROUTES = [
  { prefix: '/api/auth',          port: 3001 },
  { prefix: '/api/donors',        port: 3001 },
  { prefix: '/api/inventory',     port: 3002 },
  { prefix: '/api/donations',     port: 3002 },
  { prefix: '/api/hospitals',     port: 3003 },
  { prefix: '/api/requests',      port: 3003 },
  { prefix: '/api/notifications', port: 3004 },
];

const SERVICES = [
  { name: 'donor-service',        dir: 'services/donor-service',        port: 3001 },
  { name: 'inventory-service',    dir: 'services/inventory-service',    port: 3002 },
  { name: 'request-service',      dir: 'services/request-service',      port: 3003 },
  { name: 'notification-service', dir: 'services/notification-service', port: 3004 },
];

function resolveRoute(requestUrl) {
  if (typeof requestUrl !== 'string') return null;
  const pathname = requestUrl.split('?')[0];
  return ROUTES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)) || null;
}

function getAllowedOrigins() {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origins = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of DEV_ALLOWED_ORIGINS) origins.add(devOrigin);
  }
  return origins;
}

function isOriginAllowed(origin) {
  if (!origin || typeof origin !== 'string') return false;
  if (getAllowedOrigins().has(origin)) return true;
  // Allow Vercel preview deployments of blood-bank-frontend
  return /^https:\/\/blood-bank-frontend-[a-z0-9-]+-dev878s-projects\.vercel\.app$/.test(origin);
}

function applySecurityHeaders(res, origin) {
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
}

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30 } = {}) {
  const hits = new Map();

  return function checkRateLimit(key) {
    const now = Date.now();
    const record = hits.get(key);
    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: max - 1 };
    }
    record.count += 1;
    if (record.count > max) {
      return { allowed: false, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
    }
    return { allowed: true, remaining: max - record.count };
  };
}

function sanitizeProxyHeaders(rawHeaders) {
  const cleaned = { ...rawHeaders };
  delete cleaned['x-internal-secret'];
  delete cleaned.host;
  return cleaned;
}

function startGateway() {
  const sharedInternalSecret =
    (process.env.INTERNAL_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

  const children = SERVICES.map(({ name, dir, port }) => {
    const cwd = path.resolve(__dirname, dir);
    const { PORT: _removed, ...envWithoutPort } = process.env;
    const env = {
      ...envWithoutPort,
      DONOR_SERVICE_PORT: '3001',
      INVENTORY_SERVICE_PORT: '3002',
      REQUEST_SERVICE_PORT: '3003',
      NOTIFICATION_SERVICE_PORT: '3004',
      INTERNAL_SECRET: sharedInternalSecret,
      NODE_ENV: process.env.NODE_ENV || 'production',
    };

    const child = spawn('node', ['src/index.js'], { cwd, env, stdio: 'inherit' });
    child.on('error', (err) => console.error(`[${name}] spawn error:`, err.message));
    child.on('exit', (code, signal) => {
      if (code !== 0 && signal !== 'SIGTERM') {
        console.error(`[${name}] exited — code=${code} signal=${signal}`);
      }
    });
    console.log(`[gateway] ✓ Spawned ${name} → localhost:${port}`);
    return child;
  });

  const checkAuthRate = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });

  const server = http.createServer((clientReq, clientRes) => {
    const origin = clientReq.headers.origin;
    applySecurityHeaders(clientRes, origin);

    if (clientReq.method === 'OPTIONS') {
      if (origin && !isOriginAllowed(origin)) {
        clientRes.writeHead(403, { 'Content-Type': 'application/json' });
        clientRes.end(JSON.stringify({ error: 'Origin not allowed by CORS' }));
        return;
      }
      clientRes.writeHead(204);
      clientRes.end();
      return;
    }

    const pathname = (clientReq.url || '').split('?')[0];

    if (pathname === '/health') {
      clientRes.writeHead(200, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({
        status: 'ok',
        service: 'api-gateway',
        timestamp: new Date().toISOString(),
      }));
      return;
    }

    if (pathname === '/api/auth/login' || pathname === '/api/auth/register') {
      const forwardedFor = clientReq.headers['x-forwarded-for'];
      const clientIp = typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0].trim()
        : (clientReq.socket.remoteAddress || 'unknown');
      const rateResult = checkAuthRate(`${clientIp}:${pathname}`);
      if (!rateResult.allowed) {
        clientRes.setHeader('Retry-After', String(rateResult.retryAfterSec));
        clientRes.writeHead(429, { 'Content-Type': 'application/json' });
        clientRes.end(JSON.stringify({ error: 'Too many authentication attempts. Try again later.' }));
        return;
      }
    }

    const contentLength = Number(clientReq.headers['content-length'] || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      clientRes.writeHead(413, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({ error: 'Payload too large' }));
      return;
    }

    const route = resolveRoute(clientReq.url);
    if (!route) {
      clientRes.writeHead(404, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({ error: 'No matching service for this path' }));
      return;
    }

    console.log(`[gateway] ${clientReq.method} ${pathname} → localhost:${route.port}`);

    const proxyOpts = {
      hostname: 'localhost',
      port: route.port,
      path: clientReq.url,
      method: clientReq.method,
      headers: sanitizeProxyHeaders(clientReq.headers),
      timeout: UPSTREAM_TIMEOUT_MS,
    };

    const proxyReq = http.request(proxyOpts, (proxyRes) => {
      const respHeaders = { ...proxyRes.headers };
      delete respHeaders['access-control-allow-origin'];
      delete respHeaders['x-powered-by'];
      clientRes.writeHead(proxyRes.statusCode, respHeaders);
      proxyRes.pipe(clientRes, { end: true });
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error('Upstream timeout'));
    });

    proxyReq.on('error', (err) => {
      console.error(`[gateway] Proxy error → localhost:${route.port}: ${err.message}`);
      if (!clientRes.headersSent) {
        clientRes.writeHead(502, { 'Content-Type': 'application/json' });
        clientRes.end(JSON.stringify({ error: 'Service unavailable' }));
      }
    });

    let bodyBytes = 0;
    clientReq.on('data', (chunk) => {
      bodyBytes += chunk.length;
      if (bodyBytes > MAX_BODY_BYTES) {
        clientReq.destroy();
        proxyReq.destroy();
        if (!clientRes.headersSent) {
          clientRes.writeHead(413, { 'Content-Type': 'application/json' });
          clientRes.end(JSON.stringify({ error: 'Payload too large' }));
        }
      }
    });

    clientReq.pipe(proxyReq, { end: true });
  });

  setTimeout(() => {
    server.listen(GATEWAY_PORT, () => {
      console.log(`[gateway] 🚀 API Gateway live on port ${GATEWAY_PORT}`);
    });
  }, 6000);

  function shutdown(signal) {
    console.log(`[gateway] Received ${signal}, shutting down...`);
    server.close(() => {
      children.forEach((child) => {
        if (!child.killed) child.kill('SIGTERM');
      });
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) {
  startGateway();
}

module.exports = {
  ROUTES,
  resolveRoute,
  isOriginAllowed,
  createRateLimiter,
  sanitizeProxyHeaders,
};
