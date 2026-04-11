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
    const banks = await client.query('SELECT * FROM blood_banks;');
    const hospitals = await client.query('SELECT * FROM hospitals;');
    fs.writeFileSync('output7.json', JSON.stringify({
      banks: banks.rows,
      hospitals: hospitals.rows
    }, null, 2), 'utf-8');
  } catch (err) {
    console.log('SQL ERROR:', err.message);
  } finally {
    await client.end();
  }
}
run();
