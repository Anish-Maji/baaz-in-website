import * as THREE from 'three';
import { PRODUCTS } from '../config/products.js';
import { INTERACTION_STATE } from '../interaction/InteractionManager.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const TELEMETRY_FEEDS = {
  scooter: [
    '> [OK] MCU_SYNC 25.0 KM/H NOMINAL',
    '> [TX] GPS_LOCK 28.494°N 77.082°E',
    '> [OK] BMS_BUS 51.8V · SOC 94%',
    '> [IO] SIDESTAND_SNSR DEPLOYED',
    '> [TX] HEARTBEAT IN-DEL-01 14ms',
  ],
  swapStation: [
    '> [BAY] 9/9 SLOTS ONLINE · 2.0 kVA',
    '> [OK] THERMAL_LOOP 29.4°C OPTIMAL',
    '> [TX] RFID_AUTH READY · TLS 1.3',
    '> [OK] GRID_SYNC 230.4V 50.0Hz',
    '> [IO] DOOR_LOCKS VERIFIED SEALED',
  ],
  battery: [
    '> [CELL] LFP_16S BALANCED Δ8mV',
    '> [OK] PACK_TEMP 31.2°C · IP67',
    '> [TX] CYCLE_CNT 412 / 2000+',
    '> [OK] CHARGE_READY 1.50 kWh',
    '> [IO] CAN_BUS 500kbps ACTIVE',
  ],
};

export class TagOverlay {
  constructor(rootContainer, modelEntries, onTagClick) {
    this.root = rootContainer;
    this.modelEntries = modelEntries;
    this.onTagClick = onTagClick;

    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', 'baaz-leaders-svg');
    this.svg.setAttribute('aria-hidden', 'true');

    this.cardsLayer = document.createElement('div');
    this.cardsLayer.className = 'baaz-tags-layer';

    this.root.appendChild(this.svg);
    this.root.appendChild(this.cardsLayer);

    this.items = new Map();
    this._projVec = new THREE.Vector3();

    for (const product of PRODUCTS) {
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', 'baaz-leader-group');

      const line = document.createElementNS(SVG_NS, 'polyline');
      line.setAttribute('class', 'baaz-leader-line');
      line.setAttribute('fill', 'none');

      const ring = document.createElementNS(SVG_NS, 'circle');
      ring.setAttribute('class', 'baaz-anchor-ring');
      ring.setAttribute('r', '7');

      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('class', 'baaz-anchor-dot');
      dot.setAttribute('r', '3.2');

      group.appendChild(line);
      group.appendChild(ring);
      group.appendChild(dot);
      this.svg.appendChild(group);

      const specsHtml = (product.specs || [])
        .map(
          (s) => `
            <span class="baaz-tag-spec-row">
              <span class="baaz-tag-spec-label">${s.label}</span>
              <span class="baaz-tag-spec-val">${s.value}</span>
            </span>
          `,
        )
        .join('');

      const feed = TELEMETRY_FEEDS[product.id];
      const telemetryHtml = feed
        ? `
          <span class="baaz-tag-telemetry">
            <span class="baaz-tag-telemetry-head">
              <span class="baaz-tag-telemetry-dot"></span>
              <span>STATUS // LIVE</span>
            </span>
            <span class="baaz-tag-telemetry-log" data-telemetry-log>
              <span class="baaz-tag-telemetry-line">${feed[0]}</span>
              <span class="baaz-tag-telemetry-line">${feed[1]}</span>
              <span class="baaz-tag-telemetry-line">${feed[2]}</span>
            </span>
          </span>
        `
        : '';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `baaz-tag baaz-tag--${product.tagSlot}`;
      card.dataset.productId = product.id;
      card.setAttribute('aria-label', `${product.title} — ${product.metric}`);
      card.innerHTML = `
        <span class="baaz-tag-eyebrow">${product.eyebrow}</span>
        <span class="baaz-tag-title">${product.title}</span>
        <span class="baaz-tag-box">
          <span class="baaz-tag-metric">${product.metric}</span>
          <span class="baaz-tag-cta">EXPLORE →</span>
        </span>
        <span class="baaz-tag-specs">${specsHtml}</span>
        ${telemetryHtml}
      `;

      card.addEventListener('click', (evt) => {
        evt.stopPropagation();
        this.onTagClick?.(product.id);
      });

      this.cardsLayer.appendChild(card);

      this.items.set(product.id, {
        product,
        group,
        line,
        ring,
        dot,
        card,
        telemetryLogEl: card.querySelector('[data-telemetry-log]'),
        feed: feed || null,
        lastFeedTick: -1,
      });
    }
  }

