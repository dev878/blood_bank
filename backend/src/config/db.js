const { Pool } = require('pg');
const { resolveConnectionString } = require('./env');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/**
 * Determine whether SSL should be enabled for the given Postgres connection string.
 * @param {string} connectionString
 * @returns {boolean}
 */
function shouldUseSsl(connectionString) {
  const envMode = (process.env.PGSSLMODE || '').trim().toLowerCase();
  if (envMode === 'disable') return false;
  if (envMode === 'require') return true;
  try {
    const parsed = new URL(connectionString);
    const sslParam = (parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
    if (sslParam === 'disable') return false;
    if (sslParam === 'require') return true;
    const host = parsed.hostname.toLowerCase();
    if (LOCAL_HOSTS.has(host)) return false;
    // Internal Render/Docker service names (e.g. dpg-xxx-a, postgres) contain no dot and do not use SSL
    return host.includes('.');
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

function resolvePoolConfig(connectionString = resolveConnectionString()) {
  const useSsl = shouldUseSsl(connectionString);
  return {
    connectionString,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

const pool = new Pool(resolvePoolConfig());

pool.on('error', (err) => {
  console.error('[db] Unexpected error on idle client:', err.message);
});

/**
 * Execute work inside a PostgreSQL transaction with automatic commit/rollback/release.
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('[db] Rollback error:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  withTransaction,
  closePool,
  shouldUseSsl,
  resolvePoolConfig,
};
