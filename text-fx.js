// Text effects shared by every page.
//
//   splitWords(el)       wraps each word so it can rise out of its own line
//                        (CSS: .reveal-word in style.css; plays when a parent gets .is-in)
//   decode(el, options)  letters start as orange symbols and settle left to right,
//                        like the nav hover (CSS: .reveal-glyph in style.css)

export const GLYPHS = '?+.@%*$!&/#';

// Wrap every word in two spans: the outer one clips, the inner one moves up into view.
// Elements inside (like an orange "//") count as one word. Returns the number of words.
export function splitWords(el, { start = 0 } = {}) {
  let i = start;
  const wrap = (content) => {
    const outer = document.createElement('span');
    outer.className = 'reveal-word';
    const inner = document.createElement('span');
    inner.style.setProperty('--i', i++);
    inner.append(content);
    outer.append(inner);
    return outer;
  };
  for (const node of [...el.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        frag.append(/^\s+$/.test(part) ? document.createTextNode(part) : wrap(part));
      });
      node.replaceWith(frag);
    } else {
      node.replaceWith(wrap(node.cloneNode(true)));
    }
  }
  return i - start;
}

// Scramble the text of `el` and let it settle, left to right, over `duration` ms.
// Spaces and "|" stay put. The screen-reader text never changes for headings.
export function decode(el, { duration = 900, frame = 45 } = {}) {
  const parts = [];
  const walk = (n) => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === Node.TEXT_NODE && c.textContent.trim() && c.textContent.trim() !== '|') {
        const span = document.createElement('span');
        span.dataset.text = c.textContent;
        c.replaceWith(span);
        parts.push(span);
      } else if (c.nodeType === Node.ELEMENT_NODE && !c.classList.contains('reveal-glyph')) {
        if (c.dataset.text) parts.push(c);       // already prepared by an earlier run
        else walk(c);
      }
    }
  };
  walk(el);
  if (!parts.length) return Promise.resolve();
  if (!el.hasAttribute('aria-label') && /^H\d$/.test(el.tagName)) el.setAttribute('aria-label', el.textContent.trim());

  const total = parts.reduce((n, p) => n + p.dataset.text.length, 0);
  const settleAt = Array.from({ length: total }, (_, k) => (k / total) * 0.75 + Math.random() * 0.25);

  return new Promise((done) => {
    const t0 = performance.now();
    const tick = () => {
      const t = (performance.now() - t0) / duration;
      let k = 0;
      for (const p of parts) {
        p.innerHTML = '';
        for (const ch of p.dataset.text) {
          if (ch === ' ' || t >= settleAt[k]) p.append(ch);
          else {
            const g = document.createElement('span');
            g.className = 'reveal-glyph';
            g.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
            p.append(g);
          }
          k++;
        }
      }
      if (t < 1) setTimeout(tick, frame);
      else { parts.forEach((p) => { p.textContent = p.dataset.text; }); done(); }
    };
    tick();
  });
}
