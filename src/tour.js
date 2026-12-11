/**
 * A short guided tour: a spotlight on each part of the page and a card that
 * explains it. Keyboard friendly (Tab stays in the card, Esc closes,
 * arrow keys move), and it scrolls without animation for reduced motion.
 */

export const TOUR_KEY = 'datasabi:tour';

export const STEPS = [
  { target: '#use-section', title: 'Start with your data use', text: "Pick how much data you use a day. Not sure? Your phone's settings show this month's total: type it in as “GB a month”." },
  { target: '#networks', title: 'Keep the networks you can use', text: "Switch off any network with poor signal where you live. Cheap data you can't use isn't cheap." },
  { target: '#hero', title: 'Your best plan', text: 'This is what a month really costs you, counting every time you would buy the plan again.' },
  { target: '#results-title', title: 'Every plan, ranked', text: 'Warnings show when the data runs out early or expires before you can use it.' },
  { target: '#form-card', title: 'Got a deal that isn’t listed?', text: 'Add your own bundle, like a MiFi or a special offer, and it joins the ranking.' },
  { target: '#share', title: 'Share or save', text: 'Share your comparison as a link, or export it. Nothing is stored on a server.' },
];

const AST = 'M20 9.5v21M10.9 14.75l18.2 10.5M10.9 25.25l18.2-10.5';

export function markTourSeen() { try { localStorage.setItem(TOUR_KEY, 'seen'); } catch { /* private mode */ } }
export function tourSeen() { try { return localStorage.getItem(TOUR_KEY) === 'seen'; } catch { return true; } }

let active = null;

export function startTour({ reducedMotion = false, onEnd } = {}) {
  if (active) return;
  markTourSeen();
  const opener = document.activeElement;
  const root = document.createElement('div');
  root.className = 'tour';
  root.innerHTML = `
    <div class="tour-spot" aria-hidden="true"></div>
    <section class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" tabindex="-1">
      <p class="tour-count"><svg class="ast" viewBox="0 0 40 40" aria-hidden="true"><path d="${AST}"/></svg><span></span></p>
      <h2 id="tour-title"></h2>
      <p id="tour-text"></p>
      <div class="tour-actions">
        <button type="button" class="pill pill-ghost tour-skip">Skip tour</button>
        <span class="tour-nav">
          <button type="button" class="pill pill-ghost tour-back">Back</button>
          <button type="button" class="pill pill-iris tour-next">Next</button>
        </span>
      </div>
    </section>`;
  document.body.append(root);
  document.body.classList.add('touring');
  const spot = root.querySelector('.tour-spot');
  const card = root.querySelector('.tour-card');
  const [count, title, text] = [root.querySelector('.tour-count span'), root.querySelector('#tour-title'), root.querySelector('#tour-text')];
  const back = root.querySelector('.tour-back');
  const next = root.querySelector('.tour-next');
  let index = 0;

  function place() {
    const el = document.querySelector(STEPS[index].target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 8;
    spot.style.setProperty('--x', `${r.left - pad}px`);
    spot.style.setProperty('--y', `${r.top - pad}px`);
    spot.style.setProperty('--w', `${r.width + pad * 2}px`);
    spot.style.setProperty('--h', `${r.height + pad * 2}px`);
    const cw = card.offsetWidth; const ch = card.offsetHeight;
    const vw = document.documentElement.clientWidth; const vh = window.innerHeight;
    const below = r.bottom + pad + 12;
    const above = r.top - pad - 12 - ch;
    let top = below + ch <= vh - 12 ? below : above >= 12 ? above : Math.max(12, vh - ch - 12);
    let left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), vw - cw - 12);
    if (vw < 640) left = (vw - cw) / 2;
    card.style.setProperty('--top', `${Math.round(top)}px`);
    card.style.setProperty('--left', `${Math.round(left)}px`);
  }

  function show(i) {
    index = i;
    const step = STEPS[i];
    count.textContent = `${i + 1} of ${STEPS.length}`;
    title.textContent = step.title;
    text.textContent = step.text;
    back.hidden = i === 0;
    next.textContent = i === STEPS.length - 1 ? 'Done' : 'Next';
    const el = document.querySelector(step.target);
    const r = el.getBoundingClientRect();
    const fits = r.top >= 80 && r.bottom <= window.innerHeight - 200;
    if (!fits) el.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    place();
    card.classList.remove('step-in'); void card.offsetWidth; card.classList.add('step-in');
    // Follow the page while it scrolls into place.
    let frames = reducedMotion ? 1 : 40;
    const follow = () => { place(); if (--frames > 0) requestAnimationFrame(follow); };
    requestAnimationFrame(follow);
    card.focus({ preventScroll: true });
  }

  function end() {
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', onKey, true);
    document.body.classList.remove('touring');
    root.remove();
    active = null;
    if (opener && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    onEnd?.();
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); end(); return; }
    if (e.key === 'ArrowRight' && e.target === card) { e.preventDefault(); next.click(); return; }
    if (e.key === 'ArrowLeft' && e.target === card && index > 0) { e.preventDefault(); back.click(); return; }
    if (e.key === 'Tab') {
      const items = [...card.querySelectorAll('button:not([hidden])')];
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === card)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!card.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  }

  next.addEventListener('click', () => (index === STEPS.length - 1 ? end() : show(index + 1)));
  back.addEventListener('click', () => index > 0 && show(index - 1));
  root.querySelector('.tour-skip').addEventListener('click', end);
  spot.addEventListener('click', (e) => e.stopPropagation());
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  document.addEventListener('keydown', onKey, true);
  active = { end };
  show(0);
}

export function endTour() { active?.end(); }
