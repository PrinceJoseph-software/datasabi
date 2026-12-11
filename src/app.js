import {
  toGB,
  usageToGBPerDay,
  validateBundle,
  validateUsage,
  rankBundles,
  rankingMetric,
  summarise,
} from './calc.js';
import { formatMoney, formatGB, formatDays, formatPercent, bundleLabel } from './format.js';
import {
  loadState, saveState, sanitizeState, emptyState,
  encodeShare, decodeShare, shareFromHash, MAX_BUNDLES, STORAGE_KEY,
} from './state.js';
import { toCSV } from './export.js';

// Made-up numbers, only to show how the tool works. Not real network prices.
const EXAMPLE_BUNDLES = [
  { name: 'Example: Daily 1GB', price: 350, sizeGB: 1, days: 1 },
  { name: 'Example: Weekly 6GB', price: 1500, sizeGB: 6, days: 7 },
  { name: 'Example: Monthly 10GB', price: 3500, sizeGB: 10, days: 30 },
  { name: 'Example: Monthly 25GB', price: 6500, sizeGB: 25, days: 30 },
  { name: 'Example: 90-day 40GB', price: 15000, sizeGB: 40, days: 90 },
];

const $ = (id) => document.getElementById(id);
const els = {
  form: $('bundle-form'),
  formCard: $('form-card'),
  addTitle: $('add-title'),
  submit: $('submit'),
  cancelEdit: $('cancel-edit'),
  dailyUse: $('daily-use'),
  dailyUnit: $('daily-unit'),
  useError: $('e-use'),
  period: $('period'),
  results: $('results'),
  empty: $('empty'),
  example: $('example'),
  clear: $('clear'),
  modeNote: $('mode-note'),
  summary: $('summary'),
  chartCard: $('chart-card'),
  chart: $('chart'),
  chartTitle: $('chart-title'),
  tooltip: $('tooltip'),
  share: $('share'),
  exportBtn: $('export'),
  help: $('help'),
  helpOpen: $('help-open'),
  banner: $('share-banner'),
  bannerText: $('share-banner-text'),
  bannerAccept: $('share-accept'),
  bannerDismiss: $('share-dismiss'),
  live: $('live'),
  toasts: $('toasts'),
};

const storage = (() => {
  try { return window.localStorage; } catch { return null; }
})();

let state = storage ? loadState(storage) : emptyState();
let editingId = null;
let pendingShare = null;
let lastRanked = [];

// ---------- helpers ----------

function persist() {
  if (storage) saveState(storage, state);
}

function snapshot() {
  return structuredClone(state);
}

function dailyUseGB() {
  if (validateUsage(state.dailyUse, state.dailyUnit)) return 0;
  return usageToGBPerDay(state.dailyUse, state.dailyUnit);
}

