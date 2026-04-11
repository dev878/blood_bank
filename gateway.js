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
  { name: 'donor-service',        dir: 'services/donor-service',        port: 3001, portVar: 'DONOR_SERVICE_PORT'        },
  { name: 'inventory-service',    dir: 'services/inventory-service',    port: 3002, portVar: 'INVENTORY_SERVICE_PORT'    },
  { name: 'request-service',      dir: 'services/request-service',      port: 3003, portVar: 'REQUEST_SERVICE_PORT'      },
  { name: 'notification-service', dir: 'services/notification-service', port: 3004, portVar: 'NOTIFICATION_SERVICE_PORT' },
];

// ─── Spawn each microservice ──────────────────────────────────────────────────
services.forEach(({ name, dir, port, portVar }) => {
  const cwd = path.resolve(__dirname, dir);

  // Strip PORT so services don't accidentally use Render's public port
  // Instead, each service gets its own dedicated port via the named var
  const { PORT: _removed, ...envWithoutPort } = process.env;
  const env = {
    ...envWithoutPort,
    [portVar]: String(port),      // e.g. DONOR_SERVICE_PORT=3001
    DONOR_SERVICE_PORT:        '3001',
    INVENTORY_SERVICE_PORT:    '3002',
    REQUEST_SERVICE_PORT:      '3003',
    NOTIFICATION_SERVICE_PORT: '3004',
    NODE_ENV: 'production',
  };

  const child = spawn('node', ['src/index.js'], { cwd, env, stdio: 'inherit' });
  child.on('error', (err) => console.error(`[${name}] spawn error:`, err.message));
  child.on('exit', (code, signal) => {
    if (code !== 0) console.error(`[${name}] exited abnormally — code=${code} signal=${signal}`);
  });

  console.log(`[gateway] ✓ Spawned ${name} on internal port ${port}`);
});

// ─── Wait for services to boot, then start gateway ───────────────────────────
const BOOT_DELAY_MS = 6000; // 6 seconds — enough time for pg connections to init

setTimeout(() => {
  const app = express();

  // Allow all origins (Vercel → Render)
  app.use(cors({ origin: '*' }));

  // Health check
  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', service: 'api-gateway', timestamp: new Date().toISOString() })
  );

  // Proxy factory
  const makeProxy = (target) =>
    createProxyMiddleware({
      target,
      changeOrigin: true,
      proxyTimeout: 30000,
      timeout: 30000,
      on: {
        error: (err, req, res) => {
          console.error(`[gateway] Proxy error → ${target} | ${req.method} ${req.path} | ${err.message}`);
          if (!res.headersSent) {
            res.status(502).json({ error: 'Service temporarily unavailable', details: err.message });
          }
        },
        proxyReq: (proxyReq, req) => {
          console.log(`[gateway] → ${req.method} ${req.path} ⇒ ${target}`);
        },
      },
    });

  // ── Route table ───────────────────────────────────────────────────────────
  app.use('/api/auth',          makeProxy('http://localhost:3001'));
  app.use('/api/donors',        makeProxy('http://localhost:3001'));
  app.use('/api/inventory',     makeProxy('http://localhost:3002'));
  app.use('/api/donations',     makeProxy('http://localhost:3002'));
  app.use('/api/hospitals',     makeProxy('http://localhost:3003'));
  app.use('/api/requests',      makeProxy('http://localhost:3003'));
  app.use('/api/notifications', makeProxy('http://localhost:3004'));

  app.listen(GATEWAY_PORT, () => {
    console.log(`[gateway] 🚀 API Gateway live on port ${GATEWAY_PORT}`);
  });

}, BOOT_DELAY_MS);
