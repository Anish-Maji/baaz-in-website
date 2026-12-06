// Smart Vehicle page: a normal scrolling page, so it only needs the shared nav behaviour.
import { initNavScramble } from './nav-scramble.js';
import { splitWords, decode } from './text-fx.js';

initNavScramble();

/* ---------- nav: hides while scrolling down, comes back when wanted ----------
   Same rules as the home page: back on scrolling up, the mouse near the top of
   the window, or tabbing into the menu; always shown at the top of the page. */
const NAV_REVEAL_ZONE = 90;
const navEl = document.querySelector('.nav');
let lastY = window.scrollY;
let pointerNear = false;

const setHidden = (hidden) => navEl.classList.toggle('is-hidden', hidden);

window.addEventListener('scroll', () => {
  const y = window.scrollY;
  const moved = y - lastY;
  lastY = y;
  if (y < 8 || moved < -2) setHidden(false);
  else if (moved > 2 && !pointerNear && !navEl.querySelector(':focus-visible')) setHidden(true);
}, { passive: true });

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  pointerNear = e.clientY < NAV_REVEAL_ZONE || navEl.matches(':hover');
  if (pointerNear) setHidden(false);
});
navEl.addEventListener('focusin', () => setHidden(false));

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

/* ---------- text animation on scroll ----------
   data-reveal="words"   each word rises out of its own line, one after another
   data-reveal="rise"    the whole block lifts and fades in
   data-reveal="decode"  letters resolve from orange symbols (like the nav hover)
   data-reveal="decode-rise"  both: scrambles while the line lifts in
   data-reveal="card"    the card slides up
   data-reveal="stagger" children pop in one after another
   Each plays once, when it scrolls into view. */

const reveals = [...document.querySelectorAll('[data-reveal]')];
reveals.forEach((el) => {
  if (el.dataset.reveal === 'words') splitWords(el);
  if (el.dataset.reveal === 'stagger') [...el.children].forEach((c, i) => c.style.setProperty('--i', i));
});
// the intro title follows its eyebrow line
document.querySelector('.sv-intro__title')?.style.setProperty('--d', '150ms');

function show(el) {
  el.classList.add('is-in');
  if (el.dataset.reveal.startsWith('decode') && !reduceMotion.matches) {
    decode(el, { duration: el.dataset.reveal === 'decode-rise' ? 650 : 900 });
  }
}

if (reduceMotion.matches || !('IntersectionObserver' in window)) {
  reveals.forEach((el) => el.classList.add('is-in'));
} else {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      show(e.target);
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
  reveals.forEach((el) => io.observe(el));
}
