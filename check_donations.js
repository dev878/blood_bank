const { Client } = require('pg');
require('dotenv').config();

async function checkDonations() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    console.log('--- Table: donations ---');
    const res = await client.query(`
        SELECT
            conname AS constraint_name,
            pg_get_constraintdef(c.oid) AS constraint_definition
        FROM
            pg_constraint c
        JOIN
            pg_namespace n ON n.oid = c.connamespace
        WHERE
            contype = 'f'
            AND conrelid = 'donations'::regclass;
    `);
    
    console.log(JSON.stringify(res.rows, null, 2));
  } catch (err) {
    console.error('Check failed:', err);
  } finally {
    await client.end();
  }
}

checkDonations();
