require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    const result = await client.query(`
      SELECT conname, pg_get_constraintdef(c.oid) 
      FROM pg_constraint c 
      JOIN pg_namespace n ON n.oid = c.connamespace 
      WHERE conname LIKE '%donations%'
    `);
    fs.writeFileSync('output2.json', JSON.stringify(result.rows, null, 2), 'utf-8');
  } catch (err) {
    console.log('SQL ERROR:', err.message);
  } finally {
    await client.end();
  }
}
run();
