const { Client } = require('pg');
require('dotenv').config();

async function auditDonationsFkeys() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    const res = await client.query(`
        SELECT
            conname,
            pg_get_constraintdef(c.oid)
        FROM
            pg_constraint c
        WHERE
            conrelid = 'donations'::regclass;
    `);
    
    console.log('ALL CONSTRAINTS ON donations TABLE:');
    res.rows.forEach(r => {
        console.log(`- ${r.conname}: ${r.pg_get_constraintdef}`);
    });

  } catch (err) {
    console.error('Audit failed:', err);
  } finally {
    await client.end();
  }
}

auditDonationsFkeys();
