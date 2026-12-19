const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const {
  checkEligibility,
  calculateNextEligibleDate,
  isTimedDeferralExpired,
} = require('../../utils/eligibility');
const {
  parsePositiveInt,
  clampLimit,
  parseFiniteNumber,
  parseCalendarDate,
  toDateString,
  VALID_BLOOD_TYPES,
  VALID_DONATION_TYPES,
  VALID_COMPONENT_TYPES,
  COMPONENT_SHELF_LIFE_DAYS,
} = require('../../utils/validators');
const { createNotification } = require('../../services/notification.service');

async function recordDonation(req, res, next) {
  try {
    const {
      donor_id,
      units,
      component_type = 'Whole Blood',
      donation_type = 'voluntary',
      donation_date,
      hemoglobin_reading,
      tti_cleared = false,
      notes,
      staff_notes,
    } = req.body || {};

    const parsedDonorId = parsePositiveInt(donor_id);
    if (!parsedDonorId) {
      throw AppError.badRequest('Valid positive donor_id is required.');
    }

    if (units !== undefined && units !== null && units !== '') {
      const parsedUnits = parseFiniteNumber(units);
      if (parsedUnits !== 1) {
        throw AppError.badRequest('Single collection yields 1 unit per sitting.');
      }
    }
    const collectionUnits = 1;

    if (!VALID_COMPONENT_TYPES.includes(component_type)) {
      throw AppError.badRequest('Invalid component_type.', { valid: VALID_COMPONENT_TYPES });
    }

    if (!VALID_DONATION_TYPES.includes(donation_type)) {
      throw AppError.badRequest('Invalid donation_type.', { valid: VALID_DONATION_TYPES });
    }

    const hasHemoglobin =
      hemoglobin_reading !== undefined &&
      hemoglobin_reading !== null &&
      !(typeof hemoglobin_reading === 'string' && hemoglobin_reading.trim() === '');

    if (!hasHemoglobin) {
      throw AppError.badRequest('hemoglobin_reading is required (5.0 - 22.0 g/dL).');
    }

    const parsedHb = parseFiniteNumber(hemoglobin_reading);
    if (parsedHb === null || parsedHb < 5 || parsedHb > 22) {
      throw AppError.badRequest('hemoglobin_reading must be a finite number between 5 and 22 g/dL.');
    }

    const todayStr = toDateString(new Date());
    let actualDateStr = todayStr;
    let actualDateObj = new Date(`${todayStr}T00:00:00.000Z`);

    if (donation_date !== undefined && donation_date !== null && donation_date !== '') {
      const parsedDate = parseCalendarDate(donation_date);
      if (!parsedDate) {
        throw AppError.badRequest('Invalid donation_date. Expected YYYY-MM-DD calendar date.');
      }
      const candidateStr = toDateString(parsedDate);
      if (candidateStr > todayStr) {
        throw AppError.badRequest('donation_date cannot be in the future.');
      }
      actualDateStr = candidateStr;
      actualDateObj = parsedDate;
    }

    const shelfLifeDays = COMPONENT_SHELF_LIFE_DAYS[component_type];
    const expiryDate = new Date(actualDateObj.getTime());
    expiryDate.setUTCDate(expiryDate.getUTCDate() + shelfLifeDays);
    const expiryDateStr = toDateString(expiryDate);

    if (expiryDateStr <= todayStr) {
      throw AppError.badRequest(
        `Collection on ${actualDateStr} for ${component_type} (${shelfLifeDays}d shelf life) is already expired.`
      );
    }

    const isTtiCleared = tti_cleared === true;
    const initialInvStatus = isTtiCleared ? 'available' : 'quarantine';
    const initialTtiStatus = isTtiCleared ? 'cleared' : 'pending';
    const resolvedNotes =
      typeof notes === 'string' && notes.trim()
        ? notes.trim()
        : typeof staff_notes === 'string' && staff_notes.trim()
        ? staff_notes.trim()
        : null;

    const { donation, inventory, donorUserId } = await withTransaction(async (client) => {
      const donorResult = await client.query(
        `SELECT id, user_id, blood_type, status, gender, last_donation_date, next_eligible_date, deferral_until
         FROM donors
         WHERE id = $1
         FOR UPDATE`,
        [parsedDonorId]
      );

      if (donorResult.rows.length === 0) {
        throw AppError.notFound('Donor not found.');
      }

      const donor = donorResult.rows[0];
      let unlockedTimedDeferral = false;
      if (isTimedDeferralExpired(donor)) {
        donor.status = 'eligible';
        unlockedTimedDeferral = true;
      }

      if (donor.status !== 'eligible') {
        throw AppError.badRequest(
          `Donor status is '${donor.status}', must be 'eligible' to donate.`
        );
      }

      let prevLastStr = null;
      if (donor.last_donation_date) {
        const parsedPrev =
          typeof donor.last_donation_date === 'string'
            ? parseCalendarDate(donor.last_donation_date)
            : new Date(donor.last_donation_date);
        prevLastStr = parsedPrev ? toDateString(parsedPrev) : null;
      }

      if (prevLastStr) {
        const eligibility =
          actualDateStr >= prevLastStr
            ? checkEligibility(prevLastStr, actualDateObj)
            : checkEligibility(actualDateObj, new Date(`${prevLastStr}T00:00:00.000Z`));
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

      const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      if (bankRes.rows.length === 0) {
        throw AppError.forbidden('Your Blood Bank profile was not found. Please contact an admin.');
      }
      const staffBloodBankId = bankRes.rows[0].id;

      const donationResult = await client.query(
        `INSERT INTO donations (
           donor_id, blood_bank_id, blood_type, component_type, units, donation_type,
           donation_date, hemoglobin_reading, tti_status, staff_notes, recorded_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          parsedDonorId,
          staffBloodBankId,
          donor.blood_type,
          component_type,
          collectionUnits,
          donation_type,
          actualDateStr,
          parsedHb,
          initialTtiStatus,
          resolvedNotes,
          req.user.id,
        ]
      );
      const createdDonation = donationResult.rows[0];

      const inventoryResult = await client.query(
        `INSERT INTO inventory (
           blood_bank_id, donation_id, blood_type, component_type, units_total,
           units_available, collection_date, expiry_date, status, tti_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::inventory_status, $10)
         RETURNING *`,
        [
          staffBloodBankId,
          createdDonation.id,
          donor.blood_type,
          component_type,
          collectionUnits,
          collectionUnits,
          actualDateStr,
          expiryDateStr,
          initialInvStatus,
          initialTtiStatus,
        ]
      );
      const createdInventory = inventoryResult.rows[0];

      const shouldAdvanceDates = !prevLastStr || actualDateStr >= prevLastStr;
      const nextEligibleStr = shouldAdvanceDates
        ? toDateString(calculateNextEligibleDate(actualDateObj))
        : null;

      await client.query(
        `UPDATE donors
         SET last_donation_date = CASE WHEN $2::boolean THEN $3::date ELSE last_donation_date END,
             next_eligible_date = CASE WHEN $2::boolean THEN $4::date ELSE next_eligible_date END,
             status = CASE WHEN $5::boolean THEN 'eligible'::donor_status ELSE status END,
             deferral_reason = CASE WHEN $5::boolean THEN NULL ELSE deferral_reason END,
             deferral_until = CASE WHEN $5::boolean THEN NULL ELSE deferral_until END,
             total_donations = total_donations + 1,
             updated_at = NOW()
         WHERE id = $1`,
        [
          parsedDonorId,
          shouldAdvanceDates,
          shouldAdvanceDates ? actualDateStr : null,
          nextEligibleStr,
          unlockedTimedDeferral,
        ]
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
      message: `Your donation of 1 unit of ${donation.blood_type} (${component_type}) has been recorded.`,
      meta: {
        donation_id: donation.id,
        blood_type: donation.blood_type,
        component_type,
        units: collectionUnits,
        tti_status: initialTtiStatus,
      },
    });

    return res.status(201).json({
      donation,
      inventory,
      message: isTtiCleared
        ? 'Donation recorded and cleared into available inventory.'
        : 'Donation recorded and placed in TTI quarantine pending lab screening.',
    });
  } catch (err) {
    return next(err);
  }
}

async function listDonations(req, res, next) {
  try {
    const { donor_id, blood_type, component_type, limit = 50 } = req.query;
    const isDonor = req.user.role === 'donor';

    const selectFields = isDonor
      ? 'd.id, d.donor_id, d.blood_bank_id, d.blood_type, d.component_type, d.units, d.donation_type, d.donation_date, d.hemoglobin_reading, d.tti_status, d.created_at, u.full_name AS donor_name, bb.name AS blood_bank_name'
      : 'd.*, u.full_name AS donor_name, bb.name AS blood_bank_name';

    let query = `
      SELECT ${selectFields}
      FROM donations d
      JOIN donors dn ON d.donor_id = dn.id
      JOIN users u ON dn.user_id = u.id
      LEFT JOIN blood_banks bb ON d.blood_bank_id = bb.id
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
    } else {
      const bankRes = await pool.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      if (bankRes.rows.length === 0) {
        throw AppError.forbidden('Blood bank profile not found.');
      }
      params.push(bankRes.rows[0].id);
      query += ` AND d.blood_bank_id = $${params.length}`;

      if (donor_id) {
        const parsedFilterDonorId = parsePositiveInt(donor_id);
        if (!parsedFilterDonorId) {
          throw AppError.badRequest('Invalid donor_id filter.');
        }
        params.push(parsedFilterDonorId);
        query += ` AND d.donor_id = $${params.length}`;
      }
    }

    if (blood_type) {
      if (!VALID_BLOOD_TYPES.includes(blood_type)) {
        throw AppError.badRequest('Invalid blood_type filter.');
      }
      params.push(blood_type);
      query += ` AND d.blood_type = $${params.length}`;
    }

    if (component_type) {
      if (!VALID_COMPONENT_TYPES.includes(component_type)) {
        throw AppError.badRequest('Invalid component_type filter.');
      }
      params.push(component_type);
      query += ` AND d.component_type = $${params.length}`;
    }

    params.push(clampLimit(limit, 50, 100));
    query += ` ORDER BY d.donation_date DESC, d.created_at DESC LIMIT $${params.length}`;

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
      `SELECT d.*, dn.user_id AS donor_user_id, u.full_name AS donor_name,
              bb.name AS blood_bank_name
       FROM donations d
       JOIN donors dn ON d.donor_id = dn.id
       JOIN users u ON dn.user_id = u.id
       LEFT JOIN blood_banks bb ON d.blood_bank_id = bb.id
       WHERE d.id = $1`,
      [donationId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donation not found.');
    }

    const donation = { ...result.rows[0] };
    if (req.user.role === 'donor') {
      if (donation.donor_user_id !== req.user.id) {
        throw AppError.forbidden("Forbidden. Cannot view other donors' donations.");
      }
      delete donation.staff_notes;
    } else if (req.user.role === 'blood_bank_staff') {
      const bankRes = await pool.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      const bankId = bankRes.rows[0]?.id;
      if (!bankId || donation.blood_bank_id !== bankId) {
        throw AppError.forbidden('Forbidden. Donation belongs to another blood bank.');
      }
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
