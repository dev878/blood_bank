const { Client } = require('pg');
require('dotenv').config();

async function auditAllFkeys() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    // Find all constraints referencing the 'users' table
    const res = await client.query(`
        SELECT
            conrelid::regclass AS table_name,
            conname AS constraint_name,
            pg_get_constraintdef(c.oid) AS definition
        FROM
            pg_constraint c
        WHERE
            contype = 'f'
            AND confrelid = 'users'::regclass;
    `);
    
    console.log('FOREIGN KEYS REFERENCING users TABLE:');
    res.rows.forEach(r => {
        console.log(`- ${r.table_name}.${r.constraint_name}: ${r.definition}`);
    });

  } catch (err) {
    console.error('Audit failed:', err);
  } finally {
    await client.end();
  }
}

auditAllFkeys();
