const { Client } = require('pg');
require('dotenv').config();

async function listDonationConstraints() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    // Check donations
    const res = await client.query(`
        SELECT
            conname,
            pg_get_constraintdef(c.oid)
        FROM
            pg_constraint c
        WHERE
            conrelid = 'donations'::regclass;
    `);
    
    console.log('CONSTRAINTS FOR donations:');
    res.rows.forEach(r => {
        console.log(`- ${r.conname}: ${r.pg_get_constraintdef}`);
    });

  } catch (err) {
    console.error('Audit failed:', err);
  } finally {
    await client.end();
  }
}

listDonationConstraints();
