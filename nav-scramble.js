// Nav hover effect, shared by every page: on hover, random letters of the word
// flicker into orange symbols for a moment, fewer and fewer, then the word settles.
// VT323 is monospaced, so the width never changes. Used by main.js and smart-vehicle.js.

const SCRAMBLE = {
  glyphs: '?+.@%*$!&/#',
  duration: 420,      // ms until the word has settled
  frame: 60,          // ms between flickers
  start: 0.5,         // share of letters scrambled at the start (drops to 0)
};

export function initNavScramble(root = document) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  root.querySelectorAll('.nav__item').forEach((item) => {
    const label = item.querySelector('.nav__label');
    if (!label) return;
    const text = label.textContent;
    item.setAttribute('aria-label', text);   // screen readers always hear the real word
    label.setAttribute('aria-hidden', 'true');
    let timer = null;

    const settle = () => { clearInterval(timer); timer = null; label.textContent = text; };
    const run = () => {
      if (reduceMotion.matches) return;
      clearInterval(timer);
      const t0 = performance.now();
      const tick = () => {
        const t = (performance.now() - t0) / SCRAMBLE.duration;
        if (t >= 1) return settle();
        const chance = SCRAMBLE.start * (1 - t);
        label.innerHTML = '';
        for (const ch of text) {
          if (ch !== ' ' && Math.random() < chance) {
            const g = document.createElement('span');
            g.className = 'nav__glyph';
            g.textContent = SCRAMBLE.glyphs[(Math.random() * SCRAMBLE.glyphs.length) | 0];
            label.append(g);
          } else {
            label.append(ch);
          }
        }
      };
      tick();
      timer = setInterval(tick, SCRAMBLE.frame);
    };

    item.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') run(); });
    item.addEventListener('focus', () => { if (item.matches(':focus-visible')) run(); });
    item.addEventListener('pointerleave', settle);
    item.addEventListener('blur', settle);
  });
}
