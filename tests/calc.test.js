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
