const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { resolveConnectionString } = require('../config/env');
const { shouldUseSsl } = require('../config/db');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const ADVISORY_LOCK_KEY = 84729103;

function computeChecksum(sqlContent) {
  const normalized = sqlContent.replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function requiresOutsideTransaction(sql) {
  return /\bALTER\s+TYPE\b[\s\S]*?\bADD\s+VALUE\b/i.test(sql);
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      checksum   VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function runMigrations(options = {}) {
  const migrationsDir = options.migrationsDir || MIGRATIONS_DIR;
  const connectionString = options.connectionString || resolveConnectionString();
  const useSsl = shouldUseSsl(connectionString);

  const client = options.client || new Client({
    connectionString,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  const ownClient = !options.client;
  let lockAcquired = false;

  try {
    if (ownClient) {
      console.log('[migrate] Connecting to database...');
      await client.connect();
    }

    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
    lockAcquired = true;

    await ensureMigrationsTable(client);

    const appliedRes = await client.query('SELECT filename, checksum FROM schema_migrations');
    const appliedMap = new Map(appliedRes.rows.map((r) => [r.filename, r.checksum]));

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const appliedNow = [];

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const checksum = computeChecksum(sql);

      if (appliedMap.has(file)) {
        const existingChecksum = appliedMap.get(file);
        if (existingChecksum !== checksum) {
          throw new Error(
            `Checksum mismatch for migration ${file} (expected ${existingChecksum}, got ${checksum}).`
          );
        }
        continue;
      }

      console.log(`[migrate] Applying ${file}...`);
      if (requiresOutsideTransaction(sql)) {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)',
          [file, checksum]
        );
      } else {
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query(
            'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)',
            [file, checksum]
          );
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
      console.log(`[migrate] Applied ${file}.`);
      appliedNow.push(file);
    }

    console.log(`[migrate] Complete. ${appliedNow.length} migration(s) applied.`);
    return appliedNow;
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]);
      } catch (unlockErr) {
        console.error('[migrate] Advisory unlock error:', unlockErr.message);
      }
    }
    if (ownClient) {
      await client.end();
    }
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[migrate] Migration failed:', err);
      process.exit(1);
    });
}

module.exports = {
  runMigrations,
  computeChecksum,
  requiresOutsideTransaction,
  ADVISORY_LOCK_KEY,
};
