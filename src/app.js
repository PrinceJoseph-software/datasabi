import {
  toGB, usageToGBPerDay, validateBundle, validateUsage, rankBundles, rankingMetric, summarise,
} from './calc.js';
import { formatMoney, formatGB, formatDays, formatPercent, bundleLabel } from './format.js';
import {
  loadState, saveState, sanitizeState, emptyState, firstRunState,
  encodeShare, decodeShare, shareFromHash, MAX_BUNDLES, STORAGE_KEY,
} from './state.js';
import { toCSV } from './export.js';
import { startTour, tourSeen, markTourSeen } from './tour.js';
import { NETWORKS, NETWORK_IDS, TARIFFS, LAST_CHECKED, OUT_OF_BUNDLE_NAIRA_PER_MB, catalogueFor, networkById } from './plans.js';

const $ = (id) => document.getElementById(id);
const els = {
  form: $('bundle-form'), formCard: $('form-card'), addTitle: $('add-title'), submit: $('submit'), cancelEdit: $('cancel-edit'),
  dailyUse: $('daily-use'), dailyUnit: $('daily-unit'), useError: $('e-use'), period: $('period'),
  presets: document.querySelectorAll('.seg[data-use]'), networks: $('networks'),
  hero: $('hero'), checkedLabel: $('checked-label'), basisLabel: $('basis-label'),
  results: $('results'), empty: $('empty'), allNetworks: $('all-networks'), clear: $('clear'), modeNote: $('mode-note'),
  summary: $('summary'), chartCard: $('chart-card'), chart: $('chart'), chartTitle: $('chart-title'), chartSub: $('chart-sub'), tooltip: $('tooltip'),
  share: $('share'), exportBtn: $('export'),
  help: $('help'), helpOpen: $('help-open'), tariffs: $('tariffs'), tariffsOpen: $('tariffs-open'), tariffList: $('tariff-list'),
  banner: $('share-banner'), bannerText: $('share-banner-text'), bannerAccept: $('share-accept'), bannerDismiss: $('share-dismiss'),
  live: $('live'), toasts: $('toasts'),
};

