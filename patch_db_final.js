const { Client } = require('pg');
require('dotenv').config();

async function patchDatabase() {
  const client = new Client({ 
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database. Starting patch...');

    const queries = [
      // Patch donations
      `ALTER TABLE donations DROP CONSTRAINT IF EXISTS donations_recorded_by_fkey;`,
      `ALTER TABLE donations ADD CONSTRAINT donations_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL;`,
      
      `ALTER TABLE donations DROP CONSTRAINT IF EXISTS donations_blood_bank_id_fkey;`,
      `ALTER TABLE donations ADD CONSTRAINT donations_blood_bank_id_fkey FOREIGN KEY (blood_bank_id) REFERENCES blood_banks(id) ON DELETE SET NULL;`,

      // Patch inventory
      `ALTER TABLE inventory DROP CONSTRAINT IF EXISTS inventory_blood_bank_id_fkey;`,
      `ALTER TABLE inventory ADD CONSTRAINT inventory_blood_bank_id_fkey FOREIGN KEY (blood_bank_id) REFERENCES blood_banks(id) ON DELETE CASCADE;`,

      `ALTER TABLE inventory DROP CONSTRAINT IF EXISTS inventory_donation_id_fkey;`,
      `ALTER TABLE inventory ADD CONSTRAINT inventory_donation_id_id_fkey FOREIGN KEY (donation_id) REFERENCES donations(id) ON DELETE CASCADE;`,

      // Patch wastage_log (if exists)
      `DO $$ 
       BEGIN 
         IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wastage_log') THEN
           ALTER TABLE wastage_log DROP CONSTRAINT IF EXISTS wastage_log_discarded_by_fkey;
           ALTER TABLE wastage_log ADD CONSTRAINT wastage_log_discarded_by_fkey FOREIGN KEY (discarded_by) REFERENCES users(id) ON DELETE SET NULL;
         END IF;
       END $$;`
    ];

    for (const sql of queries) {
      console.log(`Executing: ${sql.substring(0, 50)}...`);
      await client.query(sql);
    }

    console.log('Database patch applied successfully!');
  } catch (err) {
    console.error('Patch failed:', err);
  } finally {
    await client.end();
  }
}

patchDatabase();
