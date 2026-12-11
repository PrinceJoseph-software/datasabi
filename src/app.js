import {
  toGB,
  validateBundle,
  rankBundles,
  DEFAULT_PERIOD_DAYS,
} from './calc.js';

const STORAGE_KEY = 'dataer:v1';

// Made-up numbers, only to show how the tool works. Not real network prices.
const EXAMPLE_BUNDLES = [
  { name: 'Example: Daily 1GB', price: 350, sizeGB: 1, days: 1 },
  { name: 'Example: Weekly 6GB', price: 1500, sizeGB: 6, days: 7 },
  { name: 'Example: Monthly 10GB', price: 3500, sizeGB: 10, days: 30 },
  { name: 'Example: Monthly 25GB', price: 6500, sizeGB: 25, days: 30 },
];

const els = {
  form: document.getElementById('bundle-form'),
  formError: document.getElementById('form-error'),
  dailyUse: document.getElementById('daily-use'),
  dailyUnit: document.getElementById('daily-unit'),
  results: document.getElementById('results'),
  empty: document.getElementById('empty'),
  example: document.getElementById('example'),
  clear: document.getElementById('clear'),
  modeNote: document.getElementById('mode-note'),
};

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  maximumFractionDigits: 0,
});

let state = load();

// ---------- storage (per device, optional) ----------

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.bundles)) return saved;
  } catch {
    // Storage blocked or corrupted: start fresh.
  }
  return { bundles: [], dailyUse: '', dailyUnit: 'MB', nextId: 1 };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or storage full: the app still works, it just won't remember.
  }
}

// ---------- formatting ----------

function formatGB(gb) {
  if (gb < 1) return `${Math.round(gb * 1024)} MB`;
  return `${Number(gb.toFixed(2))} GB`;
}

function formatDays(d) {
  if (d < 1) return `${Math.round(d * 24)} hours`;
  const n = Number(d.toFixed(1));
  return `${n} day${n === 1 ? '' : 's'}`;
}

// ---------- render ----------

function dailyUseGB() {
  const v = Number(state.dailyUse);
  return v > 0 ? toGB(v, state.dailyUnit) : 0;
}

function render() {
  const use = dailyUseGB();
  const ranked = rankBundles(state.bundles, { dailyUseGB: use });

  els.empty.hidden = ranked.length > 0;
  els.clear.hidden = ranked.length === 0;
  els.modeNote.textContent = ranked.length === 0
    ? ''
    : use > 0
      ? `Ranked by what you'd pay over ${DEFAULT_PERIOD_DAYS} days at ${formatGB(use)} a day.`
      : 'Ranked by price per GB. Add your daily use above for a more accurate answer.';

  els.results.replaceChildren(...ranked.map((b, i) => renderRow(b, i, use)));
}

function renderRow(b, index, use) {
  const li = document.createElement('li');
  li.className = 'result' + (index === 0 && state.bundles.length > 1 ? ' best' : '');

  const rank = document.createElement('div');
  rank.className = 'rank';
  rank.textContent = `#${index + 1}`;

  const head = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = b.name || `${formatGB(b.sizeGB)} for ${formatDays(b.days)}`;
  if (index === 0 && state.bundles.length > 1) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = 'Best value';
    name.append(badge);
  }
  const sub = document.createElement('div');
  sub.className = 'sub';
  sub.textContent = `${naira.format(b.price)} · ${formatGB(b.sizeGB)} · ${formatDays(b.days)}`;
  head.append(name, sub);

  const remove = document.createElement('button');
  remove.className = 'remove';
  remove.type = 'button';
  remove.setAttribute('aria-label', `Remove ${name.textContent}`);
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    state.bundles = state.bundles.filter((x) => x.id !== b.id);
    save();
    render();
  });

  const stats = document.createElement('div');
  stats.className = 'stats';
  const stat = (label, value, headline = false) => {
    const s = document.createElement('span');
    if (headline) s.className = 'headline';
    s.append(`${label} `);
    const strong = document.createElement('b');
    strong.textContent = value;
    s.append(strong);
    return s;
  };

  if (use > 0) {
    stats.append(
      stat(`${DEFAULT_PERIOD_DAYS} days costs`, naira.format(b.period.totalCost), true),
      stat('buys', `${b.period.purchases}×`),
      stat('per GB', naira.format(b.costPerGB)),
    );
  } else {
    stats.append(
      stat('per GB', naira.format(b.costPerGB), true),
      stat('per day', naira.format(b.costPerDay)),
      stat('data per day', formatGB(b.gbPerDay)),
    );
  }

  li.append(rank, head, remove, stats);

  if (use > 0) {
    const note = document.createElement('div');
    note.className = 'note';
    if (b.period.limitedBy === 'data') {
      note.textContent = `At your usage the data runs out after ${formatDays(b.period.lastsDays)}, before the ${formatDays(b.days)} validity ends.`;
    } else if (b.period.wastedGBPerPurchase > 0.01) {
      note.textContent = `About ${formatGB(b.period.wastedGBPerPurchase)} expires unused each time.`;
    }
    if (note.textContent) li.append(note);
  }

  return li;
}

// ---------- events ----------

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(els.form);
  const bundle = {
    name: String(data.get('name') || '').trim(),
    price: Number(data.get('price')),
    sizeGB: toGB(data.get('size'), data.get('unit')),
    days: Number(data.get('days')),
  };

  const errors = validateBundle(bundle);
  if (errors.length) {
    els.formError.textContent = errors.join(' ');
    els.formError.hidden = false;
    return;
  }

  els.formError.hidden = true;
  state.bundles.push({ ...bundle, id: state.nextId++ });
  save();
  els.form.reset();
  els.form.elements.name.focus();
  render();
});

function onUseChange() {
  state.dailyUse = els.dailyUse.value;
  state.dailyUnit = els.dailyUnit.value;
  save();
  render();
}
els.dailyUse.addEventListener('input', onUseChange);
els.dailyUnit.addEventListener('change', onUseChange);

els.example.addEventListener('click', () => {
  state.bundles = EXAMPLE_BUNDLES.map((b) => ({ ...b, id: state.nextId++ }));
  save();
  render();
});

els.clear.addEventListener('click', () => {
  state.bundles = [];
  save();
  render();
});

// ---------- start ----------

els.dailyUse.value = state.dailyUse;
els.dailyUnit.value = state.dailyUnit;
render();
