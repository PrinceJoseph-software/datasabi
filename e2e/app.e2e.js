// End-to-end tests: drive the real app in Chromium.
//   npm run test:e2e
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).

import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { startServer } from '../scripts/serve.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const AXE = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');

let server, browser, base, context, page, problems;

before(async () => {
  server = await startServer(0);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); });

beforeEach(async () => {
  context = await browser.newContext({ acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  page = await context.newPage();
  problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  await page.goto(base);
});
afterEach(async () => {
  assert.deepEqual(problems, [], 'no script errors or CSP violations');
  await context.close();
});

async function addBundle({ name = '', price, size, unit = 'GB', days }) {
  await page.fill('#f-name', name);
  await page.fill('#f-price', String(price));
  await page.fill('#f-size', String(size));
  await page.selectOption('select[name=unit]', unit);
  await page.fill('#f-days', String(days));
  await page.click('#submit');
}
const names = () => page.locator('#results .name').evaluateAll((n) => n.map((x) => x.firstChild.textContent));

test('empty state: guidance shown, actions disabled', async () => {
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isDisabled('#share'), true);
  assert.equal(await page.isDisabled('#export'), true);
  assert.equal(await page.isVisible('#clear'), false);
});

test('validation: each bad field is flagged and focused', async () => {
  await page.click('#submit');
  for (const f of ['price', 'size', 'days']) {
    assert.equal(await page.isVisible(`#e-${f}`), true, `${f} error shown`);
    assert.equal(await page.getAttribute(`#f-${f}`, 'aria-invalid'), 'true');
  }
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-price');
  await page.fill('#f-price', '100');
  assert.equal(await page.isVisible('#e-price'), false, 'error clears while typing');
  await page.fill('#f-size', '1'); await page.fill('#f-days', '1.5');
  await page.click('#submit');
  assert.match(await page.textContent('#e-days'), /whole number/);
  assert.equal(await page.locator('#results li').count(), 0);
});

test('add bundles: ranked by price per GB, best marked, MB converted', async () => {
  await addBundle({ name: 'Small', price: 500, size: 512, unit: 'MB', days: 7 });
  await addBundle({ name: 'Big', price: 4000, size: 10, days: 30 });
  assert.deepEqual(await names(), ['Big', 'Small']);
  assert.match(await page.textContent('#results li.best'), /Best value/);
  assert.match(await page.textContent('#results li:nth-child(2) .sub'), /512 MB/);
  assert.match(await page.textContent('#mode-note'), /price per GB/);
  assert.equal(await page.locator('#chart .bar-row').count(), 2);
  assert.equal(await page.isVisible('#summary'), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'f-name', 'focus returns to the form');
});

test('daily use: re-ranks by period cost, warns about waste and running out', async () => {
  await page.click('#example');
  await page.fill('#daily-use', '800');
  assert.match(await page.textContent('#mode-note'), /over 30 days at 800 MB a day/);
  assert.equal((await names())[0], 'Example: Monthly 25GB');
  assert.match(await page.textContent('#sum-best'), /Monthly 25GB/);
  assert.match(await page.textContent('#sum-save'), /1,000/);
  const monthly10 = page.locator('#results li', { hasText: 'Monthly 10GB' });
  assert.match(await monthly10.textContent(), /data runs out after 12\.8 days/);
  assert.match(await monthly10.textContent(), /3×/);
  const q = page.locator('#results li', { hasText: '90-day 40GB' });
  assert.match(await q.textContent(), /share used in the period/);
});

test('daily use: monthly unit and invalid input', async () => {
  await page.click('#example');
  await page.fill('#daily-use', '24');
  await page.selectOption('#daily-unit', 'GBM');
  // 24 GB a month = 0.8 GB a day = 819 MB a day (1 GB = 1,024 MB).
  assert.match(await page.textContent('#mode-note'), /819 MB a day/);
  await page.fill('#daily-use', '-3');
  assert.equal(await page.isVisible('#e-use'), true);
  assert.match(await page.textContent('#mode-note'), /price per GB/, 'invalid use falls back safely');
});

test('period switch changes the comparison window', async () => {
  await page.click('#example');
  await page.fill('#daily-use', '800');
  await page.click('#period label:has-text("7 days")');
  assert.match(await page.textContent('#mode-note'), /over 7 days/);
  assert.match(await page.textContent('#chart-title'), /Cost for 7 days/);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('#mode-note'), /over 14 days/, 'radio group works by keyboard');
});

test('edit: loads the bundle, saves changes, can be undone or cancelled', async () => {
  await addBundle({ name: 'A', price: 1000, size: 2, days: 30 });
  await page.click('button[aria-label="Edit A"]');
  assert.equal(await page.textContent('#add-title'), 'Edit bundle');
  assert.equal(await page.inputValue('#f-price'), '1000');
  await page.fill('#f-name', 'A2');
  await page.fill('#f-price', '900');
  await page.click('#submit');
  assert.deepEqual(await names(), ['A2']);
  assert.match(await page.textContent('#results .sub'), /900/);
  assert.equal(await page.locator('#results li').count(), 1, 'edit does not add a copy');
  await page.click('.toast-action');
  assert.deepEqual(await names(), ['A']);
  await page.click('button[aria-label="Edit A"]');
  await page.click('#cancel-edit');
  assert.equal(await page.textContent('#add-title'), 'Add a bundle');
  assert.equal(await page.inputValue('#f-price'), '');
});

