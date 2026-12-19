const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { checkEligibility } = require('../../utils/eligibility');
const {
  parsePositiveInt,
  clampLimit,
  parseValidDate,
  VALID_BLOOD_TYPES,
  VALID_DONOR_STATUSES,
} = require('../../utils/validators');
const { createNotification } = require('../../services/notification.service');

/**
 * Strip internal staff_notes unless the caller is blood_bank_staff.
 */
function sanitizeDonorForRole(donor, role) {
  if (!donor) return donor;
  if (role === 'blood_bank_staff') return donor;
  const sanitized = { ...donor };
  delete sanitized.staff_notes;
  return sanitized;
}

/**
 * Fetch doctor visits with hospital_name and nested prescriptions for a donor.
 */
async function fetchDonorVisits(donorId, db = pool) {
  const visitsResult = await db.query(
    `SELECT v.id, v.donor_id, v.hospital_id, v.visit_date, v.doctor_name, v.diagnosis_notes,
            v.recorded_by, v.created_at, h.hospital_name
     FROM doctor_visits v
     LEFT JOIN hospitals h ON v.hospital_id = h.id
     WHERE v.donor_id = $1
     ORDER BY v.visit_date DESC, v.created_at DESC`,
    [donorId]
  );

  const visits = visitsResult.rows;
  if (visits.length === 0) return visits;

  const visitIds = visits.map((v) => v.id);
  const scriptsResult = await db.query(
    `SELECT id, visit_id, medicine_name, dosage, duration, instructions, created_at
     FROM prescriptions
     WHERE visit_id = ANY($1)
     ORDER BY created_at DESC`,
    [visitIds]
  );

  const scriptsByVisit = new Map();
  for (const rx of scriptsResult.rows) {
    if (!scriptsByVisit.has(rx.visit_id)) {
      scriptsByVisit.set(rx.visit_id, []);
    }
    scriptsByVisit.get(rx.visit_id).push(rx);
  }

  for (const visit of visits) {
    visit.prescriptions = scriptsByVisit.get(visit.id) || [];
  }

  return visits;
}

async function createDonor(req, res, next) {
  try {
    const { blood_type, date_of_birth, address, gender } = req.body || {};
    const userId = req.user.id;

    if (!blood_type || !date_of_birth || !gender || typeof gender !== 'string' || !gender.trim()) {
      throw AppError.badRequest('blood_type, gender, and date_of_birth are required.');
    }

    if (!VALID_BLOOD_TYPES.includes(blood_type)) {
      throw AppError.badRequest('Invalid blood type.', { valid: VALID_BLOOD_TYPES });
    }

    const dob = parseValidDate(date_of_birth);
    if (!dob || dob.getTime() > Date.now()) {
      throw AppError.badRequest('date_of_birth must be a valid date in the past.');
    }

    const existing = await pool.query('SELECT id FROM donors WHERE user_id = $1', [userId]);
    if (existing.rows.length > 0) {
      throw AppError.conflict('Donor profile already exists.');
    }

    const result = await pool.query(
      `INSERT INTO donors (user_id, blood_type, date_of_birth, address, gender, status)
       VALUES ($1, $2, $3, $4, $5, 'pending_review')
       RETURNING *`,
      [
        userId,
        blood_type,
        date_of_birth,
        typeof address === 'string' && address.trim() ? address.trim() : null,
        gender.trim(),
      ]
    );

    return res.status(201).json({ donor: sanitizeDonorForRole(result.rows[0], req.user.role) });
  } catch (err) {
    return next(err);
  }
}

async function getMyDonorProfile(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT d.*, u.email, u.full_name, u.phone, u.abha_id
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.user_id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor profile not found. Complete registration step 2.');
    }

    return res.json({ donor: sanitizeDonorForRole(result.rows[0], req.user.role) });
  } catch (err) {
    return next(err);
  }
}

