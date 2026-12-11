// Published Nigerian data plans, compared alongside the user's own bundles.
//
// Sources: operators' published plans, the NCC's approved tariff and bundle lists,
// and 2026 price guides. Guides often disagree; plans where they conflicted widely
// (e.g. MTN 25GB, quoted at ₦6,000–₦9,000) are left out rather than guessed.
// Update LAST_CHECKED whenever these figures are re-verified.

export const LAST_CHECKED = '2026-12-11';

export const NETWORKS = Object.freeze([
  { id: 'MTN', name: 'MTN', note: '', mark: '#F2B705', markOnLight: '#B98A00' },
  { id: 'Airtel', name: 'Airtel', note: '', mark: '#FF3B3B', markOnLight: '#D61F1F' },
  { id: 'Glo', name: 'Glo', note: '', mark: '#5BC253', markOnLight: '#2F8A2A' },
  { id: 'T2', name: 'T2', note: 'formerly 9mobile', mark: '#2EC4B6', markOnLight: '#0F7A6E' },
]);

export const NETWORK_IDS = NETWORKS.map((n) => n.id);

// sizeGB counts only data usable at any time of day (night-only bonuses are excluded).
export const PLANS = Object.freeze([
  { id: 'mtn-7gb-30', network: 'MTN', name: 'Monthly 7GB', price: 3500, sizeGB: 7, days: 30 },
  { id: 'mtn-10gb-30', network: 'MTN', name: 'Monthly 10GB', price: 4500, sizeGB: 10, days: 30, extra: 'Includes 10 call minutes' },
  { id: 'mtn-20gb-30', network: 'MTN', name: 'Monthly 20GB', price: 7500, sizeGB: 20, days: 30 },
  { id: 'mtn-36gb-30', network: 'MTN', name: 'Monthly 36GB', price: 11000, sizeGB: 36, days: 30 },
  { id: 'mtn-75gb-30', network: 'MTN', name: 'Monthly 75GB', price: 18000, sizeGB: 75, days: 30 },
  { id: 'mtn-1.5gb-7', network: 'MTN', name: 'Weekly 1.5GB', price: 1000, sizeGB: 1.5, days: 7 },
  { id: 'airtel-2gb-30', network: 'Airtel', name: 'Monthly 2GB', price: 1500, sizeGB: 2, days: 30 },
  { id: 'airtel-25gb-30', network: 'Airtel', name: 'Monthly 25GB', price: 8000, sizeGB: 25, days: 30 },
  { id: 'airtel-100gb-30', network: 'Airtel', name: 'Monthly 100GB', price: 20000, sizeGB: 100, days: 30 },
  { id: 'glo-1gb-1', network: 'Glo', name: 'Daily 1GB', price: 350, sizeGB: 1, days: 1 },
  { id: 'glo-5.9gb-7', network: 'Glo', name: 'Weekly 5.9GB', price: 1500, sizeGB: 5.9, days: 7 },
  { id: 'glo-2.2gb-30', network: 'Glo', name: 'Monthly 2.2GB', price: 1500, sizeGB: 2.2, days: 30 },
  { id: 'glo-38gb-30', network: 'Glo', name: 'Monthly 38GB', price: 10000, sizeGB: 38, days: 30, extra: '+4GB night data, not counted' },
  { id: 't2-7gb-7', network: 'T2', name: 'Weekly 7GB', price: 1500, sizeGB: 7, days: 7 },
  { id: 't2-2gb-30', network: 'T2', name: 'Monthly 2GB', price: 1000, sizeGB: 2, days: 30 },
  { id: 't2-35gb-30', network: 'T2', name: 'Monthly 35GB', price: 15000, sizeGB: 35, days: 30 },
  { id: 't2-47gb-30', network: 'T2', name: 'Monthly 47GB', price: 20000, sizeGB: 47, days: 30 },
].map((p) => Object.freeze({ ...p, source: 'catalogue' })));

/** Catalogue plans for the networks switched on in `enabled` ({ MTN: true, ... }). */
export function catalogueFor(enabled) {
  return PLANS.filter((p) => enabled[p.network]);
}

export function networkById(id) {
  return NETWORKS.find((n) => n.id === id) || null;
}

// Special tariff plans. Shown as guidance only; not part of the price ranking.
export const TARIFFS = Object.freeze([
  {
    network: 'MTN', name: 'mPulse', tag: 'Kids 9–15',
    text: 'A line for children and young teens: learning-focused data bundles, WhatsApp bonuses on some recharges, and parents can send airtime and data to the child’s line.',
  },
  {
    network: 'MTN', name: 'Pulse', tag: 'Youth',
    text: 'Small, cheap social bundles. Reported offers include 750MB for ₦300 (3 days) and 1.5GB for ₦500 (7 days); guides disagree, so check before buying.',
  },
  {
    network: 'MTN', name: 'XtraValue', tag: 'Recharge bonus',
    text: 'Each recharge comes with a bonus you choose: XtraTalk (more airtime) or XtraData (more data). A data-only Value Data option runs for 7 or 30 days.',
  },
  {
    network: 'Airtel', name: 'Unlimited Ultra', tag: 'Heavy use',
    text: 'Large-allowance plans from ₦5,000 a week (30GB) to ₦60,000 a month (550GB). Despite the name, every tier has a cap.',
  },
  {
    network: 'Glo', name: 'Day + night bundles', tag: 'Night owls',
    text: 'Many Glo bundles split data into anytime and night-only parts. DataSabi ranks on the anytime part only.',
  },
  {
    network: 'T2', name: 'Budget monthly plans', tag: 'Lowest entry price',
    text: '2GB for ₦1,000, the cheapest entry monthly plan. T2 has the smallest coverage of the four networks, so check signal where you live.',
  },
]);

// Out-of-bundle rate on MTN Pulse, mPulse and XtraValue, per the NCC's approved list.
export const OUT_OF_BUNDLE_NAIRA_PER_MB = 3.07;
