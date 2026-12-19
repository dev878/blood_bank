const pool = require('../../../../shared/db/pool');
const { checkEligibility } = require('../../../../shared/utils/eligibility.utils');
const notify = require('../../../../shared/utils/notify');
const { parsePositiveInt, VALID_BLOOD_TYPES } = require('../../../../shared/utils/validators');

/**
 * POST /api/donors
 * Create donor profile (step 2 of registration). Requires authenticated donor user.
 */
async function createDonor(req, res) {
  try {
    const { blood_type, date_of_birth, address, gender } = req.body;
    const userId = req.user.id;

    if (!blood_type || !date_of_birth || !gender) {
      return res.status(400).json({ error: 'blood_type, gender, and date_of_birth are required.' });
    }

    if (!VALID_BLOOD_TYPES.includes(blood_type)) {
      return res.status(400).json({ error: 'Invalid blood type.', valid: VALID_BLOOD_TYPES });
    }

    // Check if donor profile already exists
    const existing = await pool.query('SELECT id FROM donors WHERE user_id = $1', [userId]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Donor profile already exists.' });
    }

    const result = await pool.query(
      `INSERT INTO donors (user_id, blood_type, date_of_birth, address, gender, status)
       VALUES ($1, $2, $3, $4, $5, 'pending_review')
       RETURNING *`,
      [userId, blood_type, date_of_birth, address || null, gender]
    );

    res.status(201).json({ donor: result.rows[0] });
  } catch (err) {
    console.error('Create donor error:', err);
    res.status(500).json({ error: 'Failed to create donor profile.' });
  }
}

/**
 * GET /api/donors/:id
 * Get donor by ID. Staff can view any donor; donors can view only their own.
 */
async function getDonor(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }

    const result = await pool.query(
      `SELECT d.*, u.email, u.full_name, u.phone
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.id = $1`,
      [donorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = result.rows[0];

    // Donors can only view their own profile
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden. Cannot view other donors.' });
    }

    // Hide staff notes from donors
    if (req.user.role === 'donor') {
      delete donor.staff_notes;
    }

    res.json({ donor });
  } catch (err) {
    console.error('Get donor error:', err);
    res.status(500).json({ error: 'Failed to fetch donor.' });
  }
}

/**
 * GET /api/donors/me
 * Get current donor's own profile by user_id.
 */
async function getMyDonorProfile(req, res) {
  try {
    const result = await pool.query(
      `SELECT d.*, u.email, u.full_name, u.phone
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.user_id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor profile not found. Complete registration step 2.' });
    }

    res.json({ donor: result.rows[0] });
  } catch (err) {
    console.error('Get my donor error:', err);
    res.status(500).json({ error: 'Failed to fetch donor profile.' });
  }
}

/**
 * GET /api/donors
 * List all donors. Staff only.
 */
async function listDonors(req, res) {
  try {
    const { blood_type, status, search } = req.query;

    let query = `
      SELECT d.*, u.email, u.full_name, u.phone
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

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
    }

    query += ' ORDER BY d.created_at DESC';

    const result = await pool.query(query, params);
    res.json({ donors: result.rows, count: result.rows.length });
  } catch (err) {
    console.error('List donors error:', err);
    res.status(500).json({ error: 'Failed to list donors.' });
  }
}

/**
 * GET /api/donors/:id/eligibility
 * Check donor eligibility. Pure read — does not update stored date.
 */
async function getEligibility(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }

    const result = await pool.query(
      'SELECT id, user_id, blood_type, status, last_donation_date, next_eligible_date, deferral_reason FROM donors WHERE id = $1',
      [donorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = result.rows[0];

    // Donors can only check their own eligibility
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    // Deferred donors are never eligible until deferral is lifted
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

    res.json({
      eligible: eligibility.eligible,
      nextEligibleDate: eligibility.nextEligibleDate,
      daysRemaining: eligibility.daysRemaining,
      lastDonationDate: donor.last_donation_date,
    });
  } catch (err) {
    console.error('Eligibility check error:', err);
    res.status(500).json({ error: 'Failed to check eligibility.' });
  }
}

/**
 * PATCH /api/donors/:id/approve
 * Staff approves a donor (sets status to eligible).
 */
