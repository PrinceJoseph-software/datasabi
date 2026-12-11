// Pure calculation functions for Dataer.
// No DOM access here, so everything can be unit-tested with `node --test`.

export const MB_PER_GB = 1024;
export const DEFAULT_PERIOD_DAYS = 30;

/** Convert a size in MB or GB to GB. */
export function toGB(size, unit) {
  const n = Number(size);
  if (!Number.isFinite(n)) return NaN;
  return unit === 'MB' ? n / MB_PER_GB : n;
}

/**
 * Check a bundle before it is used.
 * Returns a list of problems; an empty list means the bundle is valid.
 */
export function validateBundle({ price, sizeGB, days }) {
  const errors = [];
  if (!(Number(price) > 0)) errors.push('Price must be more than 0.');
  if (!(Number(sizeGB) > 0)) errors.push('Data size must be more than 0.');
  if (!(Number.isInteger(Number(days)) && Number(days) >= 1)) {
    errors.push('Validity must be a whole number of days, at least 1.');
  }
  return errors;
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
 */
export function costForPeriod(bundle, dailyUseGB, periodDays = DEFAULT_PERIOD_DAYS) {
  const { price, sizeGB, days } = bundle;
  const use = Number(dailyUseGB);

  const daysByData = use > 0 ? sizeGB / use : Infinity;
  const lastsDays = Math.min(days, daysByData);
  const purchases = Math.ceil(periodDays / lastsDays - 1e-9);

  // Data that expires unused on each purchase (only when validity ends first).
  const wastedGBPerPurchase = use > 0 && days < daysByData ? sizeGB - use * days : 0;

  return {
    lastsDays,
    limitedBy: days <= daysByData ? 'validity' : 'data',
    purchases,
    totalCost: purchases * price,
    wastedGBPerPurchase,
  };
}

/**
 * Rank bundles from best to worst value.
 * - Without daily use: cheapest per GB first.
 * - With daily use: cheapest total cost for the period first.
 * Ties are broken by cost per GB, then by name, so the order is stable.
 */
export function rankBundles(bundles, { dailyUseGB = 0, periodDays = DEFAULT_PERIOD_DAYS } = {}) {
  const usePeriod = Number(dailyUseGB) > 0;

  const rows = bundles.map((b) => {
    const a = analyseBundle(b);
    return usePeriod ? { ...a, period: costForPeriod(b, dailyUseGB, periodDays) } : a;
  });

  rows.sort((x, y) => {
    if (usePeriod && x.period.totalCost !== y.period.totalCost) {
      return x.period.totalCost - y.period.totalCost;
    }
    if (x.costPerGB !== y.costPerGB) return x.costPerGB - y.costPerGB;
    return String(x.name).localeCompare(String(y.name));
  });

  return rows;
}
