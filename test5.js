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
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'donations';
    `);
    fs.writeFileSync('output5.json', JSON.stringify(result.rows, null, 2), 'utf-8');
  } catch (err) {
    console.log('SQL ERROR:', err.message);
  } finally {
    await client.end();
  }
}
run();
