/**
 * Vercel Web Analytics: anonymous page-view counts, no cookies.
 * - Only runs on the deployed site, never on localhost.
 * - Skipped when the browser sends Do Not Track or Global Privacy Control.
 * - Drops everything after "?" or "#" before sending, so a shared comparison
 *   (which lives in the link) is never reported.
 */
/** What we report for a page: the address without its query or fragment. */
export function redact(event) { return { ...event, url: String(event.url).split(/[?#]/)[0] }; }

const inBrowser = typeof location !== 'undefined' && typeof document !== 'undefined';
const local = !inBrowser || location.protocol === 'file:' || /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
const optedOut = !inBrowser || navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;

if (!local && !optedOut) {
  window.va = window.va || function va(...params) { (window.vaq = window.vaq || []).push(params); };
  window.va('beforeSend', redact);
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
}
