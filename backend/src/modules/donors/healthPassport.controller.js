const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { parsePositiveInt } = require('../../utils/validators');
const { autoUnlockExpiredDeferral } = require('../../utils/eligibility');

const MILESTONES = [
  { threshold: 1, label: 'First Drop', description: 'First life-saving blood donation', icon: '🩸' },
  { threshold: 3, label: 'Steady Lifesaver', description: 'Up to 9 lives impacted', icon: '💧' },
  { threshold: 5, label: 'Bronze Guardian', description: 'Up to 15 lives impacted', icon: '🥉' },
  { threshold: 10, label: 'Silver Guardian', description: 'Up to 30 lives impacted', icon: '🥈' },
  { threshold: 25, label: 'Gold Fellow', description: 'Up to 75 lives impacted', icon: '🥇' },
];

async function getHealthPassport(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const donorResult = await pool.query(
      `SELECT d.id, d.user_id, d.blood_type, d.gender, d.status, d.total_donations,
              d.last_donation_date, d.next_eligible_date, d.deferral_until,
              d.screening_passed, d.last_screened_at,
              u.full_name, u.email, u.abha_id
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.id = $1`,
      [donorId]
    );

    if (donorResult.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    let donor = donorResult.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden.');
    }

    donor = await autoUnlockExpiredDeferral(donor, pool);

    const donationsResult = await pool.query(
      `SELECT d.id, d.blood_type, d.component_type, d.units, d.donation_type,
              d.donation_date, d.hemoglobin_reading, d.tti_status,
              bb.name AS blood_bank_name
       FROM donations d
       LEFT JOIN blood_banks bb ON d.blood_bank_id = bb.id
       WHERE d.donor_id = $1
       ORDER BY d.donation_date DESC`,
      [donorId]
    );

    const sanitizedDonations = donationsResult.rows.map((row) => {
      const copy = { ...row };
      delete copy.staff_notes;
      return copy;
    });

    const totalDonations = donor.total_donations || 0;
    const earnedMilestones = MILESTONES.filter((m) => totalDonations >= m.threshold);
    const nextMilestoneRaw = MILESTONES.find((m) => totalDonations < m.threshold) || null;
    const nextMilestone = nextMilestoneRaw
      ? {
          ...nextMilestoneRaw,
          remaining: Math.max(0, nextMilestoneRaw.threshold - totalDonations),
        }
      : null;

    const hemoglobinReadings = sanitizedDonations
      .filter((d) => d.hemoglobin_reading !== null && d.hemoglobin_reading !== undefined)
      .map((d) => ({ date: d.donation_date, value: parseFloat(d.hemoglobin_reading) }));

    const isMale = donor.gender && donor.gender.toLowerCase() === 'male';
    const minHemoglobin = isMale ? 13.0 : 12.5;

    return res.json({
      donor: {
        id: donor.id,
        full_name: donor.full_name,
        blood_type: donor.blood_type,
        status: donor.status,
        abha_id: donor.abha_id || null,
        gender: donor.gender || 'Unknown',
        total_donations: totalDonations,
        last_donation_date: donor.last_donation_date || null,
        next_eligible_date: donor.next_eligible_date || null,
        min_hemoglobin: minHemoglobin,
        deferral_until: donor.deferral_until || null,
        screening_passed: Boolean(donor.screening_passed),
        last_screened_at: donor.last_screened_at || null,
      },
      donations: sanitizedDonations,
      milestones: {
        earned: earnedMilestones,
        next: nextMilestone,
        progress: nextMilestone ? Math.round((totalDonations / nextMilestone.threshold) * 100) : 100,
      },
      hemoglobinReadings,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getHealthPassport, MILESTONES };