const motionOK = () => window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
const SPRING = 'cubic-bezier(0.2, 0.9, 0.25, 1.15)';
const CHART_LIMIT = 8;
const checkedText = new Date(`${LAST_CHECKED}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const storage = (() => { try { return window.localStorage; } catch { return null; } })();
let state = storage ? loadState(storage) : firstRunState();
let editingId = null;
let pendingShare = null;
let lastRanked = [];
let lastHeroKey = '';
let lastPeekKeys = '';
const barWidths = new Map();

// ---------- small helpers ----------

function persist() { if (storage) saveState(storage, state); }
function snapshot() { return structuredClone(state); }
function dailyUseGB() {
  return validateUsage(state.dailyUse, state.dailyUnit) ? 0 : usageToGBPerDay(state.dailyUse, state.dailyUnit);
}
function announce(text) {
  els.live.textContent = '';
  requestAnimationFrame(() => { els.live.textContent = text; });
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(viewBox, className, paths) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  s.setAttribute('class', className);
  s.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}
const ICONS = {
  edit: ['M4 14.5V16h1.5l8.4-8.4-1.5-1.5L4 14.5zM12.4 6.1l1.5 1.5 1.3-1.3a1 1 0 0 0 0-1.5l-.1-.1a1 1 0 0 0-1.4 0l-1.3 1.4z'],
  remove: ['M5 6h10M8 6V4.5h4V6m-6 0 .7 9.5h6.6L14 6'],
  close: ['m5.5 5.5 9 9M14.5 5.5l-9 9'],
};
function icon(name) { return svg('0 0 20 20', 'icon', ICONS[name]); }

const LOGOS = { MTN: 'mtn', Airtel: 'airtel', Glo: 'glo', T2: 't2' };

/** The network's logo, or an iris asterisk for your own bundles. */
function mark(networkId) {
  if (LOGOS[networkId]) {
    const wrap = el('span', 'logo');
    const img = document.createElement('img');
    img.src = `assets/networks/${LOGOS[networkId]}.webp`;
    img.alt = '';
    img.width = 22; img.height = 22;
    img.decoding = 'async';
    wrap.append(img);
    return wrap;
  }
  const m = svg('0 0 14 14', 'mark', ['M7 1.6v10.8M2.3 4.3l9.4 5.4M2.3 9.7l9.4-5.4']);
  const n = networkById(networkId);
  m.style.setProperty('--mark', n ? n.mark : '#A58BFF');
  m.style.setProperty('--mark-light', n ? n.markOnLight : 'var(--iris-text)');
  return m;
}
function networkName(row) { return row.network ? networkById(row.network)?.name ?? row.network : 'Your bundle'; }
function rowKey(row) { return row.source === 'catalogue' ? row.id : `c${row.id}`; }

/** Tween a money figure from its last shown value. */
function countTo(node, value, format = formatMoney) {
  const from = Number(node.dataset.value);
  node.dataset.value = String(value);
  if (!motionOK() || !Number.isFinite(from) || from === value || !Number.isFinite(value)) {
    node.textContent = format(value);
    return;
  }
  const start = performance.now();
  const dur = 750;
  const step = (now) => {
    if (node.dataset.value !== String(value)) return; // a newer tween took over
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(2, -10 * t);
    node.textContent = format(from + (value - from) * (t === 1 ? 1 : eased));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- toasts ----------

function toast(message, { undo, action, onDismiss, duration } = {}) {
  const node = el('div', 'toast night');
  node.setAttribute('role', 'status');
  node.append(el('span', '', message));
  let timer;
  const close = () => { clearTimeout(timer); node.remove(); };
  const act = undo ? { label: 'Undo', run: undo } : action;
  if (act) {
    const btn = el('button', 'toast-action', act.label);
    btn.type = 'button';
    btn.addEventListener('click', () => { close(); act.run(); });
    node.append(btn);
  }
  if (onDismiss) {
    const x = el('button', 'toast-close');
    x.type = 'button';
    x.setAttribute('aria-label', 'Dismiss');
    x.append(icon('close'));
    x.addEventListener('click', () => { close(); onDismiss(); });
    node.append(x);
  }
  els.toasts.replaceChildren(node);
  timer = setTimeout(close, duration ?? (act ? 8000 : 4000));
}

// ---------- data ----------

function allRows() {
  const catalogue = catalogueFor(state.networks);
  const custom = state.bundles.map((b) => ({ ...b, source: 'custom', network: null }));
  return [...catalogue, ...custom];
}

// ---------- render ----------

function render() {
  const use = dailyUseGB();
  const period = state.periodDays;
  const ranked = rankBundles(allRows(), { dailyUseGB: use, periodDays: period });
  lastRanked = ranked;
  const summary = summarise(ranked);
  const has = ranked.length > 0;

  els.empty.hidden = has;
  els.clear.hidden = state.bundles.length === 0;
  els.share.disabled = !has;
  els.exportBtn.disabled = !has;
  els.checkedLabel.textContent = `Prices checked ${checkedText}`;
  els.basisLabel.textContent = use > 0 ? `Your ${period}-day cost at ${formatGB(use)} a day` : 'Ranked by price per GB';
  els.modeNote.textContent = !has
    ? ''
    : use > 0
      ? `What each plan costs over ${period} days at ${formatGB(use)} a day, buying again whenever it runs out.`
      : 'Ranked by price per GB. Pick your data use for the true monthly cost.';

  renderPresets();
  renderHero(ranked, summary, use, period);
  renderSummary(summary, ranked.length > 1, use > 0, period);
  renderChart(ranked, use, period, summary);
  renderList(ranked, use, summary);
}

function renderPresets() {
  for (const b of els.presets) {
    const on = b.dataset.unit === state.dailyUnit && Number(b.dataset.use) === Number(state.dailyUse);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function renderNetworks() {
  els.networks.replaceChildren(...NETWORKS.map((n) => {
    const b = el('button', 'net');
    b.type = 'button';
    b.dataset.network = n.id;
    b.setAttribute('aria-pressed', state.networks[n.id] ? 'true' : 'false');
    b.append(mark(n.id), el('span', '', n.name));
    if (n.note) b.append(el('small', '', n.note));
    b.addEventListener('click', () => {
      state.networks = { ...state.networks, [n.id]: !state.networks[n.id] };
      b.setAttribute('aria-pressed', state.networks[n.id] ? 'true' : 'false');
      persist();
      render();
      announce(`${n.name} plans ${state.networks[n.id] ? 'included' : 'hidden'}.`);
    });
    return b;
  }));
}

function renderHero(ranked, summary, use, period) {
  if (!ranked.length) {
    lastHeroKey = '';
    lastPeekKeys = '';
    const card = el('div', 'night hero-card hero-empty morph-in');
    card.append(el('p', 'hero-name', 'Nothing to compare'), el('p', 'hero-notes', 'Switch on a network or add a bundle of your own.'));
    els.hero.replaceChildren(card);
    return;
  }
  const best = ranked[0];
  const key = rowKey(best);
  const peekRows = ranked.slice(1, 3).reverse(); // 3rd sits behind the 2nd
  const peekKeys = peekRows.map(rowKey).join('|');

  const peeks = peekRows.map((r, i) => {
    const p = el('div', `peek ${peekRows.length === 2 && i === 0 ? 'peek-1' : 'peek-2'}`);
    const left = el('span');
    left.append(mark(r.network), document.createTextNode(`${networkName(r)} · ${bundleLabel(r)}`));
    p.append(left, el('b', 'num', formatMoney(rankingMetric(r))));
    if (peekKeys !== lastPeekKeys && motionOK()) {
      p.classList.add('slide-in');
      p.style.setProperty('--d', `${(peekRows.length - i) * 90}ms`);
    }
    return p;
  });

  const card = el('article', 'night hero-card');
  card.setAttribute('aria-label', 'Best plan for you');
  if (key !== lastHeroKey) card.classList.add('morph-in');

  const top = el('div', 'hero-top');
  const net = el('span', 'hero-net');
  net.append(mark(best.network), document.createTextNode(networkName(best)));
  const tied = summary.tiedCount > 1;
  top.append(net, el('span', 'chip', tied ? `#1 · Joint best of ${summary.tiedCount}` : '#1 · Best value'));
  card.append(top, el('h2', 'hero-name', bundleLabel(best)));

  const figs = el('div', 'hero-figures');
  const left = el('div');
  const right = el('div', 'right');
  const bigLeft = el('p', 'v');
  const bigRight = el('p', 'v');
  // Keep the last value so the number tweens instead of jumping.
  const prevLeft = els.hero.querySelector('.hero-figures .v');
  if (prevLeft) bigLeft.dataset.value = prevLeft.dataset.value;

  const notes = el('div', 'hero-notes');
  if (use > 0) {
    const p = best.period;
    left.append(el('p', 'k', `${period} days cost`), bigLeft);
    right.append(el('p', 'k', 'Purchases'), bigRight);
    bigRight.textContent = p.prorated ? 'Part of 1' : `${p.purchases}×`;
    figs.append(left, right);

    const trackWrap = el('div', 'track-wrap');
    const track = el('div', 'track');
    track.setAttribute('role', 'img');
    const segs = p.prorated ? 1 : Math.min(p.purchases, 31);
    track.setAttribute('aria-label', p.prorated
      ? `One purchase covers the whole ${period} days`
      : `${p.purchases} purchases across ${period} days`);
    for (let i = 0; i < segs; i++) {
      const s = el('span', 'track-seg' + (p.prorated ? ' partial' : ''));
      s.style.setProperty('--n', String(i));
      track.append(s);
    }
    const scale = el('div', 'track-scale');
    scale.append(el('span', '', 'Day 1'), el('span', '', `Lasts ${formatDays(p.lastsDays)} each`), el('span', '', `Day ${period}`));
    trackWrap.append(track, scale);

    const l1 = el('p');
    l1.append(el('strong', '', `${formatMoney(best.costPerGB)} per GB`), document.createTextNode(` · ${formatMoney(p.costPerGBUsed)} per GB you actually use`));
    notes.append(l1);
    if (p.limitedBy === 'data') notes.append(el('p', 'warn', `Data runs out after ${formatDays(p.lastsDays)}, before the ${formatDays(best.days)} validity ends.`));
    else if (p.wastedGBPerPurchase > 0.01) notes.append(el('p', 'warn', `About ${formatGB(p.wastedGBPerPurchase)} expires unused each time.`));
    if (p.prorated) notes.append(el('p', '', `You pay ${formatMoney(p.upfrontCost)} upfront; it lasts ${formatDays(p.lastsDays)}.`));
    notes.append(el('p', '', best.source === 'catalogue' ? 'Confirm the price on *312# before you buy.' : 'Your own bundle.'));
    card.append(figs, trackWrap, notes);
    countTo(bigLeft, p.totalCost);
  } else {
    left.append(el('p', 'k', 'Price per GB'), bigLeft);
    right.append(el('p', 'k', 'Price'), bigRight);
    bigRight.textContent = formatMoney(best.price);
    figs.append(left, right);
    notes.append(el('p', '', `${formatGB(best.sizeGB)} for ${formatDays(best.days)}.`), el('p', '', 'Pick your data use to see what a month really costs.'));
    card.append(figs, notes);
    countTo(bigLeft, best.costPerGB);
  }

  els.hero.replaceChildren(...peeks, card);
  lastHeroKey = key;
  lastPeekKeys = peekKeys;
}

