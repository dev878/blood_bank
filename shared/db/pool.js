const { Pool } = require('pg');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

function resolveConnectionString() {
  const configured = (process.env.DATABASE_URL || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: DATABASE_URL must be configured when NODE_ENV=production.');
  }
  return 'postgresql://postgres:password@localhost:5432/bloodbridge';
}

const pool = new Pool({
  connectionString: resolveConnectionString(),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

module.exports = pool;
module.exports.resolveConnectionString = resolveConnectionString;
