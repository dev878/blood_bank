/**
 * Eligibility utility — pure functions for donor eligibility calculation.
 * Rule: 56-day (8-week) minimum gap between whole blood donations (WHO + Indian Red Cross standard).
 */

const { parseCalendarDate, toDateString } = require('./validators');

const DONATION_GAP_DAYS = 56;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Calculate the next eligible date from a donation date (UTC-safe day addition).
 * @param {Date|string} donationDate
 * @returns {Date}
 */
function calculateNextEligibleDate(donationDate) {
  const date = new Date(donationDate);
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + DONATION_GAP_DAYS);
  return next;
}

/**
 * Calculate eligibility based on last donation date relative to referenceDate (defaults to now).
 * @param {Date|string|null} lastDonationDate
 * @param {Date|string} [referenceDate]
 * @returns {{ eligible: boolean, nextEligibleDate: Date|null, daysRemaining: number }}
 */
function checkEligibility(lastDonationDate, referenceDate = new Date()) {
  if (!lastDonationDate) {
    return { eligible: true, nextEligibleDate: null, daysRemaining: 0 };
  }

  const nextEligible = calculateNextEligibleDate(lastDonationDate);
  const now = new Date(referenceDate);
  const diffMs = nextEligible.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffMs / MS_PER_DAY));

  return {
    eligible: now.getTime() >= nextEligible.getTime(),
    nextEligibleDate: nextEligible,
    daysRemaining,
  };
}

/**
 * Check whether a donor's timed deferral has expired (deferral_until strictly < today UTC).
 * @param {{ status?: string, deferral_until?: Date|string|null }} donor
 * @param {Date} [referenceDate]
 * @returns {boolean}
 */
function isTimedDeferralExpired(donor, referenceDate = new Date()) {
  if (!donor || donor.status !== 'deferred' || !donor.deferral_until) {
    return false;
  }
  const untilDate =
    typeof donor.deferral_until === 'string'
      ? parseCalendarDate(donor.deferral_until)
      : new Date(donor.deferral_until);
  if (!untilDate || Number.isNaN(untilDate.getTime())) {
    return false;
  }
  const untilStr = toDateString(untilDate);
  const todayStr = toDateString(new Date(referenceDate));
  return untilStr < todayStr;
}

/**
 * Unlock a donor whose timed deferral has expired, persisting to DB and returning updated copy.
 * @param {object} donor
 * @param {{ query: Function }} db
 * @returns {Promise<object>}
 */
async function autoUnlockExpiredDeferral(donor, db) {
  if (!isTimedDeferralExpired(donor)) return donor;
  await db.query(
    `UPDATE donors
     SET status = 'eligible', deferral_reason = NULL, deferral_until = NULL, updated_at = NOW()
     WHERE id = $1 AND status = 'deferred'`,
    [donor.id]
  );
  return {
    ...donor,
    status: 'eligible',
    deferral_reason: null,
    deferral_until: null,
  };
}

module.exports = {
  DONATION_GAP_DAYS,
  checkEligibility,
  calculateNextEligibleDate,
  isTimedDeferralExpired,
  autoUnlockExpiredDeferral,
};
