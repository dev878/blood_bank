require('dotenv').config();
const { Client } = require('pg');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    const banks = await client.query('SELECT * FROM blood_banks;');
    console.log(JSON.stringify(banks.rows));
  } catch (err) {
    console.log(err);
  } finally {
    await client.end();
  }
}
run();
