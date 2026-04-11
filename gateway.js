/**
 * BloodBridge API Gateway + Process Manager
 */

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');
const { spawn } = require('child_process');
const path = require('path');

const GATEWAY_PORT = process.env.PORT || 10000;

// ─── Service definitions ──────────────────────────────────────────────────────
const services = [
  { name: 'donor-service',        dir: 'services/donor-service',        port: 3001 },
  { name: 'inventory-service',    dir: 'services/inventory-service',    port: 3002 },
  { name: 'request-service',      dir: 'services/request-service',      port: 3003 },
  { name: 'notification-service', dir: 'services/notification-service', port: 3004 },
];

// ─── Spawn each microservice ──────────────────────────────────────────────────
services.forEach(({ name, dir, port }) => {
  const cwd = path.resolve(__dirname, dir);

  // Strip PORT so services don't accidentally use Render's public port
  const { PORT: _removed, ...envWithoutPort } = process.env;
  const env = {
    ...envWithoutPort,
    DONOR_SERVICE_PORT:        '3001',
    INVENTORY_SERVICE_PORT:    '3002',
    REQUEST_SERVICE_PORT:      '3003',
    NOTIFICATION_SERVICE_PORT: '3004',
    NODE_ENV: 'production',
  };

  const child = spawn('node', ['src/index.js'], { cwd, env, stdio: 'inherit' });
  child.on('error', (err) => console.error(`[${name}] spawn error:`, err.message));
  child.on('exit', (code, signal) => {
    if (code !== 0) console.error(`[${name}] exited — code=${code} signal=${signal}`);
  });

  console.log(`[gateway] ✓ Spawned ${name} on internal port ${port}`);
});

// ─── Wait for services to boot, then start gateway ───────────────────────────
const BOOT_DELAY_MS = 6000;

setTimeout(() => {
  const app = express();

  // Allow all origins (Vercel → Render)
  app.use(cors({ origin: '*' }));

  // Health check
  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', service: 'api-gateway', timestamp: new Date().toISOString() })
  );

  // Request logging
  app.use((req, _res, next) => {
    console.log(`[gateway] ← ${req.method} ${req.originalUrl}`);
    next();
  });

  // ── Route table ───────────────────────────────────────────────────────────
  // IMPORTANT: We use router-level middleware with pathFilter instead of
  // app.use('/api/auth', proxy) because Express strips the mount path before
  // forwarding, but our microservices expect the FULL path (e.g. /api/auth/register).

  const donorProxy = createProxyMiddleware({
    target: 'http://localhost:3001',
    changeOrigin: true,
    pathFilter: ['/api/auth', '/api/auth/**', '/api/donors', '/api/donors/**'],
    proxyTimeout: 30000,
    on: {
      error: (err, req, res) => {
        console.error(`[gateway] Proxy error → donor-service | ${err.message}`);
        if (!res.headersSent) res.status(502).json({ error: 'donor-service unavailable' });
      },
    },
  });

  const inventoryProxy = createProxyMiddleware({
    target: 'http://localhost:3002',
    changeOrigin: true,
    pathFilter: ['/api/inventory', '/api/inventory/**', '/api/donations', '/api/donations/**'],
    proxyTimeout: 30000,
    on: {
      error: (err, req, res) => {
        console.error(`[gateway] Proxy error → inventory-service | ${err.message}`);
        if (!res.headersSent) res.status(502).json({ error: 'inventory-service unavailable' });
      },
    },
  });

  const requestProxy = createProxyMiddleware({
    target: 'http://localhost:3003',
    changeOrigin: true,
    pathFilter: ['/api/hospitals', '/api/hospitals/**', '/api/requests', '/api/requests/**'],
    proxyTimeout: 30000,
    on: {
      error: (err, req, res) => {
        console.error(`[gateway] Proxy error → request-service | ${err.message}`);
        if (!res.headersSent) res.status(502).json({ error: 'request-service unavailable' });
      },
    },
  });

  const notificationProxy = createProxyMiddleware({
    target: 'http://localhost:3004',
    changeOrigin: true,
    pathFilter: ['/api/notifications', '/api/notifications/**'],
    proxyTimeout: 30000,
    on: {
      error: (err, req, res) => {
        console.error(`[gateway] Proxy error → notification-service | ${err.message}`);
        if (!res.headersSent) res.status(502).json({ error: 'notification-service unavailable' });
      },
    },
  });

  // Mount proxies at root level — full path is preserved
  app.use(donorProxy);
  app.use(inventoryProxy);
  app.use(requestProxy);
  app.use(notificationProxy);

  app.listen(GATEWAY_PORT, () => {
    console.log(`[gateway] 🚀 API Gateway live on port ${GATEWAY_PORT}`);
  });

}, BOOT_DELAY_MS);
