const pool = require('../../../../shared/db/pool');
const { parsePositiveInt } = require('../../../../shared/utils/validators');

/**
 * GET /api/donors/:id/health-passport
 * Returns donor's donation timeline with hemoglobin readings and milestone badges.
 */
async function getHealthPassport(req, res) {
  try {
    const donorId = parsePositiveInt(req.params.id);
    if (!donorId) {
      return res.status(400).json({ error: 'Invalid donor ID.' });
    }

    // Get donor info
    const donorResult = await pool.query(
      `SELECT d.*, u.full_name, u.email
       FROM donors d JOIN users u ON d.user_id = u.id
       WHERE d.id = $1`,
      [donorId]
    );

    if (donorResult.rows.length === 0) {
      return res.status(404).json({ error: 'Donor not found.' });
    }

    const donor = donorResult.rows[0];

    // Check access: donors can only see their own
    if (req.user.role === 'donor' && donor.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    // Get donation history with hemoglobin readings
    const donationsResult = await pool.query(
      `SELECT id, blood_type, units, donation_type, donation_date, hemoglobin_reading, staff_notes
       FROM donations
       WHERE donor_id = $1
       ORDER BY donation_date DESC`,
      [donorId]
    );

    // Calculate milestones
    const totalDonations = donor.total_donations || 0;
    const milestones = [
      { threshold: 5, label: 'First Five', description: '15 lives potentially saved', icon: '⭐' },
      { threshold: 10, label: 'Dedicated Donor', description: '30 lives potentially saved', icon: '🌟' },
      { threshold: 25, label: 'Silver Donor', description: '75 lives potentially saved', icon: '🥈' },
      { threshold: 50, label: 'Gold Donor', description: '150 lives potentially saved', icon: '🥇' },
      { threshold: 100, label: 'Platinum Donor', description: '300 lives potentially saved', icon: '💎' },
    ];

    const earnedMilestones = milestones.filter(m => totalDonations >= m.threshold);
    const nextMilestone = milestones.find(m => totalDonations < m.threshold) || null;

    // Hemoglobin trend (for future chart)
    const hemoglobinReadings = donationsResult.rows
      .filter(d => d.hemoglobin_reading)
      .map(d => ({ date: d.donation_date, value: parseFloat(d.hemoglobin_reading) }));

    const isMale = donor.gender && donor.gender.toLowerCase() === 'male';
    const minHemoglobin = isMale ? 13.0 : 12.5;

    // Fetch doctor visits and prescriptions
    const visitsResult = await pool.query(
      `SELECT v.id, v.visit_date, v.doctor_name, v.diagnosis_notes,
              h.name as hospital_name
       FROM doctor_visits v
       LEFT JOIN hospitals h ON v.hospital_id = h.id
       WHERE v.donor_id = $1
       ORDER BY v.visit_date DESC`,
      [donorId]
    );
    const visits = visitsResult.rows;

    if (visits.length > 0) {
      const visitIds = visits.map(v => v.id);
      const scriptsResult = await pool.query(
        `SELECT id, visit_id, medicine_name, dosage, duration, instructions, created_at
         FROM prescriptions
         WHERE visit_id = ANY($1)
         ORDER BY created_at DESC`,
        [visitIds]
      );
      
      const scriptsByVisit = {};
      scriptsResult.rows.forEach(rx => {
        if (!scriptsByVisit[rx.visit_id]) scriptsByVisit[rx.visit_id] = [];
        scriptsByVisit[rx.visit_id].push(rx);
      });

      visits.forEach(v => {
        v.prescriptions = scriptsByVisit[v.id] || [];
      });
    }

    res.json({
      donor: {
        id: donor.id,
        full_name: donor.full_name,
        blood_type: donor.blood_type,
        gender: donor.gender || 'Unknown',
        total_donations: totalDonations,
        last_donation_date: donor.last_donation_date,
        next_eligible_date: donor.next_eligible_date,
        min_hemoglobin: minHemoglobin,
      },
      donations: donationsResult.rows,
      milestones: {
        earned: earnedMilestones,
        next: nextMilestone,
        progress: nextMilestone ? Math.round((totalDonations / nextMilestone.threshold) * 100) : 100,
      },
      hemoglobinReadings,
      doctor_visits: visits,
    });
  } catch (err) {
    console.error('Health passport error:', err);
    res.status(500).json({ error: 'Failed to fetch health passport.' });
  }
}

module.exports = { getHealthPassport };
