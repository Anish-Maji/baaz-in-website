import { INTERACTION_STATE } from '../interaction/InteractionManager.js';

const RADIUS = 21;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export class CursorLoader {
  constructor(rootContainer) {
    this.el = document.createElement('div');
    this.el.className = 'baaz-cursor-loader';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <svg class="baaz-cursor-svg" width="56" height="56" viewBox="0 0 56 56">
        <circle
          class="baaz-cursor-track"
          cx="28"
          cy="28"
          r="${RADIUS}"
          fill="none"
          stroke-width="2"
        />
        <circle
          class="baaz-cursor-progress"
          cx="28"
          cy="28"
          r="${RADIUS}"
          fill="none"
          stroke-width="2.25"
          stroke-linecap="round"
          stroke-dasharray="${CIRCUMFERENCE.toFixed(3)}"
          stroke-dashoffset="${CIRCUMFERENCE.toFixed(3)}"
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span class="baaz-cursor-badge">CLICK →</span>
    `;

    rootContainer.appendChild(this.el);

    this.progressCircle = this.el.querySelector('.baaz-cursor-progress');
    this.visible = false;
  }

  update(snapshot) {
    const shouldShow =
      !snapshot.isTouch &&
      snapshot.pointerActive &&
      snapshot.state !== INTERACTION_STATE.IDLE &&
      snapshot.state !== INTERACTION_STATE.CENTER_STAGE &&
      snapshot.activeId !== null;

    if (!shouldShow) {
      if (this.visible) {
        this.el.classList.remove('is-visible', 'is-complete');
        this.visible = false;
      }
      return;
    }

    if (!this.visible) {
      this.el.classList.add('is-visible');
      this.visible = true;
    }

    const isComplete = snapshot.state === INTERACTION_STATE.SPOTLIGHTED;
    this.el.classList.toggle('is-complete', isComplete);

    const progress = Math.max(0, Math.min(1, snapshot.chargeProgress));
    const offset = CIRCUMFERENCE * (1 - progress);
    this.progressCircle.style.strokeDashoffset = offset.toFixed(2);

    const { x, y } = snapshot.pointerClient;
    this.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  dispose() {
    this.el.remove();
  }
}
