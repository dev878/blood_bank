require('dotenv').config();
const { Client } = require('pg');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    const result = await client.query('SELECT id, full_name, email, role FROM users');
    console.log(JSON.stringify(result.rows, null, 2));
  } catch (err) {
    console.log('SQL ERROR:', err.message);
  } finally {
    await client.end();
  }
}
run();