function renderSummary(s, show, isPeriod, period) {
  els.summary.hidden = !show;
  if (!show) return;
  const unit = isPeriod ? ` over ${period} days` : ' per GB';
  const tiedAll = s.tiedCount === s.count;
  countTo($('sum-save'), tiedAll ? 0 : s.savingVsNext);
  $('sum-save-meta').textContent = tiedAll ? 'Every plan costs the same' : `${formatPercent(s.savingVsNextPct)} cheaper${unit}`;
  countTo($('sum-range'), s.savingVsWorst);
  $('sum-range-meta').textContent = `${formatPercent(s.savingVsWorstPct)} cheaper${unit}`;
  countTo($('sum-count'), s.count, (n) => String(Math.round(n)));
  const nets = NETWORK_IDS.filter((id) => state.networks[id]).length;
  const own = state.bundles.length;
  $('sum-count-meta').textContent = `${nets} network${nets === 1 ? '' : 's'}${own ? ` + ${own} of your own` : ''}`;
}

function renderChart(ranked, use, period, summary) {
  const show = ranked.length > 1;
  els.chartCard.hidden = !show;
  if (!show) { els.chart.replaceChildren(); return; }

  const metricName = use > 0 ? `Cost for ${period} days` : 'Price per GB';
  const top = ranked.slice(0, CHART_LIMIT);
  const values = top.map(rankingMetric);
  const max = Math.max(...values);
  els.chartTitle.textContent = `${metricName}, lower is better`;
  els.chartSub.textContent = ranked.length > CHART_LIMIT ? `Top ${CHART_LIMIT} of ${ranked.length} plans` : `All ${ranked.length} plans`;
  els.chart.setAttribute('aria-label', `${metricName} by plan. ${top.map((r, i) => `${networkName(r)} ${bundleLabel(r)}: ${formatMoney(values[i])}`).join('; ')}.`);

  const seen = new Set();
  els.chart.replaceChildren(...top.map((r, i) => {
    const k = rowKey(r);
    seen.add(k);
    const row = el('div', 'bar-row' + (i < summary.tiedCount ? ' is-best' : ''));
    const label = el('span', 'bar-label');
    label.append(mark(r.network), document.createTextNode(`${networkName(r)} ${bundleLabel(r)}`));
    const track = el('span', 'bar-track');
    const bar = el('span', 'bar');
    const w = max > 0 ? Math.max(2, (values[i] / max) * 100) : 0;
    bar.style.setProperty('--w', `${w}%`);
    if (motionOK()) {
      const from = barWidths.has(k) ? barWidths.get(k) : 0;
      if (from !== w) bar.animate([{ width: `${from}%` }, { width: `${w}%` }], { duration: 800, easing: SPRING, delay: i * 35 });
    }
    barWidths.set(k, w);
    track.append(bar);
    row.append(label, track, el('span', 'bar-value', formatMoney(values[i])));

    const tip = [`${networkName(r)} · ${bundleLabel(r)}`, `${metricName}: ${formatMoney(values[i])}`];
    if (r.period) {
      tip.push(r.period.prorated ? `Share of one ${formatMoney(r.price)} purchase` : `${r.period.purchases} × ${formatMoney(r.price)}`);
    } else {
      tip.push(`${formatMoney(r.price)} for ${formatGB(r.sizeGB)}`);
    }
    row.addEventListener('pointerenter', () => showTip(tip));
    row.addEventListener('pointermove', moveTip);
    row.addEventListener('pointerleave', hideTip);
    return row;
  }));
  for (const k of [...barWidths.keys()]) if (!seen.has(k)) barWidths.delete(k);
}

