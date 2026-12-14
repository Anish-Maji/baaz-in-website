// Shared setup for every normal scrolling page (Smart Vehicle, Smart Energy…):
//   - nav words scramble on hover (nav-scramble.js)
//   - the nav hides while scrolling down and comes back when wanted
//   - text and blocks marked with data-reveal play in as they scroll into view
import { initNavScramble } from './nav-scramble.js';
import { splitWords, decode } from './text-fx.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// options.delays: { selector: '150ms' } holds an element's word reveal back a little
export function initDocPage({ delays = {} } = {}) {
  initNavScramble();
  initNavAutoHide();
  initReveals(delays);
}

/* ---------- nav: hides while scrolling down, comes back when wanted ----------
   Same rules as the home page: back on scrolling up, the mouse near the top of
   the window, or tabbing into the menu; always shown at the top of the page. */
const NAV_REVEAL_ZONE = 90;   // px from the top of the window where the mouse brings the nav back

function initNavAutoHide() {
  const navEl = document.querySelector('.nav');
  if (!navEl) return;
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
}

/* ---------- text animation on scroll ----------
   data-reveal="words"        each word rises out of its own line, one after another
   data-reveal="rise"         the whole block lifts and fades in
   data-reveal="decode"       letters resolve from orange symbols (like the nav hover)
   data-reveal="decode-rise"  both: scrambles while the line lifts in
   data-reveal="card"         the block slides up
   data-reveal="stagger"      children pop in one after another
   Each plays once, when it scrolls into view. Add data-reveal-now to play it as soon
   as the page opens instead (for hero text sitting at the very bottom of the screen).
   Styles are in style.css. */
function initReveals(delays) {
  const reveals = [...document.querySelectorAll('[data-reveal]')];
  for (const [sel, d] of Object.entries(delays)) document.querySelector(sel)?.style.setProperty('--d', d);
  reveals.forEach((el) => {
    if (el.dataset.reveal === 'words') splitWords(el);
    if (el.dataset.reveal === 'stagger') [...el.children].forEach((c, i) => c.style.setProperty('--i', i));
  });

  const show = (el) => {
    el.classList.add('is-in');
    if (el.dataset.reveal.startsWith('decode') && !reduceMotion.matches) {
      decode(el, { duration: el.dataset.reveal === 'decode-rise' ? 650 : 900 });
    }
  };

  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const now = reveals.filter((el) => el.hasAttribute('data-reveal-now'));
  setTimeout(() => now.forEach(show), 250);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      show(e.target);
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
  reveals.filter((el) => !now.includes(el)).forEach((el) => io.observe(el));
}
