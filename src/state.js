// App state: shape, sanitising, persistence and share links.
// Everything that comes from outside (localStorage, a shared link) passes through
// `sanitizeState` before the app uses it, so corrupt or hand-edited data can never
// put NaN values or duplicate ids into the UI.

import { validateBundle, validateUsage, LIMITS, PERIOD_OPTIONS, DEFAULT_PERIOD_DAYS } from './calc.js';
import { NETWORK_IDS } from './plans.js';

export const STORAGE_KEY = 'dataer:v1'; // kept from v1 so saved comparisons survive the rename
export const USAGE_UNITS = ['MB', 'GB', 'GBM'];
export const MAX_BUNDLES = 50;

function allNetworks(on) {
  return Object.fromEntries(NETWORK_IDS.map((id) => [id, on]));
}

export function emptyState() {
  return {
    bundles: [], dailyUse: '', dailyUnit: 'MB', periodDays: DEFAULT_PERIOD_DAYS, nextId: 1,
    networks: allNetworks(true),
  };
}

/** What a first-time visitor sees: every network, at a typical 1 GB a day. */
export function firstRunState() {
  return { ...emptyState(), dailyUse: '1', dailyUnit: 'GB' };
}

/** Return a clean, valid state from anything (or the empty state). */
export function sanitizeState(raw) {
  const state = emptyState();
  if (!raw || typeof raw !== 'object') return state;

  const list = Array.isArray(raw.bundles) ? raw.bundles.slice(0, MAX_BUNDLES) : [];
  const used = new Set();
  const kept = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const bundle = {
      name: typeof item.name === 'string' ? item.name.trim().slice(0, LIMITS.nameLength) : '',
      price: Number(item.price),
      sizeGB: Number(item.sizeGB),
      days: Number(item.days),
    };
    if (validateBundle(bundle).length) continue;
    // Keep existing ids (so an edit in progress still points at the right bundle);
    // give missing, invalid or duplicate ids a fresh one below.
    const id = Number.isSafeInteger(item.id) && item.id > 0 && !used.has(item.id) ? item.id : null;
    if (id !== null) used.add(id);
    kept.push({ ...bundle, id });
  }
  let next = Math.max(0, ...used, Number.isSafeInteger(raw.nextId) ? raw.nextId - 1 : 0) + 1;
  state.bundles = kept.map((b) => (b.id === null ? { ...b, id: next++ } : b));
  state.nextId = next;

  if (USAGE_UNITS.includes(raw.dailyUnit)) state.dailyUnit = raw.dailyUnit;
  const use = raw.dailyUse === undefined || raw.dailyUse === null ? '' : String(raw.dailyUse).slice(0, 20);
  state.dailyUse = validateUsage(use, state.dailyUnit) ? '' : use;
  if (PERIOD_OPTIONS.includes(Number(raw.periodDays))) state.periodDays = Number(raw.periodDays);
  if (raw.networks && typeof raw.networks === 'object') {
    for (const id of NETWORK_IDS) {
      if (typeof raw.networks[id] === 'boolean') state.networks[id] = raw.networks[id];
    }
  }

  return state;
}

export function loadState(storage) {
  try {
    const saved = storage.getItem(STORAGE_KEY);
    if (saved === null) return firstRunState();
    return sanitizeState(JSON.parse(saved));
  } catch {
    // Storage blocked or corrupted: start fresh.
    return emptyState();
  }
}

/** Returns true when saved. Private mode or a full disk just means it won't remember. */
export function saveState(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// ---------- share links ----------
// A comparison is packed into the URL fragment (#c=...). Fragments are never sent
// to a server, so sharing keeps the app's "nothing leaves your device" promise
// until the user chooses to send the link to someone.

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Pack a state into a compact URL-safe string. */
export function encodeShare(state) {
  const payload = {
    v: 1,
    b: state.bundles.map((b) => [b.name, b.price, Number(b.sizeGB.toFixed(6)), b.days]),
    u: state.dailyUse,
    uu: state.dailyUnit,
    p: state.periodDays,
    n: NETWORK_IDS.filter((id) => state.networks[id]),
  };
  return toBase64Url(JSON.stringify(payload));
}

/** Unpack a share string. Returns a sanitised state, or null if it is not a valid link. */
export function decodeShare(text) {
  if (typeof text !== 'string' || !text || text.length > 20_000) return null;
  try {
    const data = JSON.parse(fromBase64Url(text));
    if (!data || data.v !== 1 || !Array.isArray(data.b)) return null;
    const state = sanitizeState({
      bundles: data.b.map((row) =>
        Array.isArray(row) ? { name: row[0], price: row[1], sizeGB: row[2], days: row[3] } : null,
      ),
      dailyUse: data.u,
      dailyUnit: data.uu,
      periodDays: data.p,
      networks: Array.isArray(data.n) ? Object.fromEntries(NETWORK_IDS.map((id) => [id, data.n.includes(id)])) : undefined,
    });
    const anyNetwork = NETWORK_IDS.some((id) => state.networks[id]);
    return state.bundles.length || (Array.isArray(data.n) && anyNetwork) ? state : null;
  } catch {
    return null;
  }
}

/** Read the share string out of a location hash like "#c=abc". */
export function shareFromHash(hash) {
  const match = /^#c=([A-Za-z0-9_-]+)$/.exec(hash || '');
  return match ? match[1] : '';
}
