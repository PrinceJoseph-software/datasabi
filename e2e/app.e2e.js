// End-to-end tests: drive the real app in Chromium.
//   npm run test:e2e
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
// Most tests run with reduced motion so figures are final immediately;
// one test runs with full motion to check the animations themselves.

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

function watch(p) {
  p.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
}

beforeEach(async () => {
  context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The first-visit tour offer has its own tests below; keep it out of the others.
  await context.addInitScript(() => localStorage.setItem('datasabi:tour', 'seen'));
  page = await context.newPage();
  problems = [];
  watch(page);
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
const names = () => page.locator('#results .r-name').evaluateAll((n) => n.map((x) => x.firstChild.textContent));
const heroName = () => page.textContent('#hero .hero-name');
const heroFigure = () => page.textContent('#hero .hero-figures .v');
const rows = () => page.locator('#results li').count();

test('first visit: every network ranked at 1 GB a day', async () => {
  assert.equal(await rows(), 17);
  assert.equal(await heroName(), 'Weekly 7GB');
  assert.match(await page.textContent('#hero .hero-net'), /T2/);
  assert.equal(await heroFigure(), '₦7,500');
  assert.match(await page.textContent('#hero .hero-figures'), /5×/);
  assert.equal(await page.locator('#hero .track-seg').count(), 5);
  assert.equal(await page.locator('#hero .peek').count(), 2, 'runners-up peek out behind the best plan');
  assert.equal(await page.getAttribute('.seg[data-use="1"]', 'aria-pressed'), 'true');
  assert.match(await page.textContent('#checked-label'), /Prices checked 11 Dec 2026/);
  assert.equal(await page.isDisabled('#share'), false);
  assert.equal(await page.isVisible('#clear'), false, 'nothing of your own to remove yet');
  assert.match(await page.textContent('#sum-count'), /17/);
});

test('networks show their logos, and the logos load', async () => {
  assert.equal(await page.locator('#networks .net').count(), 4);
  const logos = await page.$$eval('#networks .net .logo img', (imgs) => imgs.map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.alt })));
  assert.deepEqual(logos.map((l) => l.src), ['mtn', 'airtel', 'glo', 't2'].map((n) => `assets/networks/${n}.webp`));
  for (const l of logos) { assert.ok(l.ok, `${l.src} loaded`); assert.equal(l.alt, '', 'decorative: the name is next to it'); }
});

test('networks: switching one off removes its plans; none shows guidance', async () => {
  await page.click('#networks .net[data-network="T2"]');
  assert.equal(await page.getAttribute('#networks .net[data-network="T2"]', 'aria-pressed'), 'false');
  assert.equal(await rows(), 13);
  assert.equal(await heroName(), 'Weekly 5.9GB', 'next best (Glo) moves up');
  for (const id of ['MTN', 'Airtel', 'Glo']) await page.click(`#networks .net[data-network="${id}"]`);
  assert.equal(await rows(), 0);
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isDisabled('#share'), true);
  await page.click('#all-networks');
  assert.equal(await rows(), 17);
});

test('usage presets, exact amounts and monthly totals', async () => {
  await page.click('.seg[data-use="4"]');
  assert.match(await page.textContent('#mode-note'), /at 4 GB a day/);
  assert.equal(await page.getAttribute('.seg[data-use="4"]', 'aria-pressed'), 'true');
  await page.fill('#daily-use', '24');
  await page.selectOption('#daily-unit', 'GBM');
  // 24 GB a month = 0.8 GB a day = 819 MB a day (1 GB = 1,024 MB).
  assert.match(await page.textContent('#mode-note'), /819 MB a day/);
  assert.equal(await page.locator('.seg[aria-pressed="true"]').count(), 0);
  await page.fill('#daily-use', '-3');
  assert.equal(await page.isVisible('#e-use'), true);
  assert.match(await page.textContent('#mode-note'), /price per GB/, 'invalid use falls back safely');
  assert.match(await page.textContent('#hero .hero-figures'), /Price per GB/);
});

test('period switch changes the comparison window', async () => {
  await page.click('#period label:has-text("7 days")');
  assert.match(await page.textContent('#mode-note'), /over 7 days/);
  assert.match(await page.textContent('#chart-title'), /Cost for 7 days/);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('#mode-note'), /over 14 days/, 'radio group works by keyboard');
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
  assert.equal(await rows(), 17);
});

