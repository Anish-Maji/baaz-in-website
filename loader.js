// Intro loader (Figma node 2361:11).
//
// Every download reports progress to the loader, and the white bar shows the
// combined total. Once everything is ready, the bar turns into a thin slit
// showing the site, and the slit opens to full screen.
//
//   const loader = createLoader(document.getElementById('loader'));
//   const job = loader.track(weightInBytes);   // job.progress(0..1), job.done()
//   The bar reaches 100% and opens once every tracked job is done.

const MIN_FILL_SECONDS = 1.1;   // the bar never fills faster than this, even when everything is cached
const HOLD_MS = 180;            // pause on the full bar before the reveal
const REVEAL_MS = 1100;         // must match the slowest transition in style.css

export function createLoader(el) {
  const fill = el.querySelector('.loader__fill');
  const jobs = [];
  let shown = 0;
  let last = performance.now();
  let revealResolve;
  const revealed = new Promise((r) => { revealResolve = r; });

  const target = () => {
    if (!jobs.length) return 0;
    let sum = 0;
    let total = 0;
    for (const j of jobs) { sum += j.weight * j.p; total += j.weight; }
    // hold the last few percent back until every job has actually finished
    return jobs.every((j) => j.p >= 1) ? 1 : Math.min(0.96, sum / total);
  };

  function tick(now) {
    const dt = Math.min(0.5, (now - last) / 1000);   // generous cap, so slow devices aren't held up
    last = now;
    const goal = target();
    // ease toward the real number, but never faster than MIN_FILL_SECONDS for the whole bar
    const eased = shown + (goal - shown) * Math.min(1, dt * 5);
    shown = Math.min(goal, eased, shown + dt / MIN_FILL_SECONDS);
    if (goal - shown < 0.002) shown = goal;

    el.style.setProperty('--p', shown.toFixed(4));
    fill.style.transform = `scaleX(${shown.toFixed(4)})`;
    el.setAttribute('aria-valuenow', Math.round(shown * 100));

    if (shown >= 1) {
      setTimeout(reveal, HOLD_MS);
      return;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function reveal() {
    document.documentElement.classList.add('is-revealing');
    el.classList.add('is-revealing');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      el.classList.add('done');
      el.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('is-loading', 'is-revealing');
      revealResolve();
    }, reduce ? 400 : REVEAL_MS);
  }

  return {
    /** Register a download. `weight` is roughly its size in bytes. */
    track(weight = 1) {
      const job = { weight, p: 0 };
      jobs.push(job);
      return {
        progress(f) { if (Number.isFinite(f)) job.p = Math.max(job.p, Math.min(1, f)); },
        done() { job.p = 1; },
      };
    },
    /** Resolves once the loader has fully gone. */
    revealed,
    /** Something broke: replace the bar with a message. */
    fail(message) {
      el.classList.add('error');
      el.querySelector('.loader__msg').textContent = message;
    },
  };
}

/** fetch() that reports download progress, for files three.js can't track itself. */
export async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  if (!res.body || !total) return res.blob();

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(loaded / total);
  }
  return new Blob(chunks, { type: res.headers.get('Content-Type') || '' });
}

/** Track a <video> until it can play through (or give up after a while, so the loader never hangs). */
export function trackVideo(video, job, timeoutMs = 8000) {
  if (!video) return job.done();
  if (video.readyState >= 4) return job.done();
  const finish = () => { clearTimeout(timer); job.done(); };
  const timer = setTimeout(finish, timeoutMs);    // e.g. phones in low-power mode that won't preload
  video.addEventListener('canplaythrough', finish, { once: true });
  video.addEventListener('error', finish, { once: true });
  video.addEventListener('progress', () => {
    if (!video.duration || !video.buffered.length) return;
    job.progress(video.buffered.end(video.buffered.length - 1) / video.duration);
  });
}
