/**
 * Eligibility utility — pure functions for donor eligibility calculation.
 * Rule: 56-day (8-week) minimum gap between whole blood donations (WHO + Indian Red Cross standard).
 */

const DONATION_GAP_DAYS = 56;

/**
 * Calculate eligibility based on last donation date.
 * @param {Date|string|null} lastDonationDate - The donor's last donation date
 * @returns {{ eligible: boolean, nextEligibleDate: Date|null, daysRemaining: number }}
 */
function checkEligibility(lastDonationDate) {
  if (!lastDonationDate) {
    return { eligible: true, nextEligibleDate: null, daysRemaining: 0 };
  }

  const lastDate = new Date(lastDonationDate);
  const nextEligible = new Date(lastDate);
  nextEligible.setDate(nextEligible.getDate() + DONATION_GAP_DAYS);

  const now = new Date();
  const diffMs = nextEligible.getTime() - now.getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  return {
    eligible: now >= nextEligible,
    nextEligibleDate: nextEligible,
    daysRemaining,
  };
}

/**
 * Calculate the next eligible date from a donation date.
 * @param {Date|string} donationDate
 * @returns {Date}
 */
function calculateNextEligibleDate(donationDate) {
  const date = new Date(donationDate);
  date.setDate(date.getDate() + DONATION_GAP_DAYS);
  return date;
}

module.exports = {
  DONATION_GAP_DAYS,
  checkEligibility,
  calculateNextEligibleDate,
};