test('your own bundle joins the ranking and can be edited, removed and restored', async () => {
  await addBundle({ name: 'Promo 30GB', price: 5000, size: 30, days: 30 });
  assert.equal(await rows(), 18);
  assert.equal(await heroName(), 'Promo 30GB', 'a better deal takes the top spot');
  assert.match(await page.textContent('#hero .hero-net'), /Your bundle/);
  assert.match(await page.textContent('#submit'), /Added/, 'button confirms in place');
  assert.equal(await page.isVisible('#clear'), true);
  assert.equal(await page.locator('#results .r-actions').count(), 1, 'only your own bundles are editable');

  await page.click('button[aria-label="Edit Promo 30GB"]');
  assert.equal(await page.textContent('#add-title'), 'Edit your bundle');
  assert.equal(await page.inputValue('#f-price'), '5000');
  await page.fill('#f-price', '9000');
  await page.click('#submit');
  assert.equal(await rows(), 18, 'edit does not add a copy');
  assert.notEqual(await heroName(), 'Promo 30GB', 'now too dear to win');
  await page.click('.toast-action');
  assert.equal(await heroName(), 'Promo 30GB', 'undo restores the edit');

  await page.click('button[aria-label="Remove Promo 30GB"]');
  assert.equal(await rows(), 17);
  await page.click('.toast-action');
  assert.equal(await rows(), 18);
  await page.click('#clear');
  assert.equal(await rows(), 17);
  await page.click('.toast-action');
  assert.equal(await rows(), 18);
});

test('edit: a bundle under 1 GB is loaded back in MB; cancel resets', async () => {
  await addBundle({ name: 'Tiny', price: 100, size: 250, unit: 'MB', days: 1 });
  await page.click('button[aria-label="Edit Tiny"]');
  assert.equal(await page.inputValue('select[name=unit]'), 'MB');
  assert.equal(await page.inputValue('#f-size'), '250');
  await page.click('#cancel-edit');
  assert.equal(await page.textContent('#add-title'), "Add a bundle that isn't listed");
  assert.equal(await page.inputValue('#f-price'), '');
});

test('saved on this device: bundles, usage, period and networks survive a reload', async () => {
  await addBundle({ name: 'Keep me', price: 1000, size: 2, days: 30 });
  await page.click('.seg[data-use="2"]');
  await page.click('#period label:has-text("90 days")');
  await page.click('#networks .net[data-network="Airtel"]');
  await page.reload();
  assert.ok((await names()).includes('Keep me'));
  assert.equal(await page.getAttribute('.seg[data-use="2"]', 'aria-pressed'), 'true');
  assert.equal(await page.isChecked('#period input[value="90"]'), true);
  assert.equal(await page.getAttribute('#networks .net[data-network="Airtel"]', 'aria-pressed'), 'false');
});

test('corrupt saved data does not break the app', async () => {
  await page.evaluate(() => localStorage.setItem('dataer:v1', '{"bundles":[{"price":"x"},{"name":"ok","price":5,"sizeGB":1,"days":1}],"nextId":"bad","networks":"nope"}'));
  await page.reload();
  assert.ok((await names()).includes('ok'));
  assert.equal(await rows(), 18);
  await page.click('button[aria-label="Remove ok"]');
  assert.equal(await rows(), 17, 'repaired ids can be removed');
});

test('share link: copied, opened elsewhere, and asks before replacing', async () => {
  await addBundle({ name: 'Shared deal', price: 2000, size: 10, days: 30 });
  await page.click('#networks .net[data-network="MTN"]');
  await page.click('#share');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(url, /#c=[A-Za-z0-9_-]+$/);
  assert.equal(url.includes('Shared'), false, 'data is encoded, not plain text');

  const other = await browser.newContext({ reducedMotion: 'reduce' });
  const p2 = await other.newPage();
  watch(p2);
  await p2.goto(url);
  assert.equal(await p2.locator('#results li').count(), 12, '11 non-MTN plans + 1 own bundle');
  assert.equal(await p2.getAttribute('#networks .net[data-network="MTN"]', 'aria-pressed'), 'false');
  assert.equal(new URL(p2.url()).hash, '', 'hash is removed after loading');

  await p2.evaluate(() => localStorage.setItem('dataer:v1', JSON.stringify({ bundles: [{ name: 'Mine', price: 1, sizeGB: 1, days: 1 }] })));
  await p2.goto(url.replace('#', '?again#'));
  assert.equal(await p2.isVisible('#share-banner'), true);
  await p2.click('#share-dismiss');
  assert.ok((await p2.locator('#results .r-name').allTextContents()).some((t) => t.startsWith('Mine')));
  await p2.goto(url.replace('#', '?third#'));
  await p2.click('#share-accept');
  assert.ok((await p2.locator('#results .r-name').allTextContents()).some((t) => t.startsWith('Shared deal')));
  await other.close();
});

test('damaged share link is ignored with a message', async () => {
  await page.goto(`${base}?x#c=bm90LXZhbGlk`);
  assert.match(await page.textContent('#toasts'), /damaged/);
  assert.equal(await rows(), 17);
});

test('export CSV downloads the ranked comparison with networks', async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  assert.match(download.suggestedFilename(), /^datasabi-comparison-\d{4}-\d{2}-\d{2}\.csv$/);
  const lines = (await readFile(await download.path(), 'utf8')).trim().split('\r\n');
  assert.equal(lines.length, 18);
  assert.match(lines[0], /^Rank,Network,Bundle/);
  assert.match(lines[1], /^1,T2,Weekly 7GB,1500,/);
});

