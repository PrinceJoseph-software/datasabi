import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeState, loadState, saveState, encodeShare, decodeShare, shareFromHash,
  emptyState, STORAGE_KEY, MAX_BUNDLES,
} from '../src/state.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    data,
  };
}

test('sanitizeState returns the empty state for junk', () => {
  for (const junk of [null, undefined, 42, 'x', [], { bundles: 'no' }]) {
    assert.deepEqual(sanitizeState(junk), emptyState());
  }
});

test('sanitizeState drops invalid bundles and trims names', () => {
  const s = sanitizeState({
    bundles: [
      { name: '  Good  ', price: 1000, sizeGB: 2, days: 30, id: 1 },
      { name: 'No price', price: 0, sizeGB: 2, days: 30, id: 2 },
      { name: 'Text price', price: 'abc', sizeGB: 2, days: 30 },
      null,
      { name: 'x'.repeat(80), price: 1, sizeGB: 1, days: 1 },
    ],
  });
  assert.deepEqual(s.bundles.map((b) => b.name), ['Good', 'x'.repeat(40)]);
});

test('sanitizeState repairs missing nextId so bundles can still be removed', () => {
  // Bug in v1: saved data without nextId produced NaN ids that could never be removed.
  const s = sanitizeState({ bundles: [{ name: 'A', price: 1, sizeGB: 1, days: 1 }] });
  assert.equal(s.bundles[0].id, 1);
  assert.equal(s.nextId, 2);
});

test('sanitizeState keeps valid ids and replaces duplicates', () => {
  const s = sanitizeState({
    nextId: 8,
    bundles: [
      { name: 'A', price: 1, sizeGB: 1, days: 1, id: 7 },
      { name: 'B', price: 1, sizeGB: 1, days: 1, id: 7 },
      { name: 'C', price: 1, sizeGB: 1, days: 1, id: -3 },
    ],
  });
  assert.deepEqual(s.bundles.map((b) => b.id), [7, 8, 9]);
  assert.equal(s.nextId, 10);
});

test('sanitizeState validates usage, unit and period', () => {
  const s = sanitizeState({ bundles: [], dailyUse: '-4', dailyUnit: 'TB', periodDays: 45 });
  assert.equal(s.dailyUse, '');
  assert.equal(s.dailyUnit, 'MB');
  assert.equal(s.periodDays, 30);
  const t = sanitizeState({ bundles: [], dailyUse: '1.5', dailyUnit: 'GB', periodDays: 7 });
  assert.equal(t.dailyUse, '1.5');
  assert.equal(t.dailyUnit, 'GB');
  assert.equal(t.periodDays, 7);
});

test('sanitizeState caps the number of bundles', () => {
  const many = Array.from({ length: MAX_BUNDLES + 10 }, () => ({ price: 1, sizeGB: 1, days: 1 }));
  assert.equal(sanitizeState({ bundles: many }).bundles.length, MAX_BUNDLES);
});

test('loadState survives corrupt and blocked storage', () => {
  assert.deepEqual(loadState(memoryStorage({ [STORAGE_KEY]: '{not json' })), emptyState());
  const blocked = { getItem() { throw new Error('denied'); } };
  assert.deepEqual(loadState(blocked), emptyState());
  assert.equal(saveState({ setItem() { throw new Error('full'); } }, emptyState()), false);
});

test('save then load round-trips', () => {
  const store = memoryStorage();
  const s = sanitizeState({ bundles: [{ name: 'A', price: 1000, sizeGB: 2, days: 30 }], dailyUse: '500', periodDays: 14 });
  assert.equal(saveState(store, s), true);
  assert.deepEqual(loadState(store), s);
});

test('share links round-trip, including non-Latin names', () => {
  const s = sanitizeState({
    bundles: [
      { name: 'Ọ̀sẹ̀ 6GB ₦', price: 1500, sizeGB: 6, days: 7 },
      { name: '', price: 350, sizeGB: 0.5, days: 1 },
    ],
    dailyUse: '15', dailyUnit: 'GBM', periodDays: 90,
  });
  const code = encodeShare(s);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const back = decodeShare(code);
  assert.deepEqual(back.bundles.map(({ name, price, sizeGB, days }) => ({ name, price, sizeGB, days })),
    s.bundles.map(({ name, price, sizeGB, days }) => ({ name, price, sizeGB, days })));
  assert.equal(back.dailyUnit, 'GBM');
  assert.equal(back.periodDays, 90);
});

test('decodeShare rejects damaged or hostile links', () => {
  assert.equal(decodeShare(''), null);
  assert.equal(decodeShare('!!!'), null);
  assert.equal(decodeShare('a'.repeat(30000)), null);
  const evil = Buffer.from(JSON.stringify({ v: 1, b: [['<img src=x onerror=alert(1)>', -5, 1, 1]] })).toString('base64url');
  assert.equal(decodeShare(evil), null); // the only bundle is invalid
  const wrongVersion = Buffer.from(JSON.stringify({ v: 9, b: [['A', 1, 1, 1]] })).toString('base64url');
  assert.equal(decodeShare(wrongVersion), null);
});

test('shareFromHash only accepts the expected format', () => {
  assert.equal(shareFromHash('#c=abc_-1'), 'abc_-1');
  assert.equal(shareFromHash('#c=abc"><script>'), '');
  assert.equal(shareFromHash(''), '');
});

// ---------- networks (v3) ----------

import { firstRunState } from '../src/state.js';

test('a first visit starts with every network at 1 GB a day', () => {
  const s = loadState(memoryStorage());
  assert.deepEqual(s, firstRunState());
  assert.equal(s.dailyUse, '1');
  assert.equal(s.dailyUnit, 'GB');
  assert.deepEqual(s.networks, { MTN: true, Airtel: true, Glo: true, T2: true });
});

test('v1 saved data without networks keeps all networks on', () => {
  const s = sanitizeState({ bundles: [{ name: 'Old', price: 1, sizeGB: 1, days: 1, id: 1 }], nextId: 2 });
  assert.deepEqual(s.networks, { MTN: true, Airtel: true, Glo: true, T2: true });
});

test('sanitizeState keeps network switches and ignores junk', () => {
  const s = sanitizeState({ networks: { MTN: false, Glo: 'no', Evil: true } });
  assert.deepEqual(s.networks, { MTN: false, Airtel: true, Glo: true, T2: true });
});

test('share links carry network switches, even with no own bundles', () => {
  const s = sanitizeState({ networks: { MTN: false, Airtel: true, Glo: false, T2: true }, dailyUse: '2', dailyUnit: 'GB' });
  const back = decodeShare(encodeShare(s));
  assert.deepEqual(back.networks, s.networks);
  assert.equal(back.bundles.length, 0);
  // A link with every network off and no bundles has nothing to show.
  const none = sanitizeState({ networks: { MTN: false, Airtel: false, Glo: false, T2: false } });
  assert.equal(decodeShare(encodeShare(none)), null);
});
