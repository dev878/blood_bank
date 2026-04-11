const { Client } = require('pg');
require('dotenv').config();

async function checkAndPatch() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    
    // Check donations
    console.log('Checking donations table...');
    const donRes = await client.query("SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'donations')");
    if (donRes.rows[0].exists) {
        console.log('Patching donations foreign key...');
        await client.query(`
          ALTER TABLE donations
          DROP CONSTRAINT IF EXISTS donations_recorded_by_fkey;
          ALTER TABLE donations
          ADD CONSTRAINT donations_recorded_by_fkey 
          FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL;
        `);
        console.log('Successfully patched donations.');
    }

    // Check wastage_log
    console.log('Checking wastage_log table...');
    const wasteRes = await client.query("SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wastage_log')");
    if (wasteRes.rows[0].exists) {
        console.log('Patching wastage_log foreign key...');
        await client.query(`
          ALTER TABLE wastage_log
          DROP CONSTRAINT IF EXISTS wastage_log_discarded_by_fkey;
          ALTER TABLE wastage_log
          ADD CONSTRAINT wastage_log_discarded_by_fkey 
          FOREIGN KEY (discarded_by) REFERENCES users(id) ON DELETE SET NULL;
        `);
        console.log('Successfully patched wastage_log.');
    } else {
        console.log('wastage_log table does not exist yet skipping.');
    }

    console.log('Patch complete.');
  } catch (err) {
    console.error('Error during patch:', err);
  } finally {
    await client.end();
  }
}

checkAndPatch();