test('help and tariff dialogs open and close', async () => {
  await page.click('#help-open');
  assert.match(await page.textContent('#help'), /whichever comes first/);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#help'), false);
  await page.click('#tariffs-open');
  const t = await page.textContent('#tariffs');
  for (const word of ['mPulse', 'Kids 9–15', 'XtraValue', 'Unlimited Ultra', '3.07']) assert.ok(t.includes(word), word);
  await page.click('#tariffs [data-close]');
  assert.equal(await page.isVisible('#tariffs'), false);
  await page.click('[data-open="tariffs"]');
  assert.equal(await page.isVisible('#tariffs'), true, 'opens from the facts section too');
});

test('names are shown as text, never run as HTML', async () => {
  await addBundle({ name: '<img src=x onerror="window.hacked=1">', price: 10, size: 1, days: 1 });
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.locator('#results img:not(.logo img)').count(), 0);
  assert.ok((await names()).some((n) => n.includes('<img')));
});

test('keyboard only: add a bundle with Tab and Enter', async () => {
  await page.focus('#f-name');
  await page.keyboard.type('Keys');
  await page.keyboard.press('Tab'); await page.keyboard.type('1000');
  await page.keyboard.press('Tab'); await page.keyboard.type('30');
  await page.keyboard.press('Tab'); await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  assert.ok((await names()).includes('Keys'));
});

test('no horizontal overflow on small phones', async () => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(overflow, 0, `${width}px`);
  }
});

test('full motion: content reveals, figures count up and settle', async () => {
  const ctx = await browser.newContext({ reducedMotion: 'no-preference' });
  const p = await ctx.newPage();
  watch(p);
  await p.goto(base);
  await p.waitForFunction(() => document.body.classList.contains('is-ready'));
  await p.click('.seg[data-use="2"]');
  // Mid-tween the figure is moving; after the tween it lands on the exact value.
  await p.waitForTimeout(1200);
  const v = await p.textContent('#hero .hero-figures .v');
  const expected = await p.evaluate(async () => {
    const { rankBundles } = await import('./src/calc.js');
    const { PLANS } = await import('./src/plans.js');
    return rankBundles(PLANS, { dailyUseGB: 2, periodDays: 30 })[0].period.totalCost;
  });
  assert.equal(v, `₦${expected.toLocaleString('en-NG')}`);
  const opacity = await p.evaluate(() => getComputedStyle(document.querySelector('h1')).opacity);
  assert.equal(opacity, '1');
  await ctx.close();
});

for (const scheme of ['light', 'dark']) {
  test(`accessibility: no axe violations (${scheme})`, async () => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await addBundle({ name: 'Mine', price: 1000, size: 2, days: 30 });
    await page.click('#submit'); // show validation errors too
    // The page's CSP (rightly) blocks injected <script> tags; evaluate runs outside it.
    await page.evaluate(AXE);
    const result = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    const summary = result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    assert.deepEqual(summary, []);
  });
}

// ---------- tour, PWA, privacy, analytics ----------

async function freshPage(opts = {}) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...opts });
  const p = await ctx.newPage();
  watch(p);
  return { ctx, p };
}

test('first visit offers a tour; it walks every step and is not offered again', async () => {
  const { ctx, p } = await freshPage();
  await p.goto(base);
  await p.waitForSelector('.toast-action', { timeout: 4000 });
  assert.match(await p.textContent('#toasts'), /tour/i);
  await p.click('.toast-action');
  const card = p.locator('.tour-card');
  assert.equal(await card.getAttribute('role'), 'dialog');
  const titles = [];
  for (let i = 0; i < 6; i++) {
    titles.push(await p.textContent('#tour-title'));
    assert.match(await p.textContent('.tour-count'), new RegExp(`${i + 1} of 6`));
    await p.click('.tour-next');
  }
  assert.equal(titles.length, 6);
  assert.equal(await p.locator('.tour').count(), 0, 'Done closes the tour');
  await p.reload();
  await p.waitForTimeout(2300);
  assert.equal(await p.locator('.toast-action').count(), 0, 'offered only once');
  await ctx.close();
});

