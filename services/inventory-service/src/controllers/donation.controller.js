const pool = require('../../../../shared/db/pool');
const { calculateNextEligibleDate } = require('../../../../shared/utils/eligibility.utils');
const { parsePositiveInt, clampLimit } = require('../../../../shared/utils/validators');

const BLOOD_SHELF_LIFE_DAYS = 42; // CPDA-1 whole blood

/**
 * POST /api/donations
 * Record a new donation. Staff only.
 * Creates donation record + inventory row in a transaction.
 * Updates donor's last_donation_date and next_eligible_date atomically.
 */
async function recordDonation(req, res) {
  const client = await pool.connect();

  try {
    const {
      donor_id,
      blood_bank_id,
      units = 1,
      donation_type = 'voluntary',
      donation_date,
      hemoglobin_reading,
      staff_notes,
    } = req.body;

    const parsedDonorId = parsePositiveInt(donor_id);
    const parsedUnits = parsePositiveInt(units);
    if (!parsedDonorId) {
      return res.status(400).json({ error: 'Valid positive donor_id is required.' });
    }
    if (!parsedUnits || parsedUnits > 10) {
      return res.status(400).json({ error: 'units must be an integer between 1 and 10.' });
    }

    await client.query('BEGIN');

    // Verify donor exists and is eligible
    const donorResult = await client.query(
      'SELECT id, blood_type, status, gender FROM donors WHERE id = $1',
      [parsedDonorId]
    );

    if (donorResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = donorResult.rows[0];

    if (donor.status !== 'eligible') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Donor status is '${donor.status}', must be 'eligible' to donate.` });
    }

    // Gender-specific hemoglobin validation (WHO guidelines)
    // Male:   ≥ 13.0 g/dL
    // Female: ≥ 12.5 g/dL
    // Other/Unknown: ≥ 12.5 g/dL (conservative)
    if (hemoglobin_reading) {
      const hb = parseFloat(hemoglobin_reading);
      const isMale = donor.gender && donor.gender.toLowerCase() === 'male';
      const minHb = isMale ? 13.0 : 12.5;
      if (hb < minHb) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Hemoglobin ${hb} g/dL is below the minimum threshold of ${minHb} g/dL for ${isMale ? 'male' : 'female'} donors. Donation cannot proceed.`,
          min_hemoglobin: minHb,
          donor_gender: donor.gender || 'Unknown',
        });
      }
    }

    // Get the staff's actual blood bank profile id
    const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [req.user.id]);
    if (bankRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Your Blood Bank profile was not found. Please contact an admin.' });
    }
    const staffBloodBankId = bankRes.rows[0].id;

    const actualDate = donation_date || new Date().toISOString().split('T')[0];
    const expiryDate = new Date(actualDate);
    expiryDate.setDate(expiryDate.getDate() + BLOOD_SHELF_LIFE_DAYS);

    // 1. Create donation record
    const donationResult = await client.query(
      `INSERT INTO donations (donor_id, blood_bank_id, blood_type, units, donation_type, donation_date, hemoglobin_reading, staff_notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [parsedDonorId, staffBloodBankId, donor.blood_type, parsedUnits, donation_type, actualDate, hemoglobin_reading || null, staff_notes || null, req.user.id]
    );

    const donation = donationResult.rows[0];

    // 2. Create inventory row with expiry date
    await client.query(
      `INSERT INTO inventory (blood_bank_id, donation_id, blood_type, units_total, units_available, collection_date, expiry_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'available')`,
      [staffBloodBankId, donation.id, donor.blood_type, parsedUnits, parsedUnits, actualDate, expiryDate.toISOString().split('T')[0]]
    );

    // 3. Update donor's donation tracking
    const nextEligible = calculateNextEligibleDate(actualDate);
    await client.query(
      `UPDATE donors
       SET last_donation_date = $2,
           next_eligible_date = $3,
           total_donations = total_donations + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [parsedDonorId, actualDate, nextEligible.toISOString().split('T')[0]]
    );

    await client.query('COMMIT');

    res.status(201).json({
      donation,
      message: 'Donation recorded successfully. Inventory updated.',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Record donation error:', err);
    res.status(500).json({ error: 'Failed to record donation.' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/donations
 * List donations. Staff sees all; donors see their own.
 */
async function listDonations(req, res) {
  try {
    const { donor_id, blood_type, limit = 50 } = req.query;

    let query = `
      SELECT d.*, u.full_name as donor_name
      FROM donations d
      JOIN donors dn ON d.donor_id = dn.id
      JOIN users u ON dn.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'donor') {
      // Donors only see their own donations
      const donorResult = await pool.query('SELECT id FROM donors WHERE user_id = $1', [req.user.id]);
      if (donorResult.rows.length === 0) {
        return res.json({ donations: [], count: 0 });
      }
      params.push(donorResult.rows[0].id);
      query += ` AND d.donor_id = $${params.length}`;
    } else if (donor_id) {
      const parsedFilterDonorId = parsePositiveInt(donor_id);
      if (!parsedFilterDonorId) {
        return res.status(400).json({ error: 'Invalid donor_id filter.' });
      }
      params.push(parsedFilterDonorId);
      query += ` AND d.donor_id = $${params.length}`;
    }

    if (blood_type) {
      params.push(blood_type);
      query += ` AND d.blood_type = $${params.length}`;
    }

    params.push(clampLimit(limit, 50, 100));
    query += ` ORDER BY d.donation_date DESC LIMIT $${params.length}`;

    const result = await pool.query(query, params);
    res.json({ donations: result.rows, count: result.rows.length });
  } catch (err) {
    console.error('List donations error:', err);
    res.status(500).json({ error: 'Failed to list donations.' });
  }
}

/**
 * GET /api/donations/:id
 * Get single donation detail.
 */
async function getDonation(req, res) {
  try {
    const donationId = parsePositiveInt(req.params.id);
    if (!donationId) {
      return res.status(400).json({ error: 'Invalid donation ID.' });
    }

    const result = await pool.query(
      `SELECT d.*, dn.user_id AS donor_user_id, u.full_name as donor_name
       FROM donations d
       JOIN donors dn ON d.donor_id = dn.id
       JOIN users u ON dn.user_id = u.id
       WHERE d.id = $1`,
      [donationId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donation not found.' });
    }

    const donation = result.rows[0];
    if (req.user.role === 'donor') {
      if (donation.donor_user_id !== req.user.id) {
        return res.status(403).json({ error: 'Forbidden. Cannot view other donors\' donations.' });
      }
      delete donation.staff_notes;
    }
    delete donation.donor_user_id;

    res.json({ donation });
  } catch (err) {
    console.error('Get donation error:', err);
    res.status(500).json({ error: 'Failed to fetch donation.' });
  }
}

module.exports = { recordDonation, listDonations, getDonation };
