/**
 * Eligibility utility — pure functions for donor eligibility calculation.
 * Rule: 56-day (8-week) minimum gap between whole blood donations (WHO + Indian Red Cross standard).
 */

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

module.exports = {
  DONATION_GAP_DAYS,
  checkEligibility,
  calculateNextEligibleDate,
};