function showTip(lines) {
  els.tooltip.replaceChildren(...lines.map((t, i) => el(i === 0 ? 'strong' : 'span', '', t)));
  els.tooltip.hidden = false;
}
function moveTip(e) {
  const box = els.chartCard.getBoundingClientRect();
  const x = Math.min(e.clientX - box.left + 14, box.width - els.tooltip.offsetWidth - 8);
  els.tooltip.style.setProperty('--x', `${Math.max(8, x)}px`);
  els.tooltip.style.setProperty('--y', `${e.clientY - box.top + 14}px`);
}
function hideTip() { els.tooltip.hidden = true; }

function renderList(ranked, use, summary) {
  // FLIP: remember where each row was, so re-ranking glides instead of jumping.
  const before = new Map();
  for (const li of els.results.children) before.set(li.dataset.key, li.getBoundingClientRect().top);

  const items = ranked.map((r, i) => renderRow(r, i, use, summary));
  els.results.replaceChildren(...items);

  if (!motionOK()) return;
  items.forEach((li, i) => {
    const old = before.get(li.dataset.key);
    if (old === undefined) {
      if (before.size) li.animate([{ opacity: 0, transform: 'scale(0.97)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 500, easing: SPRING });
      else li.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: SPRING, delay: Math.min(i, 12) * 30, fill: 'backwards' });
      return;
    }
    const dy = old - li.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 650, easing: SPRING });
  });
}