  update(camera, snapshot, spotlightMix, digitalMix = 0) {
    const containerRect = this.root.getBoundingClientRect();
    const width = containerRect.width;
    const height = containerRect.height;
    if (width <= 0 || height <= 0) return;

    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const isCenterStage = snapshot.state === INTERACTION_STATE.CENTER_STAGE;
    const isSpotlighted =
      snapshot.state === INTERACTION_STATE.SPOTLIGHTED || isCenterStage;
    const isPhoneDigital = digitalMix > 0.25;
    const isDarkStage = spotlightMix > 0.35;

    for (const [id, item] of this.items.entries()) {
      const entry = this.modelEntries[id];
      if (!entry) continue;

      const isActive = snapshot.activeId === id;
      const isCenterHero = isCenterStage && isActive;
      const isHiddenCenter = isCenterStage && !isActive;
      const isDigitalConstruct = isPhoneDigital && id !== 'phone';
      const isDimmed = !isHiddenCenter && isSpotlighted && !isActive && !isDigitalConstruct;

      item.card.classList.toggle('is-active', isActive);
      item.card.classList.toggle('is-spotlighted', isSpotlighted && isActive);
      item.card.classList.toggle('is-center-hero', isCenterHero);
      item.card.classList.toggle('is-hidden-center', isHiddenCenter);
      item.card.classList.toggle('is-dimmed', isDimmed);
      item.card.classList.toggle('is-dark-stage', isDarkStage);
      item.card.classList.toggle('is-digital-construct', isDigitalConstruct);

      item.group.classList.toggle('is-active', isActive);
      item.group.classList.toggle('is-center-hero', isCenterHero);
      item.group.classList.toggle('is-hidden-center', isHiddenCenter);
      item.group.classList.toggle('is-dimmed', isDimmed);
      item.group.classList.toggle('is-dark-stage', isDarkStage);
      item.group.classList.toggle('is-digital-construct', isDigitalConstruct);

      // Tick live scrolling console telemetry lines when HAWKEYE digital construct mode is active
      if (isDigitalConstruct && item.telemetryLogEl && item.feed) {
        const tick = Math.floor(performance.now() / 1150);
        if (tick !== item.lastFeedTick) {
          item.lastFeedTick = tick;
          const n = item.feed.length;
          const l0 = item.feed[tick % n];
          const l1 = item.feed[(tick + 1) % n];
          const l2 = item.feed[(tick + 2) % n];
          item.telemetryLogEl.innerHTML =
            `<span class="baaz-tag-telemetry-line">${l0}</span>` +
            `<span class="baaz-tag-telemetry-line">${l1}</span>` +
            `<span class="baaz-tag-telemetry-line is-latest">${l2}</span>`;
        }
      }

      // In Center Stage, lock the hero anchor in stationary world space so rotating the product never moves the dot!
      if (isCenterHero && item.product.centerStagePos && item.product.centerStageAnchor) {
        const cp = item.product.centerStagePos;
        const ca = item.product.centerStageAnchor;
        this._projVec.set(cp[0] + ca[0], cp[1] + ca[1], cp[2] + ca[2]);
      } else {
        entry.anchorNode.getWorldPosition(this._projVec);
      }
      this._projVec.project(camera);

      const ax = (this._projVec.x * 0.5 + 0.5) * width;
      const ay = (-this._projVec.y * 0.5 + 0.5) * height;

      item.dot.setAttribute('cx', ax.toFixed(1));
      item.dot.setAttribute('cy', ay.toFixed(1));
      item.ring.setAttribute('cx', ax.toFixed(1));
      item.ring.setAttribute('cy', ay.toFixed(1));

      const cardRect = item.card.getBoundingClientRect();
      const isLeftTag = item.product.tagSlot.startsWith('left');
      const gap = 10;

      const tx = isLeftTag
        ? cardRect.right - containerRect.left + gap
        : cardRect.left - containerRect.left - gap;
      const ty = cardRect.top - containerRect.top + Math.min(46, cardRect.height * 0.34);

      const dy = ty - ay;
      const dx = tx - ax;
      const diag = Math.min(Math.abs(dx) * 0.48, Math.abs(dy) + 26);
      const ex = isLeftTag ? ax - diag : ax + diag;
      const ey = ty;

      const points =
        Math.abs(dx) > 36
          ? `${ax.toFixed(1)},${ay.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`
          : `${ax.toFixed(1)},${ay.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`;

      item.line.setAttribute('points', points);
    }
  }

  dispose() {
    this.svg.remove();
    this.cardsLayer.remove();
  }
}
