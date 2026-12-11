// CSV export of a ranked comparison. Pure function, no DOM access.

function cell(value) {
  if (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
    return '';
  }
  let text = typeof value === 'number' ? String(Number(value.toFixed(4))) : String(value);
  // Stop spreadsheet apps from running user text as a formula (CSV injection).
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Build a CSV file (as text) from `rankBundles` output.
 * Usage columns are included only when the ranking used daily usage.
 */
export function toCSV(ranked, { periodDays, dailyUseGB = 0 } = {}) {
  const withUse = dailyUseGB > 0;
  const head = [
    'Rank', 'Network', 'Bundle', 'Price (NGN)', 'Data (GB)', 'Validity (days)',
    'Cost per GB (NGN)', 'Cost per day (NGN)', 'Data per day (GB)',
  ];
  if (withUse) {
    head.push(
      `Cost for ${periodDays} days (NGN)`, 'Purchases', 'One purchase lasts (days)',
      'Runs out because of', 'Data expiring unused per purchase (GB)', 'Cost per GB you use (NGN)',
    );
  }

  const lines = [head.map(cell).join(',')];
  ranked.forEach((r, i) => {
    const row = [i + 1, r.network || 'Your bundle', r.name || '', r.price, r.sizeGB, r.days, r.costPerGB, r.costPerDay, r.gbPerDay];
    if (withUse) {
      row.push(
        r.period.totalCost, r.period.purchases, r.period.lastsDays,
        r.period.limitedBy === 'data' ? 'data used up' : 'validity ends',
        r.period.wastedGBPerPurchase, r.period.costPerGBUsed,
      );
    }
    lines.push(row.map(cell).join(','));
  });
  return lines.join('\r\n') + '\r\n';
}