function renderRow(r, index, use, summary) {
  const isBest = index < summary.tiedCount && summary.count > 1;
  const custom = r.source === 'custom';
  const li = el('li', 'result' + (isBest ? ' best' : '') + (custom && r.id === editingId ? ' editing' : ''));
  li.dataset.key = rowKey(r);

  li.append(el('span', 'rank', String(index + 1).padStart(2, '0')));

  const main = el('div', 'r-main');
  const net = el('span', 'r-net on-light');
  net.append(mark(r.network), document.createTextNode(networkName(r)));
  const name = el('h3', 'r-name', bundleLabel(r));
  if (isBest) name.append(el('span', 'badge', summary.tiedCount > 1 ? 'Joint best' : 'Best value'));
  const subBits = [formatMoney(r.price), formatGB(r.sizeGB), formatDays(r.days)];
  main.append(net, name, el('p', 'r-sub', subBits.join(' · ') + (r.extra ? ` · ${r.extra}` : '')));

  const cost = el('div', 'r-cost');
  if (use > 0) cost.append(el('span', 'v', formatMoney(r.period.totalCost)), el('span', 'k', `for ${r.period.periodDays} days`));
  else cost.append(el('span', 'v', formatMoney(r.costPerGB)), el('span', 'k', 'per GB'));

  li.append(main, cost);

  const detail = el('div', 'r-detail');
  const info = el('span');
  if (use > 0) {
    const p = r.period;
    if (p.limitedBy === 'data') {
      info.className = 'warn';
      info.textContent = `Runs out in ${formatDays(p.lastsDays)} · buy ${p.purchases}×`;
    } else if (p.wastedGBPerPurchase > 0.01) {
      info.className = 'warn';
      info.textContent = `${formatGB(p.wastedGBPerPurchase)} expires unused${p.purchases > 1 ? ` · buy ${p.purchases}×` : ''}`;
    } else if (p.prorated) {
      info.textContent = `Lasts ${formatDays(p.lastsDays)}: share of one ${formatMoney(p.upfrontCost)} purchase`;
    } else {
      info.textContent = `Buy ${p.purchases}× · ${formatMoney(r.costPerGB)} per GB`;
    }
  } else {
    info.textContent = `${formatMoney(r.costPerDay)} a day · ${formatGB(r.gbPerDay)} a day`;
  }
  detail.append(info);

  if (custom) {
    const actions = el('div', 'r-actions');
    const edit = el('button', 'icon-btn');
    edit.type = 'button';
    edit.setAttribute('aria-label', `Edit ${bundleLabel(r)}`);
    edit.title = 'Edit';
    edit.append(icon('edit'));
    edit.addEventListener('click', () => startEdit(r.id));
    const remove = el('button', 'icon-btn danger');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${bundleLabel(r)}`);
    remove.title = 'Remove';
    remove.append(icon('remove'));
    remove.addEventListener('click', () => removeBundle(r.id));
    actions.append(edit, remove);
    detail.append(actions);
  }
  li.append(detail);
  return li;
}

// ---------- form: add & edit your own bundles ----------

const FIELDS = ['name', 'price', 'size', 'days'];

function showFieldErrors(errors) {
  for (const f of FIELDS) {
    const input = els.form.elements[f];
    const msg = $(`e-${f}`);
    const err = errors.find((e) => e.field === f);
    input.setAttribute('aria-invalid', err ? 'true' : 'false');
    msg.textContent = err ? err.message : '';
    msg.hidden = !err;
  }
  const first = errors[0] && els.form.elements[errors[0].field];
  if (first) first.focus();
}

function readForm() {
  const data = new FormData(els.form);
  return {
    name: String(data.get('name') || '').trim(),
    price: data.get('price') === '' ? NaN : Number(data.get('price')),
    sizeGB: toGB(data.get('size'), data.get('unit')),
    days: data.get('days') === '' ? NaN : Number(data.get('days')),
  };
}

function setFormMode(id) {
  editingId = id;
  const editing = id !== null;
  els.addTitle.textContent = editing ? 'Edit your bundle' : "Add a bundle that isn't listed";
  els.submit.querySelector('.btn-label').textContent = editing ? 'Save changes' : 'Add bundle';
  els.cancelEdit.hidden = !editing;
  els.formCard.classList.toggle('is-editing', editing);
}

function resetForm() {
  els.form.reset();
  showFieldErrors([]);
  setFormMode(null);
}

/** "Go!" → "Done!": the submit button confirms in place, then settles back. */
function confirmButton(text) {
  const label = els.submit.querySelector('.btn-label');
  const original = label.textContent;
  els.submit.classList.add('is-done');
  label.textContent = text;
  if (motionOK()) label.animate([{ transform: 'translateY(8px) scale(0.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: SPRING });
  setTimeout(() => {
    els.submit.classList.remove('is-done');
    if (label.textContent === text) label.textContent = original;
  }, 1200);
}

function startEdit(id) {
  const b = state.bundles.find((x) => x.id === id);
  if (!b) return;
  resetForm();
  setFormMode(id);
  const f = els.form.elements;
  f.name.value = b.name;
  f.price.value = b.price;
  const inMB = b.sizeGB < 1;
  f.unit.value = inMB ? 'MB' : 'GB';
  f.size.value = inMB ? Number((b.sizeGB * 1024).toFixed(3)) : Number(b.sizeGB.toFixed(6));
  f.days.value = b.days;
  render();
  els.formCard.scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: 'nearest' });
  f.price.focus();
  announce(`Editing ${bundleLabel(b)}.`);
}

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const bundle = readForm();
  const errors = validateBundle(bundle);
  showFieldErrors(errors);
  if (errors.length) {
    announce(errors.map((x) => x.message).join(' '));
    return;
  }
  if (editingId !== null) {
    const before = snapshot();
    state.bundles = state.bundles.map((x) => (x.id === editingId ? { ...bundle, id: x.id } : x));
    persist();
    resetForm();
    render();
    confirmButton('Saved');
    toast(`Saved changes to ${bundleLabel(bundle)}.`, { undo: () => restore(before) });
    announce(`Saved changes to ${bundleLabel(bundle)}.`);
    return;
  }
  if (state.bundles.length >= MAX_BUNDLES) {
    showFieldErrors([{ field: 'name', message: `You can add up to ${MAX_BUNDLES} bundles. Remove one first.` }]);
    return;
  }
  state.bundles.push({ ...bundle, id: state.nextId++ });
  persist();
  resetForm();
  els.form.elements.name.focus();
  render();
  confirmButton('Added');
  const rank = lastRanked.findIndex((r) => r.source === 'custom' && r.id === state.nextId - 1) + 1;
  announce(`Added ${bundleLabel(bundle)}. It ranks number ${rank} of ${lastRanked.length}.`);
});

els.form.addEventListener('input', (e) => {
  const name = e.target.name === 'unit' ? 'size' : e.target.name;
  const msg = $(`e-${name}`);
  if (msg && !msg.hidden) {
    msg.hidden = true;
    els.form.elements[name].setAttribute('aria-invalid', 'false');
  }
});

els.cancelEdit.addEventListener('click', () => {
  resetForm();
  render();
  announce('Edit cancelled.');
});

// ---------- remove, clear, undo ----------

function restore(saved) {
  state = saved;
  persist();
  syncControls();
  render();
  announce('Change undone.');
}

function removeBundle(id) {
  const b = state.bundles.find((x) => x.id === id);
  if (!b) return;
  const before = snapshot();
  state.bundles = state.bundles.filter((x) => x.id !== id);
  if (editingId === id) resetForm();
  persist();
  render();
  toast(`Removed ${bundleLabel(b)}.`, { undo: () => restore(before) });
  announce(`Removed ${bundleLabel(b)}.`);
  $('results-title').focus();
}

els.clear.addEventListener('click', () => {
  const before = snapshot();
  const n = state.bundles.length;
  state.bundles = [];
  resetForm();
  persist();
  render();
  toast(`Removed ${n} of your bundle${n === 1 ? '' : 's'}.`, { undo: () => restore(before) });
  announce(`Removed ${n} bundles.`);
  $('results-title').focus();
});

els.allNetworks.addEventListener('click', () => {
  state.networks = Object.fromEntries(NETWORK_IDS.map((id) => [id, true]));
  persist();
  renderNetworks();
  render();
  announce('All networks included.');
});

// ---------- usage & period ----------

function onUseChange() {
  state.dailyUse = els.dailyUse.value;
  state.dailyUnit = els.dailyUnit.value;
  const msg = validateUsage(state.dailyUse, state.dailyUnit);
  els.useError.textContent = msg;
  els.useError.hidden = !msg;
  els.dailyUse.setAttribute('aria-invalid', msg ? 'true' : 'false');
  persist();
  render();
}
els.dailyUse.addEventListener('input', onUseChange);
els.dailyUnit.addEventListener('change', onUseChange);

for (const b of els.presets) {
  b.addEventListener('click', () => {
    els.dailyUse.value = b.dataset.use;
    els.dailyUnit.value = b.dataset.unit;
    onUseChange();
    announce(`Using ${b.textContent} a day.`);
  });
}

els.period.addEventListener('change', (e) => {
  state.periodDays = Number(e.target.value);
  persist();
  render();
  announce(`Comparing over ${state.periodDays} days.`);
});

function syncControls() {
  els.dailyUse.value = state.dailyUse;
  els.dailyUnit.value = state.dailyUnit;
  for (const r of els.period.querySelectorAll('input')) r.checked = Number(r.value) === state.periodDays;
  renderNetworks();
}

// ---------- share & export ----------

els.share.addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#c=${encodeShare(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied. Anyone with it sees this comparison.');
  } catch {
    history.replaceState(null, '', url);
    toast('Copy the link from your address bar to share this comparison.');
  }
});

els.exportBtn.addEventListener('click', () => {
  const csv = toCSV(lastRanked, { periodDays: state.periodDays, dailyUseGB: dailyUseGB() });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `datasabi-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Comparison exported as CSV.');
});

