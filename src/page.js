/** Shared by simple pages: the header turns into a floating glass bar once the page scrolls. */
const topbar = document.querySelector('.topbar');
if (topbar) {
  let queued = false;
  const sync = () => { queued = false; topbar.classList.toggle('is-scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(sync); } }, { passive: true });
  sync();
}
