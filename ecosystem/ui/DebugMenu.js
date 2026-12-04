import * as THREE from 'three';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

const TAB_DEFS = [
  { id: 'scooter', label: 'SCOOTER' },
  { id: 'swapStation', label: 'SWAP STN' },
  { id: 'battery', label: 'BATTERY' },
  { id: 'batteryHoriz', label: 'BAT HORIZ' },
  { id: 'hawkeyeLaptop', label: 'LAPTOP' },
  { id: 'hawkeyePhone', label: 'PHONE' },
  { id: 'camera', label: 'CAMERA' },
  { id: 'backdrop', label: 'BACKDROP' },
  { id: 'fx', label: 'FX / GRADE' },
];

const PRODUCT_SLIDER_DEFS = [
  { key: 'px', label: 'POS X', type: 'range', min: -3.5, max: 3.5, step: 0.02, unit: '' },
  { key: 'py', label: 'POS Y', type: 'range', min: -0.5, max: 1.5, step: 0.01, unit: '' },
  { key: 'pz', label: 'POS Z', type: 'range', min: -3.0, max: 3.0, step: 0.02, unit: '' },
  { key: 'rx', label: 'ROT X', type: 'range', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'ry', label: 'ROT Y', type: 'range', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'rz', label: 'ROT Z', type: 'range', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'sc', label: 'SCALE', type: 'range', min: 0.4, max: 1.8, step: 0.01, unit: '×' },
];

const CAMERA_SLIDER_DEFS = [
  { key: 'camY', label: 'CAM Y', type: 'range', min: 0.2, max: 3.2, step: 0.02, unit: '' },
  { key: 'camZ', label: 'CAM Z', type: 'range', min: 4.5, max: 13.0, step: 0.05, unit: '' },
  { key: 'fov', label: 'FOV', type: 'range', min: 20, max: 55, step: 1, unit: '°' },
  { key: 'shiftY', label: 'SHIFT Y', type: 'range', min: -0.35, max: 0.2, step: 0.005, unit: '' },
];

const BACKDROP_SLIDER_DEFS = [
  { key: 'wallZ', label: 'WALL Z', type: 'range', min: -20.0, max: -3.5, step: 0.1, unit: '' },
  { key: 'stripeX', label: 'STRIPE X', type: 'range', min: -12.0, max: 6.0, step: 0.05, unit: '' },
  { key: 'stripeWidth', label: 'STRIPE W', type: 'range', min: 0.3, max: 4.0, step: 0.05, unit: '' },
  { key: 'stripeColor', label: 'STRIPE COL', type: 'color' },
  { key: 'wallColor', label: 'WALL COL', type: 'color' },
  { key: 'floorColor', label: 'FLOOR COL', type: 'color' },
  { key: 'plinthColor', label: 'PLINTH COL', type: 'color' },
];

const FX_SLIDER_DEFS = [
  { key: 'outlineColor', label: 'OUTLINE COL', type: 'color' },
  { key: 'outlineThickness', label: 'OUTLINE PX', type: 'range', min: 0.5, max: 6.0, step: 0.05, unit: '' },
  { key: 'outlineOpacity', label: 'OUTLINE OP', type: 'range', min: 0.0, max: 1.0, step: 0.02, unit: '' },
  { key: 'bloomStrength', label: 'BLOOM STR', type: 'range', min: 0.0, max: 0.6, step: 0.01, unit: '' },
  { key: 'bloomRadius', label: 'BLOOM RAD', type: 'range', min: 0.0, max: 1.2, step: 0.02, unit: '' },
  { key: 'bloomThreshold', label: 'BLOOM THR', type: 'range', min: 0.8, max: 4.0, step: 0.05, unit: '' },
  { key: 'headlightGlow', label: 'HEADLIGHT', type: 'range', min: 0.0, max: 1.5, step: 0.02, unit: '' },
  { key: 'exposure', label: 'EXPOSURE', type: 'range', min: 0.65, max: 1.45, step: 0.01, unit: '' },
  { key: 'contrast', label: 'CONTRAST', type: 'range', min: 0.85, max: 1.35, step: 0.01, unit: '' },
  { key: 'saturation', label: 'SATURATION', type: 'range', min: 0.7, max: 1.4, step: 0.01, unit: '' },
  { key: 'temperature', label: 'TEMP', type: 'range', min: -0.35, max: 0.35, step: 0.01, unit: '' },
  { key: 'tint', label: 'TINT', type: 'range', min: -0.25, max: 0.25, step: 0.01, unit: '' },
  { key: 'shadows', label: 'SHADOWS', type: 'range', min: -0.15, max: 0.15, step: 0.005, unit: '' },
  { key: 'highlights', label: 'HIGHLIGHTS', type: 'range', min: -0.15, max: 0.15, step: 0.005, unit: '' },
  { key: 'vignette', label: 'VIGNETTE', type: 'range', min: 0.0, max: 0.6, step: 0.01, unit: '' },
  { key: 'grain', label: 'FILM GRAIN', type: 'range', min: 0.0, max: 0.05, step: 0.002, unit: '' },
];

