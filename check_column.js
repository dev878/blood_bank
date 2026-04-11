const { Client } = require('pg');
require('dotenv').config();

async function checkColumn() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    const res = await client.query(`
        SELECT column_name, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = 'donations' AND column_name = 'recorded_by';
    `);
    
    console.log(JSON.stringify(res.rows, null, 2));

  } catch (err) {
    console.error('Check failed:', err);
  } finally {
    await client.end();
  }
}

checkColumn();
