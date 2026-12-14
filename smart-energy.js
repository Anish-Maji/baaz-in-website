// Smart Energy page. The nav, its hover effect and the scroll-in text come from
// doc-page.js (shared by every normal scrolling page). This file adds the SE Pack
// scroll story: the picture stays put while the five features open one at a time.
import { initDocPage } from './doc-page.js';

initDocPage({ delays: { '.se-epods__title': '120ms' } });   // the title follows its eyebrow line

/* ---------- SE Pack: one feature open at a time, driven by scrolling ----------
   A band in the section stays pinned in the middle of the window (smart-energy.css).
   While it is pinned, scrolling moves the open feature down the list: Cells first,
   then BMS, and so on. Clicking a feature scrolls to its step. */
const pack = document.querySelector('.se-pack');
const track = pack.querySelector('.se-pack__track');
const stage = pack.querySelector('.se-pack__stage');
const features = [...pack.querySelectorAll('.se-feature')];
let current = -1;

function setActive(i) {
  if (i === current) return;
  current = i;
  features.forEach((f, k) => {
    const on = k === i;
    f.classList.toggle('is-active', on);
    f.querySelector('.se-feature__head').setAttribute('aria-expanded', on);
  });
}

// the scrolling it takes to go from the first feature to the last, and where the band pins
const pinSpan = () => track.offsetHeight - stage.offsetHeight;
const pinTop = () => parseFloat(getComputedStyle(stage).top) || 0;

// how far through the pinned part we are, 0 → 1
function packProgress() {
  const span = pinSpan();
  const moved = pinTop() - track.getBoundingClientRect().top;
  return span > 0 ? Math.min(1, Math.max(0, moved / span)) : 0;
}

function update() {
  const n = features.length;
  setActive(Math.min(n - 1, Math.floor(packProgress() * n)));
}

// cheap enough to run on every scroll event, so the open feature never lags behind
window.addEventListener('scroll', update, { passive: true });
window.addEventListener('resize', update);
update();

// clicking a feature scrolls to the middle of its step
features.forEach((f, i) => {
  f.querySelector('.se-feature__head').addEventListener('click', () => {
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const top = trackTop - pinTop() + pinSpan() * ((i + 0.5) / features.length);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  });
});