async function approveDonor(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }

    const result = await pool.query(
      `UPDATE donors
       SET status = 'eligible', deferral_reason = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = result.rows[0];

    // Fire notification to the donor (non-blocking)
    notify({
      user_id: donor.user_id,
      type: 'donor_approved',
      title: '✅ You are now eligible to donate!',
      message: 'Your donor profile has been reviewed and approved. You can now schedule a blood donation.',
      meta: { donor_id: donorId },
    });

    res.json({ donor, message: 'Donor approved and eligible for donation.' });
  } catch (err) {
    console.error('Approve donor error:', err);
    res.status(500).json({ error: 'Failed to approve donor.' });
  }
}

/**
 * PATCH /api/donors/:id/defer
 * Staff defers a donor with mandatory reason.
 */
async function deferDonor(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }
    const { deferral_reason } = req.body;

    if (!deferral_reason || deferral_reason.trim().length === 0) {
      return res.status(400).json({ error: 'deferral_reason is required when deferring a donor.' });
    }

    const result = await pool.query(
      `UPDATE donors
       SET status = 'deferred', deferral_reason = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId, deferral_reason.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = result.rows[0];

    // Fire notification to the donor (non-blocking)
    notify({
      user_id: donor.user_id,
      type: 'donor_deferred',
      title: '⚠️ Your donation eligibility has been deferred',
      message: `Your donor profile has been deferred by blood bank staff. Reason: ${deferral_reason.trim()}`,
      meta: { donor_id: donorId, deferral_reason: deferral_reason.trim() },
    });

    res.json({ donor, message: 'Donor deferred.' });
  } catch (err) {
    console.error('Defer donor error:', err);
    res.status(500).json({ error: 'Failed to defer donor.' });
  }
}

/**
 * PATCH /api/donors/:id/notes
 * Staff updates internal notes on a donor (not visible to donors or hospitals).
 */
async function updateStaffNotes(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }
    const { staff_notes } = req.body;

    const result = await pool.query(
      `UPDATE donors SET staff_notes = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [donorId, staff_notes]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    res.json({ donor: result.rows[0] });
  } catch (err) {
    console.error('Update notes error:', err);
    res.status(500).json({ error: 'Failed to update notes.' });
  }
}

/**
 * PATCH /api/donors/:id/rating
 * Submit a staff rating (1-5) for a donor.
 */
async function rateDonor(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }
    const rating = parsePositiveInt(req.body?.rating);

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const result = await pool.query(
      `UPDATE donors SET staff_rating = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [rating, donorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    res.json({ donor: result.rows[0] });
  } catch (err) {
    console.error('Rate donor error:', err);
    res.status(500).json({ error: 'Failed to rate donor.' });
  }
}

/**
 * POST /api/donors/:id/visits
 * Add a doctor visit (and optional prescriptions) for a donor.
 */
async function addDoctorVisit(req, res) {
  const client = await pool.connect();
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }
    const { doctor_name, diagnosis_notes, prescriptions } = req.body;
    const userId = req.user.id;

    if (!doctor_name) {
      return res.status(400).json({ error: 'doctor_name is required.' });
    }

    // Find hospital_id from user
    const hosp = await client.query('SELECT id FROM hospitals WHERE user_id = $1', [userId]);
    const hospitalId = hosp.rows.length > 0 ? hosp.rows[0].id : null;

    await client.query('BEGIN');

    const visitResult = await client.query(
      `INSERT INTO doctor_visits (donor_id, hospital_id, doctor_name, diagnosis_notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [donorId, hospitalId, doctor_name, diagnosis_notes || null, userId]
    );
    const visit = visitResult.rows[0];

    const insertedPrescriptions = [];
    if (prescriptions && Array.isArray(prescriptions)) {
      for (const rx of prescriptions) {
        if (!rx.medicine_name) continue;
        const rxRes = await client.query(
          `INSERT INTO prescriptions (visit_id, medicine_name, dosage, duration, instructions)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [visit.id, rx.medicine_name, rx.dosage || null, rx.duration || null, rx.instructions || null]
        );
        insertedPrescriptions.push(rxRes.rows[0]);
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ visit, prescriptions: insertedPrescriptions });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Add visit error:', err);
    res.status(500).json({ error: 'Failed to add doctor visit.' });
  } finally {
    client.release();
  }
}

module.exports = {
  createDonor,
  getDonor,
  getMyDonorProfile,
  listDonors,
  getEligibility,
  approveDonor,
  deferDonor,
  updateStaffNotes,
  rateDonor,
  addDoctorVisit,
};