test('tour: keyboard only (arrows, Tab stays inside, Esc closes and restores focus)', async () => {
  await page.click('#help-open');
  await page.click('#help [data-tour]');
  await page.waitForSelector('.tour-card');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('tour-card')), true);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('.tour-count'), /2 of 6/);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('.tour-card')), true, 'focus stays in the tour');
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tour').count(), 0);
});

test('accessibility: no axe violations with the tour open', async () => {
  await page.click('.cta [data-tour]');
  await page.waitForSelector('.tour-card');
  await page.evaluate(AXE);
  const result = await page.evaluate(() => window.axe.run(document.querySelector('.tour'), { resultTypes: ['violations'] }));
  assert.deepEqual(result.violations.map((v) => v.id), []);
});

test('PWA: valid manifest, icons load, and it works offline after one visit', async () => {
  const href = await page.getAttribute('link[rel=manifest]', 'href');
  const manifest = await (await page.request.get(base + href)).json();
  assert.equal(manifest.short_name, 'DataSabi');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const i of manifest.icons) assert.equal((await page.request.get(base + i.src)).status(), 200, i.src);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  assert.equal(await heroName(), 'Weekly 7GB', 'the app runs with no connection');
  await context.setOffline(false);
});

test('privacy policy: linked from the footer, loads cleanly, passes axe', async () => {
  await page.click('.foot a[href="privacy.html"]');
  await page.waitForURL(/privacy\.html$/);
  assert.match(await page.textContent('h1'), /Your data plans are your business/);
  assert.match(await page.textContent('main'), /no cookies/i);
  await page.evaluate(AXE);
  const result = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  assert.deepEqual(result.violations.map((v) => v.id), []);
});

test('analytics never loads on localhost', async () => {
  const seen = [];
  page.on('request', (r) => { if (r.url().includes('/_vercel/')) seen.push(r.url()); });
  await page.reload();
  await page.waitForTimeout(500);
  assert.deepEqual(seen, []);
  assert.equal(await page.evaluate(() => typeof window.va), 'undefined');
});

test('landing sections: steps, FAQ and call to action', async () => {
  assert.equal(await page.locator('.steps .step').count(), 3);
  assert.ok(await page.locator('.faq details').count() >= 5);
  await page.click('.faq summary >> nth=0');
  assert.equal(await page.locator('.faq details >> nth=0').getAttribute('open'), '');
  await page.click('.cta a[href="#use-section"]');
  assert.match(page.url(), /#use-section$/);
});

test('header: no download button; becomes a floating glass bar on scroll', async () => {
  assert.equal(await page.locator('.topbar #export').count(), 0, 'CSV export lives with the results, not the header');
  assert.equal(await page.locator('.topbar #install').count(), 0, 'install is offered in the page, not the header');
  assert.equal(await page.locator('.topnav button').count(), 3, 'header keeps three actions');
  assert.equal(await page.locator('.results-actions #export').count(), 1);
  assert.equal(await page.getAttribute('.topbar', 'class'), 'topbar');
  await page.evaluate(() => scrollTo(0, 600));
  await page.waitForFunction(() => document.querySelector('.topbar').classList.contains('is-scrolled'));
  const css = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.topbar-inner')); return { radius: s.borderTopLeftRadius, blur: s.backdropFilter || s.webkitBackdropFilter }; });
  assert.equal(css.radius, '22px');
  assert.match(css.blur, /blur/);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => !document.querySelector('.topbar').classList.contains('is-scrolled'));
});

test('privacy page header lines up with the text and fits small phones', async () => {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(base + 'privacy.html');
    const r = await page.evaluate(() => {
      const g = (q) => document.querySelector(q).getBoundingClientRect();
      return { logo: g('.brand').left, text: g('.doc h1').left, btn: g('.pill-back').right, edge: g('.doc .summary').right, overflow: document.documentElement.scrollWidth - innerWidth, text2: document.querySelector('.pill-back').scrollWidth <= document.querySelector('.pill-back').clientWidth };
    });
    assert.ok(Math.abs(r.logo - r.text) <= 2, `${width}px: logo aligned with text`);
    assert.ok(Math.abs(r.btn - r.edge) <= 2, `${width}px: back button aligned with the text column`);
    assert.equal(r.overflow, 0, `${width}px: no sideways scroll`);
    assert.ok(r.text2, `${width}px: button label not clipped`);
  }
});
