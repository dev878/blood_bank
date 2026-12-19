const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { checkEligibility, autoUnlockExpiredDeferral } = require('../../utils/eligibility');
const {
  parsePositiveInt,
  clampLimit,
  parseCalendarDate,
  toDateString,
  VALID_BLOOD_TYPES,
  VALID_DONOR_STATUSES,
} = require('../../utils/validators');
const { createNotification } = require('../../services/notification.service');

const MIN_DONOR_AGE = 18;
const MAX_DONOR_AGE = 65;
const SCREENING_DEFERRAL_DAYS = 14;

/**
 * Strip dormant staff_rating unconditionally and strip internal staff_notes
 * unless the caller is blood_bank_staff from the owning blood bank.
 */
function sanitizeDonorForRole(donor, role, callerBloodBankId = null) {
  if (!donor) return donor;
  const sanitized = { ...donor };
  delete sanitized.staff_rating;

  const isStaff = role === 'blood_bank_staff';
  const foreignBankNote =
    Boolean(sanitized.staff_notes_bank_id) &&
    (!callerBloodBankId || sanitized.staff_notes_bank_id !== callerBloodBankId);

  if (!isStaff || foreignBankNote) {
    delete sanitized.staff_notes;
  }
  return sanitized;
}

async function getOptionalBloodBankId(userId, db = pool) {
  const res = await db.query('SELECT id FROM blood_banks WHERE user_id = $1', [userId]);
  return res.rows[0]?.id ?? null;
}

function calculateAgeUtc(dobUtc, todayUtc = new Date()) {
  let age = todayUtc.getUTCFullYear() - dobUtc.getUTCFullYear();
  const monthDiff = todayUtc.getUTCMonth() - dobUtc.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && todayUtc.getUTCDate() < dobUtc.getUTCDate())) {
    age -= 1;
  }
  return age;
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

    const dob = parseCalendarDate(date_of_birth);
    const now = new Date();
    if (!dob || dob.getTime() > now.getTime()) {
      throw AppError.badRequest('date_of_birth must be a valid calendar date in the past (YYYY-MM-DD).');
    }

    const age = calculateAgeUtc(dob, now);
    if (age < MIN_DONOR_AGE || age > MAX_DONOR_AGE) {
      throw AppError.badRequest(
        `Donor age must be between ${MIN_DONOR_AGE} and ${MAX_DONOR_AGE} years.`
      );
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
        toDateString(dob),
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

    const donor = await autoUnlockExpiredDeferral(result.rows[0], pool);
    return res.json({ donor: sanitizeDonorForRole(donor, req.user.role) });
  } catch (err) {
    return next(err);
  }
}

