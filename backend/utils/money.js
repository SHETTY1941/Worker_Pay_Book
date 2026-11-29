// Money is handled as integer paise internally to avoid floating-point errors
// (0.1 + 0.2 !== 0.3). Rupee values only appear at the API boundary.

const MAX_RUPEES = 10000000; // ₹1 crore — a sanity limit for one salary or transaction

/** True when value is a finite number with at most 2 decimal places. */
function hasAtMostTwoDecimals(value) {
  const scaled = value * 100;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/** Rupees (number, max 2 decimals) -> integer paise. */
function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

/** Integer paise -> rupees number (e.g. 33333 -> 333.33). */
function fromPaise(paise) {
  return paise / 100;
}

/**
 * Integer division rounded half-up, for a non-negative numerator and positive denominator.
 * Pure integer arithmetic, so the result is exact.
 */
function divideRoundHalfUp(numerator, denominator) {
  if (numerator < 0) return -divideRoundHalfUp(-numerator, denominator);
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

module.exports = { MAX_RUPEES, hasAtMostTwoDecimals, toPaise, fromPaise, divideRoundHalfUp };
