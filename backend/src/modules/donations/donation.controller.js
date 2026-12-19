const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { checkEligibility, calculateNextEligibleDate } = require('../../utils/eligibility');
const {
  parsePositiveInt,
  clampLimit,
  parseFiniteNumber,
  parseValidDate,
  toDateString,
  VALID_BLOOD_TYPES,
  VALID_DONATION_TYPES,
} = require('../../utils/validators');
const { createNotification } = require('../../services/notification.service');

const BLOOD_SHELF_LIFE_DAYS = 42; // CPDA-1 whole blood

async function recordDonation(req, res, next) {
  try {
    const {
      donor_id,
      units = 1,
      donation_type = 'voluntary',
      donation_date,
      hemoglobin_reading,
      staff_notes,
    } = req.body || {};

    const parsedDonorId = parsePositiveInt(donor_id);
    if (!parsedDonorId) {
      throw AppError.badRequest('Valid positive donor_id is required.');
    }

    const parsedUnits = parsePositiveInt(units);
    if (!parsedUnits || parsedUnits > 5) {
      throw AppError.badRequest('units must be an integer between 1 and 5.');
    }

    if (!VALID_DONATION_TYPES.includes(donation_type)) {
      throw AppError.badRequest('Invalid donation_type.', { valid: VALID_DONATION_TYPES });
    }

    const todayStr = toDateString(new Date());
    let actualDateStr = todayStr;
    let actualDateObj = new Date(`${todayStr}T00:00:00.000Z`);

    if (donation_date !== undefined && donation_date !== null && donation_date !== '') {
      const parsedDate = parseValidDate(donation_date);
      if (!parsedDate) {
        throw AppError.badRequest('Invalid donation_date.');
      }
      const candidateStr = toDateString(parsedDate);
      if (candidateStr > todayStr) {
        throw AppError.badRequest('donation_date cannot be in the future.');
      }
      actualDateStr = candidateStr;
      actualDateObj = new Date(`${candidateStr}T00:00:00.000Z`);
    }

    const hasHemoglobin =
      hemoglobin_reading !== undefined &&
      hemoglobin_reading !== null &&
      !(typeof hemoglobin_reading === 'string' && hemoglobin_reading.trim() === '');

    let parsedHb = null;
    if (hasHemoglobin) {
      parsedHb = parseFiniteNumber(hemoglobin_reading);
      if (parsedHb === null || parsedHb < 0) {
        throw AppError.badRequest('hemoglobin_reading must be a valid non-negative number.');
      }
    }

    const { donation, inventory, donorUserId } = await withTransaction(async (client) => {
      const donorResult = await client.query(
        `SELECT id, user_id, blood_type, status, gender, last_donation_date
         FROM donors
         WHERE id = $1
         FOR UPDATE`,
        [parsedDonorId]
      );

      if (donorResult.rows.length === 0) {
        throw AppError.notFound('Donor not found.');
      }

      const donor = donorResult.rows[0];

      if (donor.status !== 'eligible') {
        throw AppError.badRequest(
          `Donor status is '${donor.status}', must be 'eligible' to donate.`
        );
      }

      if (donor.last_donation_date) {
        const eligibility = checkEligibility(donor.last_donation_date, actualDateObj);
        if (!eligibility.eligible) {
          throw AppError.badRequest(
            `Donor is within the 56-day cooldown period (${eligibility.daysRemaining} day(s) remaining).`,
            {
              next_eligible_date: eligibility.nextEligibleDate,
              days_remaining: eligibility.daysRemaining,
            }
          );
        }
      }

      if (parsedHb !== null) {
        const isMale = donor.gender && donor.gender.toLowerCase() === 'male';
        const minHb = isMale ? 13.0 : 12.5;
        if (parsedHb < minHb) {
          throw AppError.badRequest(
            `Hemoglobin ${parsedHb} g/dL is below the minimum threshold of ${minHb} g/dL for ${isMale ? 'male' : 'female'} donors. Donation cannot proceed.`,
            {
              min_hemoglobin: minHb,
              donor_gender: donor.gender || 'Unknown',
            }
          );
        }
      }

      const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      if (bankRes.rows.length === 0) {
        throw AppError.forbidden('Your Blood Bank profile was not found. Please contact an admin.');
      }
      const staffBloodBankId = bankRes.rows[0].id;

      const expiryDate = new Date(actualDateObj.getTime());
      expiryDate.setUTCDate(expiryDate.getUTCDate() + BLOOD_SHELF_LIFE_DAYS);
      const expiryDateStr = toDateString(expiryDate);

      const donationResult = await client.query(
        `INSERT INTO donations (
           donor_id, blood_bank_id, blood_type, units, donation_type,
           donation_date, hemoglobin_reading, staff_notes, recorded_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          parsedDonorId,
          staffBloodBankId,
          donor.blood_type,
          parsedUnits,
          donation_type,
          actualDateStr,
          parsedHb,
          typeof staff_notes === 'string' && staff_notes.trim() ? staff_notes.trim() : null,
          req.user.id,
        ]
      );
      const createdDonation = donationResult.rows[0];

      const inventoryResult = await client.query(
        `INSERT INTO inventory (
           blood_bank_id, donation_id, blood_type, units_total,
           units_available, collection_date, expiry_date, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'available')
         RETURNING *`,
        [
          staffBloodBankId,
          createdDonation.id,
          donor.blood_type,
          parsedUnits,
          parsedUnits,
          actualDateStr,
          expiryDateStr,
        ]
      );
      const createdInventory = inventoryResult.rows[0];

      const nextEligible = calculateNextEligibleDate(actualDateObj);
      await client.query(
        `UPDATE donors
         SET last_donation_date = $2,
             next_eligible_date = $3,
             total_donations = total_donations + 1,
             updated_at = NOW()
         WHERE id = $1`,
        [parsedDonorId, actualDateStr, toDateString(nextEligible)]
      );

      return {
        donation: createdDonation,
        inventory: createdInventory,
        donorUserId: donor.user_id,
      };
    });

    await createNotification({
      user_id: donorUserId,
      type: 'donation_recorded',
      title: 'Thank You for Donating Blood!',
      message: `Your donation of ${donation.units} unit(s) of ${donation.blood_type} has been recorded.`,
      meta: { donation_id: donation.id, blood_type: donation.blood_type, units: donation.units },
    });

    return res.status(201).json({
      donation,
      inventory,
      message: 'Donation recorded successfully. Inventory updated.',
    });
  } catch (err) {
    return next(err);
  }
}

async function listDonations(req, res, next) {
  try {
    const { donor_id, blood_type, limit = 50 } = req.query;
    const isDonor = req.user.role === 'donor';

    const selectFields = isDonor
      ? 'd.id, d.donor_id, d.blood_bank_id, d.blood_type, d.units, d.donation_type, d.donation_date, d.hemoglobin_reading, d.created_at, u.full_name AS donor_name'
      : 'd.*, u.full_name AS donor_name';

    let query = `
      SELECT ${selectFields}
      FROM donations d
      JOIN donors dn ON d.donor_id = dn.id
      JOIN users u ON dn.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (isDonor) {
      const donorResult = await pool.query('SELECT id FROM donors WHERE user_id = $1', [req.user.id]);
      if (donorResult.rows.length === 0) {
        return res.json({ donations: [], count: 0 });
      }
      params.push(donorResult.rows[0].id);
      query += ` AND d.donor_id = $${params.length}`;
    } else if (donor_id) {
      const parsedFilterDonorId = parsePositiveInt(donor_id);
      if (!parsedFilterDonorId) {
        throw AppError.badRequest('Invalid donor_id filter.');
      }
      params.push(parsedFilterDonorId);
      query += ` AND d.donor_id = $${params.length}`;
    }

    if (blood_type) {
      if (!VALID_BLOOD_TYPES.includes(blood_type)) {
        throw AppError.badRequest('Invalid blood_type filter.');
      }
      params.push(blood_type);
      query += ` AND d.blood_type = $${params.length}`;
    }

    params.push(clampLimit(limit, 50, 100));
    query += ` ORDER BY d.donation_date DESC LIMIT $${params.length}`;

    const result = await pool.query(query, params);
    const donations = result.rows.map((row) => {
      if (!isDonor) return row;
      const copy = { ...row };
      delete copy.staff_notes;
      return copy;
    });

    return res.json({ donations, count: donations.length });
  } catch (err) {
    return next(err);
  }
}

async function getDonation(req, res, next) {
  try {
    const donationId = parsePositiveInt(req.params.id);
    if (!donationId) {
      throw AppError.badRequest('Invalid donation ID.');
    }

    const result = await pool.query(
      `SELECT d.*, dn.user_id AS donor_user_id, u.full_name AS donor_name
       FROM donations d
       JOIN donors dn ON d.donor_id = dn.id
       JOIN users u ON dn.user_id = u.id
       WHERE d.id = $1`,
      [donationId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donation not found.');
    }

    const donation = { ...result.rows[0] };
    if (req.user.role === 'donor') {
      if (donation.donor_user_id !== req.user.id) {
        throw AppError.forbidden('Forbidden. Cannot view other donors\' donations.');
      }
      delete donation.staff_notes;
    }
    delete donation.donor_user_id;

    return res.json({ donation });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  recordDonation,
  listDonations,
  getDonation,
};
