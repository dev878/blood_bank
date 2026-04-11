/**
 * BloodBridge API Gateway + Process Manager
 *
 * In production (Render), this file:
 *   1. Spawns all 4 microservices as child processes
 *   2. Acts as an HTTP proxy gateway routing /api/* to the correct service
 *   3. Listens on the PORT assigned by Render
 */

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');
const { spawn } = require('child_process');
const path = require('path');

// ─── 1. Spawn microservices ───────────────────────────────────────────────────

const services = [
  { name: 'donor-service',        dir: 'services/donor-service',        port: 3001 },
  { name: 'inventory-service',    dir: 'services/inventory-service',    port: 3002 },
  { name: 'request-service',      dir: 'services/request-service',      port: 3003 },
  { name: 'notification-service', dir: 'services/notification-service', port: 3004 },
];

services.forEach(({ name, dir, port }) => {
  const cwd = path.resolve(__dirname, dir);
  const env = {
    ...process.env,
    PORT: port,
    DONOR_SERVICE_PORT: 3001,
    INVENTORY_SERVICE_PORT: 3002,
    REQUEST_SERVICE_PORT: 3003,
    NOTIFICATION_SERVICE_PORT: 3004,
  };

  const child = spawn('node', ['src/index.js'], { cwd, env, stdio: 'inherit' });

  child.on('error', (err) => console.error(`[${name}] Failed to start:`, err.message));
  child.on('exit', (code) => {
    if (code !== 0) console.error(`[${name}] exited with code ${code}`);
  });

  console.log(`[gateway] Spawned ${name} → port ${port}`);
});

// ─── 2. Give services 2 seconds to boot then start gateway ───────────────────

setTimeout(() => {
  const app = express();
  const GATEWAY_PORT = process.env.PORT || 10000;

  app.use(cors());

  // Health check
  app.get('/health', (_req, res) =>
    res.json({ status: 'ok', service: 'api-gateway', timestamp: new Date().toISOString() })
  );

  // Proxy helpers
  const makeProxy = (target) =>
    createProxyMiddleware({
      target,
      changeOrigin: true,
      on: {
        error: (err, _req, res) => {
          console.error(`[gateway] Proxy error → ${target}:`, err.message);
          if (!res.headersSent) {
            res.status(502).json({ error: 'Service temporarily unavailable', details: err.message });
          }
        },
      },
    });

  // Route table — mirrors the local Vite proxy config exactly
  app.use('/api/auth',          makeProxy('http://localhost:3001'));
  app.use('/api/donors',        makeProxy('http://localhost:3001'));
  app.use('/api/inventory',     makeProxy('http://localhost:3002'));
  app.use('/api/donations',     makeProxy('http://localhost:3002'));
  app.use('/api/hospitals',     makeProxy('http://localhost:3003'));
  app.use('/api/requests',      makeProxy('http://localhost:3003'));
  app.use('/api/notifications', makeProxy('http://localhost:3004'));

  app.listen(GATEWAY_PORT, () => {
    console.log(`[gateway] API Gateway live on port ${GATEWAY_PORT}`);
    console.log(`[gateway] Routing /api/* to internal microservices`);
  });
}, 2000);
