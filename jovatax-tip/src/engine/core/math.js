// @ts-check

/** Rounds to cents (half away from zero). @param {number} n */
export const round2 = (n) => Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100;

/**
 * Applies a bracket scale. Brackets are cumulative upper bounds.
 * @param {number} amount
 * @param {{ upTo: number, rate: number }[]} brackets
 */
export function applyBrackets(amount, brackets) {
  let remaining = Math.max(0, amount);
  let lower = 0;
  let total = 0;
  const detail = [];
  for (const b of brackets) {
    if (remaining <= 0) break;
    const width = b.upTo - lower;
    const part = Math.min(remaining, width);
    const tax = part * b.rate;
    detail.push({ from: lower, to: lower + part, rate: b.rate, tax: round2(tax) });
    total += tax;
    remaining -= part;
    lower = b.upTo;
  }
  return { total, detail };
}

/** Marginal rate at a given amount. @param {number} amount @param {{ upTo: number, rate: number }[]} brackets */
export function marginalRate(amount, brackets) {
  return (brackets.find((b) => amount < b.upTo) || brackets[brackets.length - 1]).rate;
}

const toDate = (d) => (d instanceof Date ? d : new Date(`${d}T00:00:00Z`));
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y) => (isLeap(y) ? 366 : 365);

/** Days from `date` (included) to 31 December. @param {string} date */
export function daysRemainingInYear(date) {
  const d = toDate(date);
  const end = Date.UTC(d.getUTCFullYear(), 11, 31);
  return Math.round((end - d.getTime()) / 86400000) + 1;
}

/** Number of full years between two ISO dates. @param {string} from @param {string} to */
export function fullYearsBetween(from, to) {
  const a = toDate(from);
  const b = toDate(to);
  let years = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) years -= 1;
  return Math.max(0, years);
}

/** Full months between two ISO dates. @param {string} from @param {string} to */
export function fullMonthsBetween(from, to) {
  const a = toDate(from);
  const b = toDate(to);
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) m -= 1;
  return Math.max(0, m);
}