function announce(text) {
  els.live.textContent = '';
  // A fresh node change makes screen readers read repeated messages too.
  requestAnimationFrame(() => { els.live.textContent = text; });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const ICONS = {
  edit: 'M4 14.5V16h1.5l8.4-8.4-1.5-1.5L4 14.5zM12.4 6.1l1.5 1.5 1.3-1.3a1 1 0 0 0 0-1.5l-.1-.1a1 1 0 0 0-1.4 0l-1.3 1.4z',
  remove: 'M5 6h10M8 6V4.5h4V6m-6 0 .7 9.5h6.6L14 6',
  warn: 'M10 3.5 2.5 16.5h15L10 3.5zM10 8.5v3.5M10 14.2v.1',
  info: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM10 9v5M10 6.3v.1',
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

// ---------- toasts ----------

function toast(message, { undo } = {}) {
  const node = el('div', 'toast');
  node.setAttribute('role', 'status');
  node.append(el('span', '', message));
  let timer;
  const close = () => { clearTimeout(timer); node.remove(); };
  if (undo) {
    const btn = el('button', 'toast-action', 'Undo');
    btn.type = 'button';
    btn.addEventListener('click', () => { undo(); close(); });
    node.append(btn);
  }
  els.toasts.replaceChildren(node);
  timer = setTimeout(close, undo ? 8000 : 4000);
}

// ---------- render ----------

function render() {
  const use = dailyUseGB();
  const period = state.periodDays;
  const ranked = rankBundles(state.bundles, { dailyUseGB: use, periodDays: period });
  lastRanked = ranked;
  const hasAny = ranked.length > 0;
  const summary = summarise(ranked);

  els.empty.hidden = hasAny;
  els.clear.hidden = !hasAny;
  els.share.disabled = !hasAny;
  els.exportBtn.disabled = !hasAny;

  els.modeNote.textContent = !hasAny
    ? 'Your ranking appears here.'
    : use > 0
      ? `Ranked by what you'd pay over ${period} days at ${formatGB(use)} a day.`
      : 'Ranked by price per GB. Add your data use for a more accurate answer.';

  renderSummary(summary, ranked.length > 1);
  renderChart(ranked, use, period, summary);

  els.results.replaceChildren(...ranked.map((b, i) => renderRow(b, i, use, summary)));
}

function renderSummary(s, show) {
  els.summary.hidden = !show;
  if (!show) return;
  const isPeriod = s.basis === 'period';
  const days = state.periodDays;
  const unit = isPeriod ? ` for ${days} days` : ' per GB';

  $('sum-best').textContent = s.tiedCount > 1 ? `${s.tiedCount}-way tie` : bundleLabel(s.best);
  $('sum-best-meta').textContent = `${formatMoney(s.bestValue)}${unit}`;

  const tiedAll = s.tiedCount === s.count;
  $('sum-save-label').textContent = 'Saving vs next best';
  $('sum-save').textContent = tiedAll ? '₦0' : formatMoney(s.savingVsNext);
  $('sum-save-meta').textContent = tiedAll
    ? 'All bundles cost the same'
    : `${formatPercent(s.savingVsNextPct)} cheaper${unit}`;

  $('sum-range-label').textContent = 'Saving vs worst option';
  $('sum-range').textContent = formatMoney(s.savingVsWorst);
  $('sum-range-meta').textContent = `${formatPercent(s.savingVsWorstPct)} cheaper${unit}`;
}

function renderChart(ranked, use, period, summary) {
  const show = ranked.length > 1;
  els.chartCard.hidden = !show;
  if (!show) { els.chart.replaceChildren(); return; }

  const metricName = use > 0 ? `Cost for ${period} days` : 'Price per GB';
  els.chartTitle.textContent = `${metricName}, lower is better`;
  const values = ranked.map(rankingMetric);
  const max = Math.max(...values);
  els.chart.setAttribute(
    'aria-label',
    `${metricName} by bundle. ${ranked.map((r, i) => `${bundleLabel(r)}: ${formatMoney(values[i])}`).join('; ')}.`,
  );

  els.chart.replaceChildren(...ranked.map((r, i) => {
    const row = el('div', 'bar-row');
    const isBest = i < summary.tiedCount;
    const label = el('span', 'bar-label', bundleLabel(r));
    const track = el('span', 'bar-track');
    const bar = el('span', 'bar');
    bar.style.setProperty('--w', `${max > 0 ? Math.max(1.5, (values[i] / max) * 100) : 0}%`);
    track.append(bar);
    const value = el('span', 'bar-value', formatMoney(values[i]));
    if (isBest) value.append(el('span', 'bar-best', 'Best'));
    row.append(label, track, value);

    const tip = [bundleLabel(r), `${metricName}: ${formatMoney(values[i])}`];
    if (r.period) {
      tip.push(r.period.prorated
        ? `Share of one ${formatMoney(r.price)} purchase`
        : `${r.period.purchases} purchase${r.period.purchases === 1 ? '' : 's'} × ${formatMoney(r.price)}`);
    } else {
      tip.push(`${formatMoney(r.price)} for ${formatGB(r.sizeGB)}`);
    }
    row.addEventListener('pointerenter', () => showTip(tip));
    row.addEventListener('pointermove', moveTip);
    row.addEventListener('pointerleave', hideTip);
    return row;
  }));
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

function renderRow(b, index, use, summary) {
  const isBest = state.bundles.length > 1 && index < summary.tiedCount;
  const li = el('li', 'result' + (isBest ? ' best' : '') + (b.id === editingId ? ' editing' : ''));
  li.dataset.id = b.id;

  li.append(el('div', 'rank', `${index + 1}`));

  const head = el('div', 'result-head');
  const name = el('h3', 'name', bundleLabel(b));
  if (isBest) name.append(el('span', 'badge', summary.tiedCount > 1 ? 'Joint best' : 'Best value'));
  head.append(name, el('p', 'sub', `${formatMoney(b.price)} · ${formatGB(b.sizeGB)} · ${formatDays(b.days)}`));

  const actions = el('div', 'row-actions');
  const edit = el('button', 'icon-btn');
  edit.type = 'button';
  edit.setAttribute('aria-label', `Edit ${bundleLabel(b)}`);
  edit.title = 'Edit';
  edit.append(icon('edit'));
  edit.addEventListener('click', () => startEdit(b.id));
  const remove = el('button', 'icon-btn danger');
  remove.type = 'button';
  remove.setAttribute('aria-label', `Remove ${bundleLabel(b)}`);
  remove.title = 'Remove';
  remove.append(icon('remove'));
  remove.addEventListener('click', () => removeBundle(b.id));
  actions.append(edit, remove);

  const stats = el('dl', 'stats');
  const stat = (label, value, headline = false) => {
    const wrap = el('div', 'stat' + (headline ? ' headline' : ''));
    wrap.append(el('dt', '', label), el('dd', '', value));
    stats.append(wrap);
  };

  if (use > 0) {
    const p = b.period;
    stat(`${p.periodDays} days costs`, formatMoney(p.totalCost), true);
    stat('Purchases', p.prorated ? 'Part of 1' : `${p.purchases}×`);
    stat('Per GB you use', formatMoney(p.costPerGBUsed));
    stat('Per GB', formatMoney(b.costPerGB));
  } else {
    stat('Per GB', formatMoney(b.costPerGB), true);
    stat('Per day', formatMoney(b.costPerDay));
    stat('Data per day', formatGB(b.gbPerDay));
  }

  li.append(head, actions, stats);

  if (use > 0) {
    const notes = [];
    const p = b.period;
    if (p.limitedBy === 'data') {
      notes.push(['warn', `At your usage the data runs out after ${formatDays(p.lastsDays)}, before the ${formatDays(b.days)} validity ends.`]);
    } else if (p.wastedGBPerPurchase > 0.01) {
      notes.push(['warn', `About ${formatGB(p.wastedGBPerPurchase)} expires unused each time.`]);
    }
    if (p.prorated) {
      notes.push(['info', `One purchase lasts ${formatDays(p.lastsDays)}, longer than ${p.periodDays} days. You pay ${formatMoney(p.upfrontCost)} upfront; ${formatMoney(p.totalCost)} is the share used in the period.`]);
    }
    for (const [kind, text] of notes) {
      const note = el('p', `note note-${kind}`);
      note.append(icon(kind), el('span', '', text));
      li.append(note);
    }
  }

  return li;
}

// ---------- form: add & edit ----------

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
  els.addTitle.textContent = editing ? 'Edit bundle' : 'Add a bundle';
  els.submit.textContent = editing ? 'Save changes' : 'Add bundle';
  els.cancelEdit.hidden = !editing;
  els.formCard.classList.toggle('is-editing', editing);
}

function resetForm() {
  els.form.reset();
  showFieldErrors([]);
  setFormMode(null);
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
  els.formCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    toast(`Saved changes to ${bundleLabel(bundle)}.`, { undo: () => restore(before) });
    announce(`Saved changes to ${bundleLabel(bundle)}.`);
    return;
  }

  if (state.bundles.length >= MAX_BUNDLES) {
    showFieldErrors([{ field: 'name', message: `You can compare up to ${MAX_BUNDLES} bundles. Remove one first.` }]);
    return;
  }
  state.bundles.push({ ...bundle, id: state.nextId++ });
  persist();
  resetForm();
  els.form.elements.name.focus();
  render();
  announce(`Added ${bundleLabel(bundle)}. ${state.bundles.length} bundle${state.bundles.length === 1 ? '' : 's'} compared.`);
});

