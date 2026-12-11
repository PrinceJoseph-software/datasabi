import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatGB, formatDays, formatMoney, bundleLabel } from '../src/format.js';
import { toCSV } from '../src/export.js';
import { rankBundles } from '../src/calc.js';

test('formatGB switches units cleanly at 1 GB', () => {
  assert.equal(formatGB(0.5), '512 MB');
  assert.equal(formatGB(0.9999), '1 GB'); // was "1024 MB" in v1
  assert.equal(formatGB(1), '1 GB');
  assert.equal(formatGB(1.256), '1.26 GB');
  assert.equal(formatGB(NaN), '–');
});

test('formatDays shows hours below a day and never "24 hours"', () => {
  assert.equal(formatDays(0.5), '12 hours');
  assert.equal(formatDays(0.99), '1 day');
  assert.equal(formatDays(1), '1 day');
  assert.equal(formatDays(12.84), '12.8 days');
});

test('formatMoney shows kobo only for small amounts', () => {
  assert.match(formatMoney(3500), /3,500$/);
  assert.doesNotMatch(formatMoney(3500), /\./);
  assert.match(formatMoney(2.5), /2\.50$/);
  assert.equal(formatMoney(Infinity), '–');
});

test('bundleLabel falls back to a description', () => {
  assert.equal(bundleLabel({ name: 'X', sizeGB: 1, days: 1 }), 'X');
  assert.equal(bundleLabel({ name: '', sizeGB: 2, days: 7 }), '2 GB for 7 days');
});

test('toCSV writes a header and one row per bundle', () => {
  const ranked = rankBundles([{ name: 'A', price: 1000, sizeGB: 2, days: 30 }]);
  const lines = toCSV(ranked, { periodDays: 30 }).trim().split('\r\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^Rank,Network,Bundle,Price \(NGN\)/);
  assert.equal(lines[1], '1,Your bundle,A,1000,2,30,500,33.3333,0.0667');
});

test('toCSV includes usage columns only with daily use', () => {
  const ranked = rankBundles([{ name: 'A', price: 1000, sizeGB: 2, days: 30 }], { dailyUseGB: 0.5, periodDays: 30 });
  const csv = toCSV(ranked, { periodDays: 30, dailyUseGB: 0.5 });
  assert.match(csv, /Cost for 30 days \(NGN\)/);
  assert.match(csv, /,8000,8,4,data used up,0,/);
});

test('toCSV escapes quotes and blocks spreadsheet formulas', () => {
  const ranked = rankBundles([
    { name: '=HYPERLINK("http://x")', price: 1, sizeGB: 1, days: 1 },
    { name: 'Comma, "quoted"', price: 2, sizeGB: 1, days: 1 },
  ]);
  const csv = toCSV(ranked, { periodDays: 30 });
  assert.match(csv, /"'=HYPERLINK\(""http:\/\/x""\)"/);
  assert.match(csv, /"Comma, ""quoted"""/);
});

test('toCSV names the network for catalogue plans', () => {
  const ranked = rankBundles([{ name: 'Weekly 7GB', network: 'T2', price: 1500, sizeGB: 7, days: 7 }]);
  assert.match(toCSV(ranked, { periodDays: 30 }), /\r\n1,T2,Weekly 7GB,1500,/);
});
