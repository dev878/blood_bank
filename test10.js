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
    const result = await client.query('SELECT * FROM users WHERE id=11');
    fs.writeFileSync('output10.json', JSON.stringify(result.rows, null, 2), 'utf-8');
  } catch (err) {
    console.log(err);
  } finally {
    await client.end();
  }
}
run();