function applyShared(shared) {
  const before = snapshot();
  state = sanitizeState(shared);
  persist();
  syncControls();
  resetForm();
  render();
  toast('Opened a shared comparison.', { undo: () => restore(before) });
}

function checkShareLink() {
  const code = shareFromHash(location.hash);
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  const shared = decodeShare(code);
  if (!shared) {
    toast('That share link is incomplete or damaged, so it was ignored.');
    return;
  }
  if (!state.bundles.length) {
    applyShared(shared);
    return;
  }
  pendingShare = shared;
  els.bannerText.textContent = `Someone shared a comparison. Open it in place of your ${state.bundles.length} saved bundle${state.bundles.length === 1 ? '' : 's'}?`;
  els.banner.hidden = false;
}

els.bannerAccept.addEventListener('click', () => {
  els.banner.hidden = true;
  if (pendingShare) applyShared(pendingShare);
  pendingShare = null;
});
els.bannerDismiss.addEventListener('click', () => {
  els.banner.hidden = true;
  pendingShare = null;
  toast('Kept your own comparison.');
});
window.addEventListener('hashchange', checkShareLink);

// ---------- dialogs ----------

function renderTariffs() {
  els.tariffList.replaceChildren(...TARIFFS.map((t) => {
    const box = el('article', 'tariff');
    const head = el('div', 'tariff-head');
    const h = el('h3');
    h.append(mark(t.network), document.createTextNode(`${t.network} ${t.name}`));
    head.append(h, el('span', 'badge', t.tag));
    box.append(head, el('p', '', t.text));
    return box;
  }));
  const oob = el('p');
  oob.append(el('strong', '', 'Out of bundle: '), document.createTextNode(`about ₦${OUT_OF_BUNDLE_NAIRA_PER_MB} per MB on MTN Pulse, mPulse and XtraValue (NCC list). Keep a bundle active.`));
  els.tariffList.append(oob);
}