test('edit: a bundle under 1 GB is loaded back in MB', async () => {
  await addBundle({ name: 'Tiny', price: 100, size: 250, unit: 'MB', days: 1 });
  await page.click('button[aria-label="Edit Tiny"]');
  assert.equal(await page.inputValue('select[name=unit]'), 'MB');
  assert.equal(await page.inputValue('#f-size'), '250');
});

test('remove and clear all can be undone', async () => {
  await page.click('#example');
  await page.click('button[aria-label="Remove Example: Daily 1GB"]');
  assert.equal(await page.locator('#results li').count(), 4);
  await page.click('.toast-action');
  assert.equal(await page.locator('#results li').count(), 5);
  await page.click('#clear');
  assert.equal(await page.isVisible('#empty'), true);
  await page.click('.toast-action');
  assert.equal(await page.locator('#results li').count(), 5);
});

test('saved on this device: survives a reload, including settings', async () => {
  await addBundle({ name: 'Keep me', price: 1000, size: 2, days: 30 });
  await page.fill('#daily-use', '1.5');
  await page.selectOption('#daily-unit', 'GB');
  await page.click('#period label:has-text("90 days")');
  await page.reload();
  assert.deepEqual(await names(), ['Keep me']);
  assert.equal(await page.inputValue('#daily-use'), '1.5');
  assert.equal(await page.inputValue('#daily-unit'), 'GB');
  assert.equal(await page.isChecked('#period input[value="90"]'), true);
});

test('corrupt saved data does not break the app', async () => {
  await page.evaluate(() => localStorage.setItem('dataer:v1', '{"bundles":[{"price":"x"},{"name":"ok","price":5,"sizeGB":1,"days":1}],"nextId":"bad"}'));
  await page.reload();
  assert.deepEqual(await names(), ['ok']);
  await page.click('button[aria-label="Remove ok"]');
  assert.equal(await page.locator('#results li').count(), 0, 'repaired ids can be removed');
});

test('share link: copied, opened elsewhere, and asks before replacing', async () => {
  await page.click('#example');
  await page.fill('#daily-use', '800');
  await page.click('#share');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(url, /#c=[A-Za-z0-9_-]+$/);
  assert.equal(url.includes('Example'), false, 'data is encoded, not plain text');

  // Fresh browser with nothing saved: opens straight away.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(url);
  assert.equal(await p2.locator('#results li').count(), 5);
  assert.equal(await p2.inputValue('#daily-use'), '800');
  assert.equal(new URL(p2.url()).hash, '', 'hash is removed after loading');

  // Someone with their own bundles is asked first.
  await p2.evaluate(() => localStorage.setItem('dataer:v1', JSON.stringify({ bundles: [{ name: 'Mine', price: 1, sizeGB: 1, days: 1 }] })));
  await p2.goto(url.replace('#', '?again#'));
  assert.equal(await p2.isVisible('#share-banner'), true);
  await p2.click('#share-dismiss');
  assert.equal(await p2.locator('#results li').count(), 1);
  await p2.goto(url.replace('#', '?third#'));
  await p2.click('#share-accept');
  assert.equal(await p2.locator('#results li').count(), 5);
  await other.close();
});

test('damaged share link is ignored with a message', async () => {
  await page.goto(`${base}?x#c=bm90LXZhbGlk`);
  assert.match(await page.textContent('#toasts'), /damaged/);
  assert.equal(await page.isVisible('#empty'), true);
});

test('export CSV downloads the ranked comparison', async () => {
  await page.click('#example');
  await page.fill('#daily-use', '800');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  assert.match(download.suggestedFilename(), /^dataer-comparison-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = await readFile(await download.path(), 'utf8');
  const lines = text.trim().split('\r\n');
  assert.equal(lines.length, 6);
  assert.match(lines[1], /^1,Example: Monthly 25GB,6500,/);
});

test('help dialog opens, traps focus and closes with Escape', async () => {
  await page.click('#help-open');
  assert.equal(await page.isVisible('#help'), true);
  assert.match(await page.textContent('#help'), /whichever comes first/);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#help'), false);
  await page.click('#help-open');
  await page.click('#help [data-close]');
  assert.equal(await page.isVisible('#help'), false);
});

test('names are shown as text, never run as HTML', async () => {
  await addBundle({ name: '<img src=x onerror="window.hacked=1">', price: 10, size: 1, days: 1 });
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.locator('#results img').count(), 0);
  assert.match(await page.textContent('#results .name'), /<img/);
});

test('keyboard only: add a bundle with Tab and Enter', async () => {
  await page.focus('#f-name');
  await page.keyboard.type('Keys');
  for (const v of ['1000', '2']) { await page.keyboard.press('Tab'); await page.keyboard.type(v); }
  await page.keyboard.press('Tab'); // unit select
  await page.keyboard.press('Tab');
  await page.keyboard.type('30');
  await page.keyboard.press('Enter');
  assert.deepEqual(await names(), ['Keys']);
});

test('no horizontal overflow on a small phone', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.click('#example');
  await page.fill('#daily-use', '800');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0);
});

for (const scheme of ['light', 'dark']) {
  test(`accessibility: no axe violations (${scheme})`, async () => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.click('#example');
    await page.fill('#daily-use', '800');
    await page.click('#submit'); // show validation errors too
    // The page's CSP (rightly) blocks injected <script> tags; evaluate runs outside it.
    await page.evaluate(AXE);
    const result = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    const summary = result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    assert.deepEqual(summary, []);
  });
}