async function submitScreening(req, res, next) {
  try {
    const rawAnswers = req.body?.answers;
    if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
      throw AppError.badRequest('answers object is required.');
    }

    const requiredKeys = [
      'weightOk',
      'recentFeverOrInfection',
      'recentSurgeryOrTattoo',
      'onAntibioticsOrMeds',
      'feelWellToday',
    ];
    for (const key of requiredKeys) {
      if (typeof rawAnswers[key] !== 'boolean') {
        throw AppError.badRequest(`answers.${key} must be a boolean.`);
      }
    }

    const normalizedAnswers = {
      weightOk: rawAnswers.weightOk,
      recentFeverOrInfection: rawAnswers.recentFeverOrInfection,
      recentSurgeryOrTattoo: rawAnswers.recentSurgeryOrTattoo,
      onAntibioticsOrMeds: rawAnswers.onAntibioticsOrMeds,
      feelWellToday: rawAnswers.feelWellToday,
    };

    const hasContraindication =
      normalizedAnswers.recentFeverOrInfection ||
      normalizedAnswers.recentSurgeryOrTattoo ||
      normalizedAnswers.onAntibioticsOrMeds;

    const screeningPassed =
      normalizedAnswers.weightOk &&
      normalizedAnswers.feelWellToday &&
      !hasContraindication;

    const donorRes = await pool.query('SELECT * FROM donors WHERE user_id = $1', [req.user.id]);
    if (donorRes.rows.length === 0) {
      throw AppError.notFound('Donor profile not found.');
    }

    let donor = await autoUnlockExpiredDeferral(donorRes.rows[0], pool);

    let updateRes;
    if (hasContraindication) {
      const deferUntil = new Date();
      deferUntil.setUTCDate(deferUntil.getUTCDate() + SCREENING_DEFERRAL_DAYS);
      const deferUntilStr = toDateString(deferUntil);
      const deferReason = `Pre-donation health screening contraindication (${SCREENING_DEFERRAL_DAYS}-day temporary deferral).`;

      updateRes = await pool.query(
        `UPDATE donors
         SET screening_answers = $2::jsonb,
             screening_passed = FALSE,
             last_screened_at = NOW(),
             status = 'deferred',
             deferral_until = $3,
             deferral_reason = $4,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [donor.id, JSON.stringify(normalizedAnswers), deferUntilStr, deferReason]
      );
    } else {
      updateRes = await pool.query(
        `UPDATE donors
         SET screening_answers = $2::jsonb,
             screening_passed = $3,
             last_screened_at = NOW(),
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [donor.id, JSON.stringify(normalizedAnswers), screeningPassed]
      );
    }

    const updatedDonor = updateRes.rows[0] || donor;
    return res.json({
      donor: sanitizeDonorForRole(updatedDonor, req.user.role),
      screening_passed: screeningPassed,
      deferred: hasContraindication,
    });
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
              d.last_donation_date, d.next_eligible_date, d.deferral_until,
              d.screening_passed, u.abha_id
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

    const callerBloodBankId = await getOptionalBloodBankId(req.user.id);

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
    const donors = result.rows.map((row) =>
      sanitizeDonorForRole(row, req.user.role, callerBloodBankId)
    );
    return res.json({ donors, count: donors.length });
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

    let donor = result.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden. Cannot view other donors.');
    }

    donor = await autoUnlockExpiredDeferral(donor, pool);
    const callerBloodBankId =
      req.user.role === 'blood_bank_staff' ? await getOptionalBloodBankId(req.user.id) : null;

    return res.json({ donor: sanitizeDonorForRole(donor, req.user.role, callerBloodBankId) });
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
      `SELECT id, user_id, blood_type, status, last_donation_date, next_eligible_date,
              deferral_reason, deferral_until, screening_passed, last_screened_at
       FROM donors WHERE id = $1`,
      [donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    let donor = result.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden.');
    }

    donor = await autoUnlockExpiredDeferral(donor, pool);

    if (donor.status === 'deferred') {
      return res.json({
        eligible: false,
        reason: 'deferred',
        deferral_reason: donor.deferral_reason,
        deferral_until: donor.deferral_until || null,
        nextEligibleDate: donor.deferral_until || null,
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
      screening_passed: Boolean(donor.screening_passed),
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
       SET status = 'eligible', deferral_reason = NULL, deferral_until = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const callerBloodBankId = await getOptionalBloodBankId(req.user.id);
    const donor = sanitizeDonorForRole(result.rows[0], req.user.role, callerBloodBankId);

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

    const rawReason =
      typeof req.body?.reason === 'string'
        ? req.body.reason
        : typeof req.body?.deferral_reason === 'string'
        ? req.body.deferral_reason
        : '';
    const deferralReason = rawReason.trim();
    if (!deferralReason) {
      throw AppError.badRequest('reason (or deferral_reason) is required when deferring a donor.');
    }

    let deferralUntil = null;
    const rawDays = req.body?.deferral_days;
    if (rawDays !== undefined && rawDays !== null && rawDays !== '') {
      const days = parsePositiveInt(rawDays);
      if (!days || days > 3650) {
        throw AppError.badRequest('deferral_days must be an integer between 1 and 3650.');
      }
      const until = new Date();
      until.setUTCDate(until.getUTCDate() + days);
      deferralUntil = toDateString(until);
    }

    const result = await pool.query(
      `UPDATE donors
       SET status = 'deferred', deferral_reason = $2, deferral_until = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [donorId, deferralReason, deferralUntil]
    );

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const callerBloodBankId = await getOptionalBloodBankId(req.user.id);
    const donor = sanitizeDonorForRole(result.rows[0], req.user.role, callerBloodBankId);

    await createNotification({
      user_id: donor.user_id,
      type: 'donor_deferred',
      title: 'Your donation eligibility has been deferred',
      message: deferralUntil
        ? `Your donor profile is temporarily deferred until ${deferralUntil}. Reason: ${deferralReason}`
        : `Your donor profile has been deferred by blood bank staff. Reason: ${deferralReason}`,
      meta: { donor_id: donorId, deferral_reason: deferralReason, deferral_until: deferralUntil },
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
    if (typeof staff_notes !== 'string') {
      throw AppError.badRequest('staff_notes must be a string.');
    }

    const callerBloodBankId = await getOptionalBloodBankId(req.user.id);
    const trimmedNotes = staff_notes.trim();

    let result;
    if (trimmedNotes === '') {
      // Preserve existing notes when empty string is submitted
      result = await pool.query(
        `UPDATE donors
         SET staff_notes_bank_id = COALESCE(staff_notes_bank_id, $2),
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [donorId, callerBloodBankId]
      );
    } else {
      result = await pool.query(
        `UPDATE donors
         SET staff_notes = $2,
             staff_notes_bank_id = $3,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [donorId, trimmedNotes, callerBloodBankId]
      );
    }

    if (result.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    return res.json({
      donor: sanitizeDonorForRole(result.rows[0], req.user.role, callerBloodBankId),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createDonor,
  getMyDonorProfile,
  submitScreening,
  lookupDonor,
  listDonors,
  getDonor,
  getEligibility,
  approveDonor,
  deferDonor,
  updateStaffNotes,
  sanitizeDonorForRole,
};
