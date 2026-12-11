// Display formatting. Pure functions, no DOM access.

import { MB_PER_GB } from './calc.js';

const nairaWhole = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});
const nairaCents = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₦ amount. Whole naira normally; kobo shown only for small amounts where they matter. */
export function formatMoney(n) {
  if (!Number.isFinite(n)) return '–';
  return Math.abs(n) < 10 && n !== 0 ? nairaCents.format(n) : nairaWhole.format(n);
}

/** Data size: MB below 1 GB, otherwise GB to 2 decimals. */
export function formatGB(gb) {
  if (!Number.isFinite(gb)) return '–';
  if (gb < 1) {
    const mb = Math.round(gb * MB_PER_GB);
    if (mb < MB_PER_GB) return `${mb.toLocaleString('en-NG')} MB`;
  }
  return `${Number(gb.toFixed(2)).toLocaleString('en-NG')} GB`;
}

/** Duration: hours below one day, otherwise days to 1 decimal. */
export function formatDays(d) {
  if (!Number.isFinite(d)) return '–';
  if (d < 1) {
    const h = Math.max(1, Math.round(d * 24));
    if (h < 24) return `${h} hour${h === 1 ? '' : 's'}`;
    return '1 day';
  }
  const n = Number(d.toFixed(1));
  return `${n.toLocaleString('en-NG')} day${n === 1 ? '' : 's'}`;
}

export function formatPercent(p) {
  if (!Number.isFinite(p)) return '–';
  return `${Math.round(p)}%`;
}

/** Name shown for a bundle; falls back to a description when no name was given. */
export function bundleLabel(b) {
  return b.name || `${formatGB(b.sizeGB)} for ${formatDays(b.days)}`;
}