async function lookupDonor(req, res, next) {
  try {
    const rawQuery = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery) {
      throw AppError.badRequest('Query parameter q (email or ABHA ID) is required.');
    }

    const result = await pool.query(
      `SELECT d.id, u.full_name, d.blood_type, d.status,
              d.last_donation_date, d.next_eligible_date, u.abha_id
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE LOWER(u.email) = LOWER($1) OR u.abha_id = $1
       LIMIT 1`,
      [rawQuery]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    return res.json({ donor: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function listDonors(req, res, next) {
  try {
    const { blood_type, status, search, limit } = req.query;

    if (blood_type && !VALID_BLOOD_TYPES.includes(blood_type)) {
      throw AppError.badRequest('Invalid blood_type filter.');
    }
    if (status && !VALID_DONOR_STATUSES.includes(status)) {
      throw AppError.badRequest('Invalid status filter.');
    }

    let query = `
      SELECT d.*, u.email, u.full_name, u.phone, u.abha_id
      FROM donors d
      JOIN users u ON d.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (blood_type) {
      params.push(blood_type);
      query += ` AND d.blood_type = $${params.length}`;
    }

    if (status) {
      params.push(status);
      query += ` AND d.status = $${params.length}`;
    }

    if (typeof search === 'string' && search.trim()) {
      params.push(`%${search.trim()}%`);
      query += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.abha_id ILIKE $${params.length})`;
    }

    params.push(clampLimit(limit, 50, 100));
    query += ` ORDER BY d.created_at DESC LIMIT $${params.length}`;

    const result = await pool.query(query, params);
    return res.json({ donors: result.rows, count: result.rows.length });
  } catch (err) {
    return next(err);
  }
}

async function getDonor(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const result = await pool.query(
      `SELECT d.*, u.email, u.full_name, u.phone, u.abha_id
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.id = $1`,
      [donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = result.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden. Cannot view other donors.');
    }

    return res.json({ donor: sanitizeDonorForRole(donor, req.user.role) });
  } catch (err) {
    return next(err);
  }
}

async function getEligibility(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const result = await pool.query(
      'SELECT id, user_id, blood_type, status, last_donation_date, next_eligible_date, deferral_reason FROM donors WHERE id = $1',
      [donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = result.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden.');
    }

    if (donor.status === 'deferred') {
      return res.json({
        eligible: false,
        reason: 'deferred',
        deferral_reason: donor.deferral_reason,
        nextEligibleDate: null,
      });
    }

    if (donor.status !== 'eligible') {
      return res.json({
        eligible: false,
        reason: `status_${donor.status}`,
        nextEligibleDate: null,
      });
    }

    const eligibility = checkEligibility(donor.last_donation_date);
    return res.json({
      eligible: eligibility.eligible,
      nextEligibleDate: eligibility.nextEligibleDate,
      daysRemaining: eligibility.daysRemaining,
      lastDonationDate: donor.last_donation_date,
    });
  } catch (err) {
    return next(err);
  }
}

async function approveDonor(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const result = await pool.query(
      `UPDATE donors
       SET status = 'eligible', deferral_reason = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = result.rows[0];
    await createNotification({
      user_id: donor.user_id,
      type: 'donor_approved',
      title: 'You are now eligible to donate!',
      message: 'Your donor profile has been reviewed and approved. You can now schedule a blood donation.',
      meta: { donor_id: donorId },
    });

    return res.json({ donor, message: 'Donor approved and eligible for donation.' });
  } catch (err) {
    return next(err);
  }
}

async function deferDonor(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const deferralReason = typeof req.body?.deferral_reason === 'string' ? req.body.deferral_reason.trim() : '';
    if (!deferralReason) {
      throw AppError.badRequest('deferral_reason is required when deferring a donor.');
    }

    const result = await pool.query(
      `UPDATE donors
       SET status = 'deferred', deferral_reason = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId, deferralReason]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = result.rows[0];
    await createNotification({
      user_id: donor.user_id,
      type: 'donor_deferred',
      title: 'Your donation eligibility has been deferred',
      message: `Your donor profile has been deferred by blood bank staff. Reason: ${deferralReason}`,
      meta: { donor_id: donorId, deferral_reason: deferralReason },
    });

    return res.json({ donor, message: 'Donor deferred.' });
  } catch (err) {
    return next(err);
  }
}

async function updateStaffNotes(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const { staff_notes } = req.body || {};
    const notesValue = typeof staff_notes === 'string' ? staff_notes.trim() : null;

    const result = await pool.query(
      'UPDATE donors SET staff_notes = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [donorId, notesValue]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    return res.json({ donor: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function rateDonor(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const rating = parsePositiveInt(req.body?.rating);
    if (!rating || rating < 1 || rating > 5) {
      throw AppError.badRequest('Rating must be an integer between 1 and 5.');
    }

    const result = await pool.query(
      'UPDATE donors SET staff_rating = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [rating, donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    return res.json({ donor: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function getDoctorVisits(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const donorRes = await pool.query('SELECT id, user_id FROM donors WHERE id = $1', [donorId]);
    if (donorRes.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = donorRes.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden. Cannot view other donors\' visits.');
    }

    const visits = await fetchDonorVisits(donorId);
    return res.json({ visits });
  } catch (err) {
    return next(err);
  }
}

async function addDoctorVisit(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const { doctor_name, diagnosis_notes, prescriptions } = req.body || {};
    const trimmedDoctorName = typeof doctor_name === 'string' ? doctor_name.trim() : '';
    if (!trimmedDoctorName) {
      throw AppError.badRequest('doctor_name is required.');
    }

    const hospRes = await pool.query(
      'SELECT id, hospital_name FROM hospitals WHERE user_id = $1',
      [req.user.id]
    );
    if (hospRes.rows.length === 0) {
      throw AppError.forbidden('Hospital profile not found. Register your hospital first.');
    }
    const hospital = hospRes.rows[0];

    const donorRes = await pool.query('SELECT id, user_id FROM donors WHERE id = $1', [donorId]);
    if (donorRes.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }
    const donor = donorRes.rows[0];

    const { visit, insertedPrescriptions } = await withTransaction(async (client) => {
      const visitResult = await client.query(
        `INSERT INTO doctor_visits (donor_id, hospital_id, doctor_name, diagnosis_notes, recorded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          donorId,
          hospital.id,
          trimmedDoctorName,
          typeof diagnosis_notes === 'string' && diagnosis_notes.trim() ? diagnosis_notes.trim() : null,
          req.user.id,
        ]
      );
      const createdVisit = visitResult.rows[0];

      const rxList = [];
      if (Array.isArray(prescriptions)) {
        for (const rx of prescriptions) {
          const medName = typeof rx?.medicine_name === 'string' ? rx.medicine_name.trim() : '';
          if (!medName) continue;
          const rxRes = await client.query(
            `INSERT INTO prescriptions (visit_id, medicine_name, dosage, duration, instructions)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
              createdVisit.id,
              medName,
              typeof rx.dosage === 'string' && rx.dosage.trim() ? rx.dosage.trim() : null,
              typeof rx.duration === 'string' && rx.duration.trim() ? rx.duration.trim() : null,
              typeof rx.instructions === 'string' && rx.instructions.trim() ? rx.instructions.trim() : null,
            ]
          );
          rxList.push(rxRes.rows[0]);
        }
      }

      return { visit: createdVisit, insertedPrescriptions: rxList };
    });

    await createNotification({
      user_id: donor.user_id,
      type: 'doctor_visit_logged',
      title: 'New Medical Visit Recorded',
      message: `Dr. ${trimmedDoctorName} at ${hospital.hospital_name} logged a consultation on your Health Passport.`,
      meta: { donor_id: donorId, visit_id: visit.id, hospital_id: hospital.id },
    });

    return res.status(201).json({ visit, prescriptions: insertedPrescriptions });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createDonor,
  getMyDonorProfile,
  lookupDonor,
  listDonors,
  getDonor,
  getEligibility,
  approveDonor,
  deferDonor,
  updateStaffNotes,
  rateDonor,
  getDoctorVisits,
  addDoctorVisit,
  sanitizeDonorForRole,
  fetchDonorVisits,
};