// Clear a field's error as soon as the user starts fixing it.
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
  const nextButton = els.results.querySelector('.icon-btn');
  if (nextButton) nextButton.focus();
  else $('results-title').focus();
}

els.clear.addEventListener('click', () => {
  const before = snapshot();
  const n = state.bundles.length;
  state.bundles = [];
  resetForm();
  persist();
  render();
  toast(`Cleared ${n} bundle${n === 1 ? '' : 's'}.`, { undo: () => restore(before) });
  announce(`Cleared ${n} bundles.`);
  els.example.focus();
});

els.example.addEventListener('click', () => {
  state.bundles = EXAMPLE_BUNDLES.map((b) => ({ ...b, id: state.nextId++ }));
  persist();
  render();
  announce(`Loaded ${EXAMPLE_BUNDLES.length} example bundles.`);
  $('results-title').focus();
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
}

// ---------- share & export ----------

els.share.addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#c=${encodeShare(state)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Share link copied. Anyone with it sees this comparison.');
  } catch {
    // Clipboard blocked (e.g. insecure context): put the link in the address bar instead.
    history.replaceState(null, '', url);
    toast('Copy the link from your address bar to share this comparison.');
  }
});

els.exportBtn.addEventListener('click', () => {
  const csv = toCSV(lastRanked, { periodDays: state.periodDays, dailyUseGB: dailyUseGB() });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dataer-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Comparison exported as CSV.');
});

function applyShared(shared) {
  const before = snapshot();
  state = sanitizeState({ ...shared, bundles: shared.bundles });
  persist();
  syncControls();
  resetForm();
  render();
  toast(`Opened a shared comparison of ${state.bundles.length} bundles.`, {
    undo: before.bundles.length ? () => restore(before) : undefined,
  });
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
  els.bannerText.textContent =
    `Someone shared a comparison of ${shared.bundles.length} bundle${shared.bundles.length === 1 ? '' : 's'}. ` +
    `Open it in place of your ${state.bundles.length} saved bundle${state.bundles.length === 1 ? '' : 's'}?`;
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
  toast('Kept your own bundles.');
});
window.addEventListener('hashchange', checkShareLink);

// ---------- help dialog ----------

els.helpOpen.addEventListener('click', () => els.help.showModal());
els.help.addEventListener('click', (e) => {
  // Close on the close button or a click on the backdrop.
  if (e.target.closest('[data-close]') || e.target === els.help) els.help.close();
});

// Other tabs: keep this one in step when the saved comparison changes there.
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !storage) return;
  state = loadState(storage);
  if (editingId !== null && !state.bundles.some((b) => b.id === editingId)) resetForm();
  syncControls();
  render();
});

// ---------- start ----------

syncControls();
onUseChange();
checkShareLink();