els.helpOpen.addEventListener('click', () => els.help.showModal());
els.tariffsOpen.addEventListener('click', () => els.tariffs.showModal());
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-open="tariffs"]');
  if (opener) els.tariffs.showModal();
});
for (const d of [els.help, els.tariffs]) {
  d.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || e.target === d) d.close();
  });
}

// ---------- guided tour ----------

function runTour() {
  for (const d of [els.help, els.tariffs]) if (d.open) d.close();
  els.toasts.replaceChildren();
  startTour({ reducedMotion: !motionOK() });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-tour]')) runTour(); });

/** First visit only: offer the tour, never force it. */
function offerTour() {
  if (tourSeen() || state.bundles.length || location.hash.startsWith('#c=')) return;
  toast('New here? Take a 30-second tour.', {
    action: { label: 'Start tour', run: runTour },
    onDismiss: markTourSeen,
    duration: 12000,
  });
}

// ---------- install (PWA) ----------

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('install').hidden = false;
});
$('install').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  $('install').hidden = true;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; toast('DataSabi is installed. It works offline too.'); });
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !storage) return;
  state = loadState(storage);
  if (editingId !== null && !state.bundles.some((b) => b.id === editingId)) resetForm();
  syncControls();
  render();
});

// ---------- start ----------

for (const node of document.querySelectorAll('[data-reveal]')) node.style.setProperty('--i', node.dataset.reveal || '0');
$('help-checked').textContent = `Network prices come from operators' published plans, the NCC's approved lists and 2026 price guides, last checked ${checkedText}. Guides often disagree, so always confirm on your network (*312#) before buying.`;
$('oob-text').textContent = `Out of bundle, MTN charges about ₦${OUT_OF_BUNDLE_NAIRA_PER_MB} per MB on Pulse and XtraValue: over ₦3,000 a GB. A plan that runs out early costs more than it looks.`;
renderTariffs();
syncControls();
onUseChange();
checkShareLink();
// Reveal once fonts are in, so text doesn't reflow mid-animation.
const ready = () => document.body.classList.add('is-ready');

