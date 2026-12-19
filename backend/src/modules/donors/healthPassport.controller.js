const { pool } = require('../../config/db');
const AppError = require('../../errors/AppError');
const { parsePositiveInt } = require('../../utils/validators');
const { fetchDonorVisits } = require('./donor.controller');

const MILESTONES = [
  { threshold: 5, label: 'First Five', description: '15 lives potentially saved', icon: '⭐' },
  { threshold: 10, label: 'Dedicated Donor', description: '30 lives potentially saved', icon: '🌟' },
  { threshold: 25, label: 'Silver Donor', description: '75 lives potentially saved', icon: '🥈' },
  { threshold: 50, label: 'Gold Donor', description: '150 lives potentially saved', icon: '🥇' },
  { threshold: 100, label: 'Platinum Donor', description: '300 lives potentially saved', icon: '💎' },
];

async function getHealthPassport(req, res, next) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      throw AppError.badRequest('Invalid donor ID.');
    }

    const donorResult = await pool.query(
      `SELECT d.id, d.user_id, d.blood_type, d.gender, d.status, d.total_donations,
              d.last_donation_date, d.next_eligible_date, d.staff_rating,
              u.full_name, u.email, u.abha_id
       FROM donors d
       JOIN users u ON d.user_id = u.id
       WHERE d.id = $1`,
      [donorId]
    );

    if (donorResult.rows.length === 0) {
      throw AppError.notFound('Donor not found.');
    }

    const donor = donorResult.rows[0];
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      throw AppError.forbidden('Forbidden.');
    }

    const isStaff = req.user.role === 'blood_bank_staff';
    const donationColumns = isStaff
      ? 'id, blood_type, units, donation_type, donation_date, hemoglobin_reading, staff_notes'
      : 'id, blood_type, units, donation_type, donation_date, hemoglobin_reading';

    const donationsResult = await pool.query(
      `SELECT ${donationColumns}
       FROM donations
       WHERE donor_id = $1
       ORDER BY donation_date DESC`,
      [donorId]
    );

    const sanitizedDonations = donationsResult.rows.map((row) => {
      if (isStaff) return row;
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

    const visits = await fetchDonorVisits(donorId);

    return res.json({
      donor: {
        id: donor.id,
        full_name: donor.full_name,
        blood_type: donor.blood_type,
        status: donor.status,
        abha_id: donor.abha_id || null,
        gender: donor.gender || 'Unknown',
        total_donations: totalDonations,
        last_donation_date: donor.last_donation_date,
        next_eligible_date: donor.next_eligible_date,
        staff_rating: donor.staff_rating ?? null,
        min_hemoglobin: minHemoglobin,
      },
      donations: sanitizedDonations,
      milestones: {
        earned: earnedMilestones,
        next: nextMilestone,
        progress: nextMilestone ? Math.round((totalDonations / nextMilestone.threshold) * 100) : 100,
      },
      hemoglobinReadings,
      doctor_visits: visits,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getHealthPassport };
