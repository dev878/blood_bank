require('dotenv').config();
const { Client } = require('pg');
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    console.log("Starting DB patch...");

    await client.query('BEGIN');

    // 1. Find all blood_bank_staff who do not have a blood_banks profile
    const staffWithoutBank = await client.query(`
      SELECT id, full_name 
      FROM users 
      WHERE role = 'blood_bank_staff' 
      AND id NOT IN (SELECT user_id FROM blood_banks)
    `);

    console.log(`Found ${staffWithoutBank.rows.length} staff members needing blood bank profiles.`);

    let fallbackBankId = null;

    // 2. Create bank profiles for them
    for (const staff of staffWithoutBank.rows) {
      const bankName = `${staff.full_name.split(' ')[0]}'s Auto-Provisioned Blood Bank`;
      const res = await client.query(`
        INSERT INTO blood_banks (user_id, name, address) 
        VALUES ($1, $2, 'Patched Address')
        RETURNING id
      `, [staff.id, bankName]);
      
      console.log(`Created Blood Bank ID ${res.rows[0].id} for Staff User ID ${staff.id}`);
      if (!fallbackBankId) fallbackBankId = res.rows[0].id;
    }

    // If there were already banks, find one to use as fallback
    if (!fallbackBankId) {
      const existingBanks = await client.query('SELECT id FROM blood_banks LIMIT 1');
      if (existingBanks.rows.length > 0) {
        fallbackBankId = existingBanks.rows[0].id;
      }
    }

    // 3. Update existing orphaned donations and inventory records
    if (fallbackBankId) {
      const updateDonations = await client.query(`
        UPDATE donations 
        SET blood_bank_id = $1 
        WHERE blood_bank_id IS NULL
      `, [fallbackBankId]);
      console.log(`Updated ${updateDonations.rowCount} orphaned donations.`);

      const updateInventory = await client.query(`
        UPDATE inventory 
        SET blood_bank_id = $1 
        WHERE blood_bank_id IS NULL
      `, [fallbackBankId]);
      console.log(`Updated ${updateInventory.rowCount} orphaned inventory items.`);
    }

    await client.query('COMMIT');
    console.log("Patch successfully completed.");
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('SQL ERROR:', err);
  } finally {
    await client.end();
  }
}
run();
