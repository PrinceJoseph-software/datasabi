import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANS, NETWORKS, NETWORK_IDS, TARIFFS, LAST_CHECKED, catalogueFor } from '../src/plans.js';
import { validateBundle, rankBundles } from '../src/calc.js';

test('every catalogue plan is a valid bundle on a known network', () => {
  for (const p of PLANS) {
    assert.deepEqual(validateBundle(p), [], p.id);
    assert.ok(NETWORK_IDS.includes(p.network), p.id);
  }
});

test('catalogue ids are unique and the check date is real', () => {
  assert.equal(new Set(PLANS.map((p) => p.id)).size, PLANS.length);
  assert.match(LAST_CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(LAST_CHECKED)));
});

test('each network has plans, a mark colour and tariff notes reference known networks', () => {
  for (const n of NETWORKS) {
    assert.ok(PLANS.some((p) => p.network === n.id), n.id);
    assert.match(n.mark, /^#[0-9A-F]{6}$/i);
  }
  for (const t of TARIFFS) assert.ok(NETWORK_IDS.includes(t.network));
});

test('catalogueFor filters by switched-on networks', () => {
  const only = catalogueFor({ MTN: false, Airtel: false, Glo: false, T2: true });
  assert.ok(only.length > 0);
  assert.ok(only.every((p) => p.network === 'T2'));
  assert.equal(catalogueFor({}).length, 0);
});

test('at 1 GB a day, the T2 weekly 7GB plan is cheapest for 30 days', () => {
  // Guards the headline example used in the docs and the design.
  const ranked = rankBundles(PLANS, { dailyUseGB: 1, periodDays: 30 });
  assert.equal(ranked[0].id, 't2-7gb-7');
  assert.equal(ranked[0].period.totalCost, 7500);
  assert.equal(ranked[0].period.purchases, 5);
});
