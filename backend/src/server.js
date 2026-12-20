const path = require('path');
const { validateEnv, getPort } = require('./config/env');
const { closePool } = require('./config/db');
const { createApp } = require('./app');
const { runMigrations } = require('./db/migrate');

function startServer() {
  validateEnv();
  const port = getPort();
  const app = createApp();

  // Ensure idempotent schema migrations run even if Render boots via `node gateway.js` or Docker CMD
  runMigrations().catch((err) => {
    console.error('[server] Startup migration warning:', err.message);
  });

  const server = app.listen(port, () => {
    console.log(`[server] BloodBridge API listening on port ${port}`);
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down gracefully...`);

    server.close(async () => {
      try {
        await closePool();
        console.log('[server] Database pool closed.');
      } catch (err) {
        console.error('[server] Error closing database pool:', err.message);
      }
      process.exit(0);
    });

    setTimeout(() => {
      console.error('[server] Forced shutdown after timeout.');
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

const isDirectEntry =
  require.main === module ||
  (require.main && require.main.filename === path.resolve(__dirname, '../../gateway.js'));

if (isDirectEntry) {
  startServer();
}

module.exports = { startServer };
