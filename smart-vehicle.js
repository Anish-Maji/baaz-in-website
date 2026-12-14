// Smart Vehicle page. The nav, its hover effect and the scroll-in text come from
// doc-page.js (shared by every normal scrolling page); this file adds the hero video
// and the hand-over to SV Gallery.
import { initDocPage } from './doc-page.js';

initDocPage({ delays: { '.sv-intro__title': '150ms' } });   // the title follows its eyebrow line

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- SV Intro → SV Gallery: the gallery slides up over the pinned video ----------
   --cover goes 0 → 1 while the gallery covers the intro (smart-vehicle.css uses it to
   settle the video back, darken it and lift the title away). The video pauses once
   it is fully covered. */
const intro = document.querySelector('.sv-intro');
const introVideo = document.querySelector('.sv-intro__video');
let introCovered = false;

function updateCover() {
  // finishes when the gallery reaches the top, or at the bottom of the page if that comes first
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const span = Math.max(1, Math.min(intro.offsetHeight, maxScroll));
  const cover = Math.min(1, Math.max(0, window.scrollY / span));
  intro.style.setProperty('--cover', cover.toFixed(4));
  const covered = cover >= 1;
  if (covered !== introCovered) {
    introCovered = covered;
    intro.style.visibility = covered ? 'hidden' : '';
    if (covered) introVideo.pause();
    else if (!reduceMotion.matches) introVideo.play().catch(() => {});
  }
}
let coverQueued = false;
window.addEventListener('scroll', () => {
  if (coverQueued) return;
  coverQueued = true;
  requestAnimationFrame(() => { coverQueued = false; updateCover(); });
}, { passive: true });
window.addEventListener('resize', updateCover);
updateCover();
if (reduceMotion.matches) introVideo.pause();     // the poster frame stays
