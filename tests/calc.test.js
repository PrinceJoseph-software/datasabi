import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toGB,
  validateBundle,
  analyseBundle,
  costForPeriod,
  rankBundles,
} from '../src/calc.js';

test('toGB converts MB using 1024 MB per GB', () => {
  assert.equal(toGB(1024, 'MB'), 1);
  assert.equal(toGB(512, 'MB'), 0.5);
  assert.equal(toGB(3, 'GB'), 3);
});

test('validateBundle rejects bad input', () => {
  assert.deepEqual(validateBundle({ price: 1000, sizeGB: 2, days: 30 }), []);
  assert.equal(validateBundle({ price: 0, sizeGB: 2, days: 30 }).length, 1);
  assert.equal(validateBundle({ price: 1000, sizeGB: -1, days: 30 }).length, 1);
  assert.equal(validateBundle({ price: 1000, sizeGB: 2, days: 1.5 }).length, 1);
  assert.equal(validateBundle({ price: 1000, sizeGB: 2, days: 0 }).length, 1);
});

test('analyseBundle works out unit costs', () => {
  const a = analyseBundle({ name: 'A', price: 1000, sizeGB: 2, days: 10 });
  assert.equal(a.costPerGB, 500);
  assert.equal(a.costPerDay, 100);
  assert.equal(a.gbPerDay, 0.2);
});

test('costForPeriod: data runs out before validity', () => {
  // 2 GB at 0.5 GB/day lasts 4 days; 30 days needs 8 purchases.
  const r = costForPeriod({ price: 1000, sizeGB: 2, days: 30 }, 0.5, 30);
  assert.equal(r.lastsDays, 4);
  assert.equal(r.limitedBy, 'data');
  assert.equal(r.purchases, 8);
  assert.equal(r.totalCost, 8000);
  assert.equal(r.wastedGBPerPurchase, 0);
});

test('costForPeriod: validity runs out first and data is wasted', () => {
  // 10 GB for 7 days at 0.5 GB/day: lasts 7 days, 6.5 GB expires each time.
  const r = costForPeriod({ price: 1500, sizeGB: 10, days: 7 }, 0.5, 30);
  assert.equal(r.lastsDays, 7);
  assert.equal(r.limitedBy, 'validity');
  assert.equal(r.purchases, 5);
  assert.equal(r.totalCost, 7500);
  assert.equal(r.wastedGBPerPurchase, 6.5);
});

test('costForPeriod: exact fit does not buy an extra bundle', () => {
  const r = costForPeriod({ price: 3000, sizeGB: 15, days: 30 }, 0.5, 30);
  assert.equal(r.purchases, 1);
});

test('rankBundles: cheapest per GB first without daily use', () => {
  const ranked = rankBundles([
    { name: 'Small', price: 500, sizeGB: 1, days: 7 },
    { name: 'Big', price: 4000, sizeGB: 10, days: 30 },
  ]);
  assert.deepEqual(ranked.map((r) => r.name), ['Big', 'Small']);
});

test('rankBundles: cheapest for the period first with daily use', () => {
  // Low daily use: the big bundle wastes data, the small one is cheaper overall.
  const ranked = rankBundles(
    [
      { name: 'Small', price: 500, sizeGB: 1, days: 30 },
      { name: 'Big', price: 4000, sizeGB: 10, days: 30 },
    ],
    { dailyUseGB: 0.02, periodDays: 30 },
  );
  assert.deepEqual(ranked.map((r) => r.name), ['Small', 'Big']);
  // ...even though Big is cheaper per GB.
  assert.deepEqual(rankBundles(ranked).map((r) => r.name), ['Big', 'Small']);
});

// ---------- added in the v2 review ----------

import { usageToGBPerDay, validateUsage, summarise, LIMITS } from '../src/calc.js';

test('validateBundle reports which field is wrong', () => {
  const errs = validateBundle({ price: '', sizeGB: NaN, days: 0 });
  assert.deepEqual(errs.map((e) => e.field), ['price', 'size', 'days']);
});

test('validateBundle rejects implausible values and long names', () => {
  assert.equal(validateBundle({ price: LIMITS.maxPrice + 1, sizeGB: 1, days: 1 })[0].field, 'price');
  assert.equal(validateBundle({ price: 1, sizeGB: LIMITS.maxSizeGB + 1, days: 1 })[0].field, 'size');
  assert.equal(validateBundle({ price: 1, sizeGB: 1, days: LIMITS.maxDays + 1 })[0].field, 'days');
  assert.equal(validateBundle({ name: 'x'.repeat(41), price: 1, sizeGB: 1, days: 1 })[0].field, 'name');
  assert.deepEqual(validateBundle({ name: 'x'.repeat(40), price: 1, sizeGB: 1, days: 1 }), []);
});