/**
 * Startup: an asterisk spins in at the centre, then flies into the logo while
 * the page reveals behind it. Once per session; skipped for reduced motion.
 */
function playSplash() {
  const splash = $('splash');
  if (!splash) return false;
  let seen = false;
  try { seen = sessionStorage.getItem('datasabi:splash') === '1'; sessionStorage.setItem('datasabi:splash', '1'); } catch { /* private mode */ }
  if (seen || !motionOK() || !splash.animate) { splash.remove(); return false; }
  const ast = splash.querySelector('.splash-ast');
  const mark = document.querySelector('.brand-mark');
  document.body.classList.add('splashing');
  const spin = ast.animate(
    [{ transform: 'rotate(-150deg) scale(0.2)', opacity: 0 }, { transform: 'rotate(0deg) scale(1)', opacity: 1 }],
    { duration: 650, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.1)', fill: 'forwards' });
  spin.finished.then(() => {
    const from = ast.getBoundingClientRect();
    const to = mark.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const k = to.width / from.width;
    ready();
    splash.animate([{ backgroundColor: getComputedStyle(splash).backgroundColor }, { backgroundColor: 'transparent' }],
      { duration: 700, easing: 'ease', fill: 'forwards' });
    const fly = ast.animate(
      [{ transform: 'translate(0, 0) rotate(0deg) scale(1)', color: getComputedStyle(splash).color, offset: 0 },
        { color: getComputedStyle(splash).color, offset: 0.75 },
        { transform: `translate(${dx}px, ${dy}px) rotate(120deg) scale(${k})`, color: '#FFFFFF', offset: 1 }],
      { duration: 750, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' });
    setTimeout(() => document.body.classList.remove('splashing'), 480);
    fly.finished.then(() => splash.remove());
  });
  return true;
}

if (!playSplash()) {
  (document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(ready));
  setTimeout(ready, 600);
}
setTimeout(offerTour, 1800);

// Header turns into a floating glass bar once the page scrolls.
const topbar = document.querySelector('.topbar');
let scrolledTick = false;
const syncTopbar = () => { scrolledTick = false; topbar.classList.toggle('is-scrolled', window.scrollY > 8); };
window.addEventListener('scroll', () => { if (!scrolledTick) { scrolledTick = true; requestAnimationFrame(syncTopbar); } }, { passive: true });
syncTopbar();
