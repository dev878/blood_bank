require('dotenv').config();
const { Client } = require('pg');
const fs = require('fs');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  await client.connect();
  const result = await client.query('SELECT id, email, role FROM users ORDER BY id DESC LIMIT 15');
  fs.writeFileSync('users_dump.txt', result.rows.map(u => `${u.id} | ${u.email} | ${u.role}`).join('\n'), 'utf-8');
  await client.end();
}
run();
