// Pure calculation functions for DataSabi.
// No DOM access here, so everything can be unit-tested with `node --test`.

export const MB_PER_GB = 1024;
export const DEFAULT_PERIOD_DAYS = 30;
export const PERIOD_OPTIONS = [7, 14, 30, 90];

// Sanity limits. Real bundles sit far inside these; anything outside is a typo.
export const LIMITS = Object.freeze({
  nameLength: 40,
  maxPrice: 100_000_000,
  maxSizeGB: 1_000_000,
  maxDays: 3650,
  maxDailyUseGB: 1000,
});

// Values closer than this are treated as equal when ranking (money and GB).
const EPSILON = 1e-9;

/** Convert a size in MB or GB to GB. */
export function toGB(size, unit) {
  if (size === '' || size === null || size === undefined) return NaN;
  const n = Number(size);
  if (!Number.isFinite(n)) return NaN;
  return unit === 'MB' ? n / MB_PER_GB : n;
}

/**
 * Convert a usage entry to GB per day.
 * unit: 'MB' (MB a day), 'GB' (GB a day) or 'GBM' (GB a month, spread over 30 days).
 */
export function usageToGBPerDay(value, unit) {
  if (value === '' || value === null || value === undefined) return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unit === 'GBM') return n / DEFAULT_PERIOD_DAYS;
  return toGB(n, unit);
}

/**
 * Check a bundle before it is used.
 * Returns a list of `{ field, message }` problems; an empty list means valid.
 */
export function validateBundle({ name = '', price, sizeGB, days }) {
  const errors = [];
  const p = Number(price);
  const s = Number(sizeGB);
  const d = Number(days);

  if (String(name).trim().length > LIMITS.nameLength) {
    errors.push({ field: 'name', message: `Name must be ${LIMITS.nameLength} characters or fewer.` });
  }
  if (!(p > 0)) errors.push({ field: 'price', message: 'Enter a price above 0.' });
  else if (p > LIMITS.maxPrice) errors.push({ field: 'price', message: 'That price looks too high. Check for an extra zero.' });

  if (!(s > 0)) errors.push({ field: 'size', message: 'Enter a data size above 0.' });
  else if (s > LIMITS.maxSizeGB) errors.push({ field: 'size', message: 'That data size looks too large. Check the unit.' });

  if (!(Number.isInteger(d) && d >= 1)) {
    errors.push({ field: 'days', message: 'Validity must be a whole number of days, at least 1.' });
  } else if (d > LIMITS.maxDays) {
    errors.push({ field: 'days', message: `Validity can be at most ${LIMITS.maxDays} days.` });
  }
  return errors;
}

/** Check a daily-use entry. Blank is allowed (it is optional). Returns a message or ''. */
export function validateUsage(value, unit) {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'Enter an amount above 0, or leave it blank.';
  if (usageToGBPerDay(n, unit) > LIMITS.maxDailyUseGB) return 'That is more than 1,000 GB a day. Check the unit.';
  return '';
}

/** Unit costs for one bundle. */
export function analyseBundle(bundle) {
  const { price, sizeGB, days } = bundle;
  return {
    ...bundle,
    costPerGB: price / sizeGB,
    costPerDay: price / days,
    gbPerDay: sizeGB / days,
  };
}

/**
 * What it costs to stay online for `periodDays` with this bundle,
 * if you use `dailyUseGB` every day and buy it again whenever it runs out.
 *
 * A bundle "runs out" at whichever comes first:
 *   - the validity ends, or
 *   - the data is used up.
 *
 * If one purchase lasts longer than the whole period (for example a 90-day
 * bundle compared over 30 days), only the share of it used in the period is
 * counted, so long bundles are compared fairly with short ones.
 */
export function costForPeriod(bundle, dailyUseGB, periodDays = DEFAULT_PERIOD_DAYS) {
  const { price, sizeGB, days } = bundle;
  const use = Number(dailyUseGB) > 0 ? Number(dailyUseGB) : 0;
  const period = Number(periodDays) > 0 ? Number(periodDays) : DEFAULT_PERIOD_DAYS;

  const daysByData = use > 0 ? sizeGB / use : Infinity;
  const lastsDays = Math.min(days, daysByData);

  let purchases;
  let totalCost;
  let prorated = false;
  if (lastsDays >= period - EPSILON) {
    purchases = 1;
    prorated = lastsDays > period + EPSILON;
    totalCost = prorated ? (price * period) / lastsDays : price;
  } else {
    purchases = Math.ceil(period / lastsDays - EPSILON);
    totalCost = purchases * price;
  }

  // Data that expires unused on each purchase (only when validity ends first).
  const wastedGBPerPurchase = use > 0 && days < daysByData ? sizeGB - use * days : 0;
  const usedGB = use * period;

  return {
    periodDays: period,
    lastsDays,
    limitedBy: days <= daysByData ? 'validity' : 'data',
    purchases,
    prorated,
    upfrontCost: price,
    totalCost,
    costPerGBUsed: usedGB > 0 ? totalCost / usedGB : NaN,
    wastedGBPerPurchase,
  };
}

/** The number a ranking is based on: period cost with usage, otherwise price per GB. */
export function rankingMetric(row) {
  return row.period ? row.period.totalCost : row.costPerGB;
}

/**
 * Rank bundles from best to worst value.
 * - Without daily use: cheapest per GB first.
 * - With daily use: cheapest total cost for the period first.
 * Ties are broken by cost per GB, then by name, so the order is stable.
 * Does not modify the input array.
 */
export function rankBundles(bundles, { dailyUseGB = 0, periodDays = DEFAULT_PERIOD_DAYS } = {}) {
  const usePeriod = Number(dailyUseGB) > 0;

  const rows = bundles.map((b) => {
    const a = analyseBundle(b);
    return usePeriod ? { ...a, period: costForPeriod(b, dailyUseGB, periodDays) } : a;
  });

  rows.sort((x, y) => {
    if (usePeriod) {
      const diff = x.period.totalCost - y.period.totalCost;
      if (Math.abs(diff) > EPSILON) return diff;
    }
    const diff = x.costPerGB - y.costPerGB;
    if (Math.abs(diff) > EPSILON) return diff;
    return String(x.name ?? '').localeCompare(String(y.name ?? ''));
  });

  return rows;
}

/**
 * Headline facts about a ranked list, for the summary panel.
 * Returns null when there is nothing to compare.
 */
export function summarise(ranked) {
  if (!ranked.length) return null;
  const metric = ranked.map(rankingMetric);
  const best = metric[0];
  const bestCount = metric.filter((m) => Math.abs(m - best) <= EPSILON * Math.max(1, best)).length;
  const worst = metric[metric.length - 1];
  const next = ranked.length > bestCount ? metric[bestCount] : null;

  return {
    basis: ranked[0].period ? 'period' : 'perGB',
    count: ranked.length,
    best: ranked[0],
    bestValue: best,
    tiedCount: bestCount,
    savingVsNext: next === null ? 0 : next - best,
    savingVsNextPct: next ? ((next - best) / next) * 100 : 0,
    savingVsWorst: worst - best,
    savingVsWorstPct: worst > 0 ? ((worst - best) / worst) * 100 : 0,
  };
}
