require('dotenv').config();
const { Client } = require('pg');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    console.log("Starting DB schema patch for Gender fields...");

    // 1. Add gender to donors table
    await client.query(`
      ALTER TABLE donors 
      ADD COLUMN IF NOT EXISTS gender VARCHAR(20);
    `);
    console.log("SUCCESS: added 'gender' column to 'donors' table.");

    // 2. Add patient_gender to blood_requests table
    await client.query(`
      ALTER TABLE blood_requests 
      ADD COLUMN IF NOT EXISTS patient_gender VARCHAR(20);
    `);
    console.log("SUCCESS: added 'patient_gender' column to 'blood_requests' table.");

    console.log("Patch successfully completed.");
  } catch (err) {
    console.error('SQL ERROR:', err);
  } finally {
    await client.end();
  }
}
run();
