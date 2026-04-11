/**
 * BloodBridge API Gateway + Process Manager
 * 
 * Simple reverse proxy using Node's built-in http module.
 * No http-proxy-middleware dependency — zero ambiguity about path handling.
 */

const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const GATEWAY_PORT = process.env.PORT || 10000;

// ─── Route table: prefix → internal port ──────────────────────────────────────
const ROUTES = [
  { prefix: '/api/auth',          port: 3001 },
  { prefix: '/api/donors',        port: 3001 },
  { prefix: '/api/inventory',     port: 3002 },
  { prefix: '/api/donations',     port: 3002 },
  { prefix: '/api/hospitals',     port: 3003 },
  { prefix: '/api/requests',      port: 3003 },
  { prefix: '/api/notifications', port: 3004 },
];

// ─── Spawn microservices ──────────────────────────────────────────────────────
const services = [
  { name: 'donor-service',        dir: 'services/donor-service',        port: 3001 },
  { name: 'inventory-service',    dir: 'services/inventory-service',    port: 3002 },
  { name: 'request-service',      dir: 'services/request-service',      port: 3003 },
  { name: 'notification-service', dir: 'services/notification-service', port: 3004 },
];

services.forEach(({ name, dir, port }) => {
  const cwd = path.resolve(__dirname, dir);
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
  console.log(`[gateway] ✓ Spawned ${name} → localhost:${port}`);
});

// ─── Start gateway after services boot ────────────────────────────────────────
setTimeout(() => {

  const server = http.createServer((clientReq, clientRes) => {
    // CORS headers for every response
    clientRes.setHeader('Access-Control-Allow-Origin', '*');
    clientRes.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    clientRes.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-internal-secret');

    // Handle preflight
    if (clientReq.method === 'OPTIONS') {
      clientRes.writeHead(204);
      clientRes.end();
      return;
    }

    // Health check
    if (clientReq.url === '/health') {
      clientRes.writeHead(200, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({ status: 'ok', service: 'api-gateway', timestamp: new Date().toISOString() }));
      return;
    }

    // Find matching route
    const route = ROUTES.find(r => clientReq.url.startsWith(r.prefix));
    if (!route) {
      clientRes.writeHead(404, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({ error: 'No matching service for this path' }));
      return;
    }

    console.log(`[gateway] ${clientReq.method} ${clientReq.url} → localhost:${route.port}`);

    // Forward the request — FULL path preserved, no stripping
    const proxyOpts = {
      hostname: 'localhost',
      port: route.port,
      path: clientReq.url,        // <-- FULL original path, e.g. /api/auth/register
      method: clientReq.method,
      headers: clientReq.headers,
    };

    const proxyReq = http.request(proxyOpts, (proxyRes) => {
      // Copy CORS headers onto the proxied response
      proxyRes.headers['access-control-allow-origin'] = '*';
      clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(clientRes, { end: true });
    });

    proxyReq.on('error', (err) => {
      console.error(`[gateway] Proxy error → localhost:${route.port}: ${err.message}`);
      if (!clientRes.headersSent) {
        clientRes.writeHead(502, { 'Content-Type': 'application/json' });
        clientRes.end(JSON.stringify({ error: 'Service unavailable', details: err.message }));
      }
    });

    // Pipe request body (for POST/PATCH/PUT)
    clientReq.pipe(proxyReq, { end: true });
  });

  server.listen(GATEWAY_PORT, () => {
    console.log(`[gateway] 🚀 API Gateway live on port ${GATEWAY_PORT}`);
  });

}, 6000);