test('toGB treats blank input as missing, not zero', () => {
  assert.ok(Number.isNaN(toGB('', 'GB')));
  assert.ok(Number.isNaN(toGB('abc', 'MB')));
});

test('usageToGBPerDay handles MB, GB and monthly totals', () => {
  assert.equal(usageToGBPerDay(512, 'MB'), 0.5);
  assert.equal(usageToGBPerDay(2, 'GB'), 2);
  assert.equal(usageToGBPerDay(15, 'GBM'), 0.5);
  assert.equal(usageToGBPerDay('', 'MB'), 0);
  assert.equal(usageToGBPerDay(-5, 'MB'), 0);
});

test('validateUsage allows blank and rejects bad amounts', () => {
  assert.equal(validateUsage('', 'MB'), '');
  assert.equal(validateUsage('500', 'MB'), '');
  assert.notEqual(validateUsage('-1', 'MB'), '');
  assert.notEqual(validateUsage('0', 'GB'), '');
  assert.notEqual(validateUsage('2000', 'GB'), '');
});

test('costForPeriod: a bundle longer than the period is prorated, not charged in full', () => {
  // 90-day 30 GB for 9000 at 0.25 GB/day lasts the full 90 days.
  const r = costForPeriod({ price: 9000, sizeGB: 30, days: 90 }, 0.25, 30);
  assert.equal(r.purchases, 1);
  assert.equal(r.prorated, true);
  assert.equal(r.totalCost, 3000);
  assert.equal(r.upfrontCost, 9000);
  // ...so it correctly beats a 30-day bundle at 3500.
  const ranked = rankBundles(
    [{ name: 'Monthly', price: 3500, sizeGB: 10, days: 30 }, { name: 'Quarterly', price: 9000, sizeGB: 30, days: 90 }],
    { dailyUseGB: 0.25, periodDays: 30 },
  );
  assert.equal(ranked[0].name, 'Quarterly');
});

test('costForPeriod: prorating uses when the data runs out, not just validity', () => {
  // 40 GB / 90 days at 1 GB/day: data lasts 40 days, so 30 days costs 30/40 of the price.
  const r = costForPeriod({ price: 8000, sizeGB: 40, days: 90 }, 1, 30);
  assert.equal(r.limitedBy, 'data');
  assert.equal(r.totalCost, 6000);
});

test('costForPeriod: shorter periods change the purchase count', () => {
  const r = costForPeriod({ price: 1500, sizeGB: 6, days: 7 }, 0.5, 7);
  assert.equal(r.purchases, 1);
  assert.equal(r.prorated, false);
  assert.equal(r.totalCost, 1500);
});

test('costForPeriod: cost per GB actually used', () => {
  const r = costForPeriod({ price: 1000, sizeGB: 2, days: 30 }, 0.5, 30);
  assert.equal(r.costPerGBUsed, 8000 / 15);
});

test('rankBundles does not modify its input', () => {
  const input = [
    { name: 'B', price: 4000, sizeGB: 10, days: 30 },
    { name: 'A', price: 500, sizeGB: 1, days: 7 },
  ];
  const copy = structuredClone(input);
  rankBundles(input, { dailyUseGB: 0.3 });
  assert.deepEqual(input, copy);
});

test('rankBundles: exact ties fall back to name order', () => {
  const ranked = rankBundles([
    { name: 'Zed', price: 1000, sizeGB: 2, days: 30 },
    { name: 'Alpha', price: 1000, sizeGB: 2, days: 30 },
  ]);
  assert.deepEqual(ranked.map((r) => r.name), ['Alpha', 'Zed']);
});

test('summarise: savings against the next best and the worst', () => {
  const ranked = rankBundles([
    { name: 'A', price: 3000, sizeGB: 10, days: 30 },
    { name: 'B', price: 4000, sizeGB: 10, days: 30 },
    { name: 'C', price: 6000, sizeGB: 10, days: 30 },
  ]);
  const s = summarise(ranked);
  assert.equal(s.basis, 'perGB');
  assert.equal(s.best.name, 'A');
  assert.equal(s.tiedCount, 1);
  assert.equal(s.savingVsNext, 100);
  assert.equal(s.savingVsNextPct, 25);
  assert.equal(s.savingVsWorst, 300);
  assert.equal(s.savingVsWorstPct, 50);
});

test('summarise: detects ties and empty lists', () => {
  assert.equal(summarise([]), null);
  const s = summarise(rankBundles(
    [{ name: 'A', price: 1000, sizeGB: 2, days: 30 }, { name: 'B', price: 1000, sizeGB: 2, days: 30 }],
    { dailyUseGB: 0.05 },
  ));
  assert.equal(s.basis, 'period');
  assert.equal(s.tiedCount, 2);
  assert.equal(s.savingVsNext, 0);
});
