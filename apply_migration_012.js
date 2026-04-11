const fs = require('fs');
const path = require('path');
const pool = require('./shared/db/pool');

async function runMigration() {
  const sql = fs.readFileSync(path.join(__dirname, 'shared/db/migrations/012_doctor_visits_and_ratings.sql'), 'utf-8');
  try {
    console.log('Running migration 012...');
    await pool.query(sql);
    console.log('Migration complete!');
    process.exit(0);
  } catch (err) {
    console.error('Error running migration:', err);
    process.exit(1);
  }
}

runMigration();