export class DebugMenu {
  constructor(
    rootContainer,
    modelEntries,
    cameraSettings,
    backdropSettings,
    fxSettings,
    outlineSettings,
    profiles,
    initialProfileId,
    callbacks = {},
  ) {
    this.root = rootContainer;
    this.modelEntries = modelEntries;
    this.cameraSettings = cameraSettings;
    this.backdropSettings = backdropSettings;
    this.fxSettings = fxSettings;
    this.outlineSettings = outlineSettings || { enabled: true, color: '#ff7f24', thickness: 2.35, opacity: 1.0 };
    this.profiles = profiles || {};
    this.activeProfileId = initialProfileId;
    this.onTransformChange = callbacks.onTransformChange;
    this.onCameraChange = callbacks.onCameraChange;
    this.onBackdropChange = callbacks.onBackdropChange;
    this.onFxChange = callbacks.onFxChange;
    this.onOutlineChange = callbacks.onOutlineChange;
    this.onProfileChange = callbacks.onProfileChange;
    this.onToggleUI = callbacks.onToggleUI;
    this.onToggleTransparentBg = callbacks.onToggleTransparentBg;
    this.onScreenshot = callbacks.onScreenshot;

    this.uiHidden = false;
    this.transparentBg = false;

    this.targets = new Map();
    if (modelEntries.scooter) this.targets.set('scooter', { obj: modelEntries.scooter.group, productId: 'scooter' });
    if (modelEntries.swapStation) this.targets.set('swapStation', { obj: modelEntries.swapStation.group, productId: 'swapStation' });
    if (modelEntries.battery) this.targets.set('battery', { obj: modelEntries.battery.group, productId: 'battery' });
    if (modelEntries.batteryHoriz) {
      this.targets.set('batteryHoriz', { obj: modelEntries.batteryHoriz.group, productId: 'batteryHoriz' });
    }
    if (modelEntries.phone?.subParts?.laptop) {
      this.targets.set('hawkeyeLaptop', { obj: modelEntries.phone.subParts.laptop, productId: 'phone' });
    }
    if (modelEntries.phone?.subParts?.phone) {
      this.targets.set('hawkeyePhone', { obj: modelEntries.phone.subParts.phone, productId: 'phone' });
    }

    this.defaults = new Map();
    this._captureDefaults();
    this.fxDefaults = { ...fxSettings };
    this.outlineDefaults = { ...this.outlineSettings };

    this.activeId = 'scooter';
    this.isOpen = false;
    this.inputs = {};

    this.container = document.createElement('div');
    this.container.className = 'baaz-debug-root';

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'baaz-debug-toggle';
    this.toggleBtn.textContent = 'DEBUG [D]';

    const profileList = Object.values(this.profiles);
    this.panel = document.createElement('div');
    this.panel.className = 'baaz-debug-panel';
    this.panel.innerHTML = `
      <div class="baaz-debug-header">
        <span class="baaz-debug-title">STAGE DEBUGGER</span>
        <div class="baaz-debug-actions">
          <button type="button" class="baaz-debug-btn" data-action="reset">RESET</button>
          <button type="button" class="baaz-debug-btn baaz-debug-btn--accent" data-action="copy">COPY JSON</button>
        </div>
      </div>
      <div class="baaz-debug-tools">
        <button type="button" class="baaz-debug-tool-btn" data-tool="hide-ui">HIDE UI</button>
        <button type="button" class="baaz-debug-tool-btn" data-tool="trans-bg">TRANS BG</button>
        <button type="button" class="baaz-debug-tool-btn is-active" data-tool="outline">OUTLINE: ON</button>
        <button type="button" class="baaz-debug-tool-btn baaz-debug-tool-btn--shot" data-tool="shot">SHOT PNG</button>
      </div>
      <div class="baaz-debug-profiles">
        <span class="baaz-debug-profile-lbl">PROFILE</span>
        ${profileList
          .map(
            (p) =>
              `<button type="button" class="baaz-debug-profile-btn" data-profile="${p.id}">${p.label}</button>`,
          )
          .join('')}
      </div>
      <div class="baaz-debug-tabs">
        ${TAB_DEFS.map(
          (t) => `<button type="button" class="baaz-debug-tab" data-product="${t.id}">${t.label}</button>`,
        ).join('')}
      </div>
      <div class="baaz-debug-sliders"></div>
    `;

    this.slidersContainer = this.panel.querySelector('.baaz-debug-sliders');
    this.hideUiBtn = this.panel.querySelector('[data-tool="hide-ui"]');
    this.transBgBtn = this.panel.querySelector('[data-tool="trans-bg"]');
    this.outlineToggleBtn = this.panel.querySelector('[data-tool="outline"]');
    this.shotBtn = this.panel.querySelector('[data-tool="shot"]');

    this.container.appendChild(this.toggleBtn);
    this.container.appendChild(this.panel);
    this.root.appendChild(this.container);

    for (const evtName of ['pointerdown', 'pointermove', 'pointerup', 'click']) {
      this.container.addEventListener(evtName, (evt) => evt.stopPropagation());
    }

    this.toggleBtn.addEventListener('click', () => this.toggle());

    this.hideUiBtn.addEventListener('click', () => {
      this.uiHidden = !this.uiHidden;
      this.hideUiBtn.classList.toggle('is-active', this.uiHidden);
      this.hideUiBtn.textContent = this.uiHidden ? 'SHOW UI' : 'HIDE UI';
      this.onToggleUI?.(this.uiHidden);
    });

    this.transBgBtn.addEventListener('click', () => {
      this.transparentBg = !this.transparentBg;
      this.transBgBtn.classList.toggle('is-active', this.transparentBg);
      this.onToggleTransparentBg?.(this.transparentBg);
    });

    this.outlineToggleBtn.addEventListener('click', () => {
      this.outlineSettings.enabled = !this.outlineSettings.enabled;
      this.outlineToggleBtn.classList.toggle('is-active', this.outlineSettings.enabled);
      this.outlineToggleBtn.textContent = this.outlineSettings.enabled ? 'OUTLINE: ON' : 'OUTLINE: OFF';
      this.onOutlineChange?.(this.outlineSettings);
    });

    this.shotBtn.addEventListener('click', () => {
      this.onScreenshot?.();
      this.shotBtn.textContent = 'SAVED ✓';
      setTimeout(() => {
        this.shotBtn.textContent = 'SHOT PNG';
      }, 1200);
    });

    this.panel.querySelectorAll('.baaz-debug-profile-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.dataset.profile;
        if (!nextId || !this.profiles[nextId]) return;
        this.activeProfileId = nextId;
        this.onProfileChange?.(nextId);
        this._captureDefaults();
        this._syncUI();
      });
    });

    this.panel.querySelectorAll('.baaz-debug-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.activeId = tab.dataset.product;
        this._rebuildSliders();
        this._syncUI();
      });
    });

    this.panel.addEventListener('input', (evt) => {
      const target = evt.target;
      if (!(target instanceof HTMLInputElement)) return;
      this._applyFromUI();
    });

    const resetBtn = this.panel.querySelector('[data-action="reset"]');
    const copyBtn = this.panel.querySelector('[data-action="copy"]');

    resetBtn.addEventListener('click', () => {
      if (this.activeId === 'camera') {
        Object.assign(this.cameraSettings, this.cameraDefaults);
        this._syncUI();
        this.onCameraChange?.(this.cameraSettings);
        return;
      }
      if (this.activeId === 'backdrop') {
        Object.assign(this.backdropSettings, this.backdropDefaults);
        this._syncUI();
        this.onBackdropChange?.(this.backdropSettings);
        return;
      }
      if (this.activeId === 'fx') {
        Object.assign(this.fxSettings, this.fxDefaults);
        Object.assign(this.outlineSettings, this.outlineDefaults);
        this.outlineToggleBtn.classList.toggle('is-active', this.outlineSettings.enabled);
        this.outlineToggleBtn.textContent = this.outlineSettings.enabled ? 'OUTLINE: ON' : 'OUTLINE: OFF';
        this._syncUI();
        this.onFxChange?.(this.fxSettings);
        this.onOutlineChange?.(this.outlineSettings);
        return;
      }
      const def = this.defaults.get(this.activeId);
      const rec = this.targets.get(this.activeId);
      if (!def || !rec) return;
      rec.obj.position.copy(def.position);
      rec.obj.rotation.copy(def.rotation);
      rec.obj.scale.setScalar(def.scale);
      this._syncUI();
      this.onTransformChange?.(rec.productId);
    });

    copyBtn.addEventListener('click', async () => {
      const payload = {
        profile: this.activeProfileId,
        camera: {
          basePosition: [
            0,
            Number(this.cameraSettings.camY.toFixed(3)),
            Number(this.cameraSettings.camZ.toFixed(3)),
          ],
          fov: Math.round(this.cameraSettings.fov),
          viewShiftYFraction: Number(this.cameraSettings.shiftY.toFixed(3)),
        },
        backdrop: {
          wallZ: Number(this.backdropSettings.wallZ.toFixed(2)),
          stripeX: Number(this.backdropSettings.stripeX.toFixed(2)),
          stripeWidth: Number(this.backdropSettings.stripeWidth.toFixed(2)),
          stripeColor: this.backdropSettings.stripeColor,
          wallColor: this.backdropSettings.wallColor,
          floorColor: this.backdropSettings.floorColor,
          plinthColor: this.backdropSettings.plinthColor,
        },
        fx: { ...this.fxSettings },
        outline: { ...this.outlineSettings },
      };
      for (const [id, rec] of this.targets.entries()) {
        const g = rec.obj;
        payload[id] = {
          ...(id === 'batteryHoriz' ? { visible: g.visible } : {}),
          position: [
            Number(g.position.x.toFixed(3)),
            Number(g.position.y.toFixed(3)),
            Number(g.position.z.toFixed(3)),
          ],
          rotationY: Number(g.rotation.y.toFixed(3)),
          rotationDeg: [
            Math.round(g.rotation.x * RAD_TO_DEG),
            Math.round(g.rotation.y * RAD_TO_DEG),
            Math.round(g.rotation.z * RAD_TO_DEG),
          ],
          scale: Number(g.scale.x.toFixed(3)),
        };
      }
      const jsonText = JSON.stringify(payload, null, 2);
      try {
        await navigator.clipboard.writeText(jsonText);
        copyBtn.textContent = 'COPIED ✓';
      } catch {
        console.info('Baaz Debug Transforms:\n' + jsonText);
        copyBtn.textContent = 'LOGGED ✓';
      }
      setTimeout(() => {
        copyBtn.textContent = 'COPY JSON';
      }, 1400);
    });

    this._onKeyDown = (evt) => {
      if (evt.key.toLowerCase() === 'd' && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        this.toggle();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this._rebuildSliders();
    this._syncUI();
  }

  _captureDefaults() {
    this.defaults.clear();
    for (const [id, rec] of this.targets.entries()) {
      this.defaults.set(id, {
        position: rec.obj.position.clone(),
        rotation: rec.obj.rotation.clone(),
        scale: rec.obj.scale.x,
      });
    }
    this.cameraDefaults = { ...this.cameraSettings };
    this.backdropDefaults = { ...this.backdropSettings };
  }

  _rebuildSliders() {
    this.slidersContainer.innerHTML = '';
    this.inputs = {};
    const defs =
      this.activeId === 'camera'
        ? CAMERA_SLIDER_DEFS
        : this.activeId === 'backdrop'
          ? BACKDROP_SLIDER_DEFS
          : this.activeId === 'fx'
            ? FX_SLIDER_DEFS
            : PRODUCT_SLIDER_DEFS;

    for (const def of defs) {
      const row = document.createElement('label');
      row.className = 'baaz-debug-row';
      if (def.type === 'color') {
        row.innerHTML = `
          <span class="baaz-debug-label">${def.label}</span>
          <input type="color" class="baaz-debug-color" data-key="${def.key}" />
          <span class="baaz-debug-val" data-val="${def.key}">#ff6300</span>
        `;
      } else {
        row.innerHTML = `
          <span class="baaz-debug-label">${def.label}</span>
          <input
            type="range"
            class="baaz-debug-range"
            data-key="${def.key}"
            min="${def.min}"
            max="${def.max}"
            step="${def.step}"
          />
          <span class="baaz-debug-val" data-val="${def.key}">0</span>
        `;
      }
      this.slidersContainer.appendChild(row);
      this.inputs[def.key] = {
        input: row.querySelector('input'),
        valEl: row.querySelector('[data-val]'),
        type: def.type,
        unit: def.unit || '',
        step: def.step || 0.01,
      };
    }
  }

  toggle(force) {
    this.isOpen = typeof force === 'boolean' ? force : !this.isOpen;
    this.panel.classList.toggle('is-open', this.isOpen);
    this.toggleBtn.classList.toggle('is-active', this.isOpen);
  }

  _syncUI() {
    this.panel.querySelectorAll('.baaz-debug-profile-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.profile === this.activeProfileId);
    });
    this.panel.querySelectorAll('.baaz-debug-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.product === this.activeId);
    });

    let values;
    if (this.activeId === 'camera') {
      values = { ...this.cameraSettings };
    } else if (this.activeId === 'backdrop') {
      values = { ...this.backdropSettings };
    } else if (this.activeId === 'fx') {
      values = {
        ...this.fxSettings,
        outlineColor: this.outlineSettings.color,
        outlineThickness: this.outlineSettings.thickness,
        outlineOpacity: this.outlineSettings.opacity,
      };
    } else {
      const rec = this.targets.get(this.activeId);
      if (!rec) return;
      const g = rec.obj;
      values = {
        px: g.position.x,
        py: g.position.y,
        pz: g.position.z,
        rx: THREE.MathUtils.euclideanModulo(g.rotation.x * RAD_TO_DEG + 180, 360) - 180,
        ry: THREE.MathUtils.euclideanModulo(g.rotation.y * RAD_TO_DEG + 180, 360) - 180,
        rz: THREE.MathUtils.euclideanModulo(g.rotation.z * RAD_TO_DEG + 180, 360) - 180,
        sc: g.scale.x,
      };
    }

    for (const [key, val] of Object.entries(values)) {
      const field = this.inputs[key];
      if (!field) continue;
      field.input.value = String(val);
      if (field.type === 'color') {
        field.valEl.textContent = String(val).toUpperCase();
      } else {
        const formatted =
          field.step >= 1 ? Math.round(val) : field.step <= 0.005 ? val.toFixed(3) : val.toFixed(2);
        field.valEl.textContent = `${formatted}${field.unit}`;
      }
    }
  }

  _applyFromUI() {
    const getNum = (k) => parseFloat(this.inputs[k].input.value);
    const getStr = (k) => String(this.inputs[k].input.value);

    if (this.activeId === 'camera') {
      this.cameraSettings.camY = getNum('camY');
      this.cameraSettings.camZ = getNum('camZ');
      this.cameraSettings.fov = getNum('fov');
      this.cameraSettings.shiftY = getNum('shiftY');
      this._syncUI();
      this.onCameraChange?.(this.cameraSettings);
      return;
    }

    if (this.activeId === 'backdrop') {
      this.backdropSettings.wallZ = getNum('wallZ');
      this.backdropSettings.stripeX = getNum('stripeX');
      this.backdropSettings.stripeWidth = getNum('stripeWidth');
      this.backdropSettings.stripeColor = getStr('stripeColor');
      this.backdropSettings.wallColor = getStr('wallColor');
      this.backdropSettings.floorColor = getStr('floorColor');
      this.backdropSettings.plinthColor = getStr('plinthColor');
      this._syncUI();
      this.onBackdropChange?.(this.backdropSettings);
      return;
    }

    if (this.activeId === 'fx') {
      this.outlineSettings.color = getStr('outlineColor');
      this.outlineSettings.thickness = getNum('outlineThickness');
      this.outlineSettings.opacity = getNum('outlineOpacity');
      for (const def of FX_SLIDER_DEFS) {
        if (def.key.startsWith('outline')) continue;
        this.fxSettings[def.key] = getNum(def.key);
      }
      this._syncUI();
      this.onFxChange?.(this.fxSettings);
      this.onOutlineChange?.(this.outlineSettings);
      return;
    }

    const rec = this.targets.get(this.activeId);
    if (!rec) return;

    rec.obj.position.set(getNum('px'), getNum('py'), getNum('pz'));
    rec.obj.rotation.set(getNum('rx') * DEG_TO_RAD, getNum('ry') * DEG_TO_RAD, getNum('rz') * DEG_TO_RAD);
    rec.obj.scale.setScalar(getNum('sc'));
    this._syncUI();
    this.onTransformChange?.(rec.productId);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    this.container.remove();
  }
}
