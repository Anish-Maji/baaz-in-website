import * as THREE from 'three';
import {
  DEFAULT_PROFILE_ID,
  LAYOUT_PROFILES,
  PRODUCT_BY_ID,
  PRODUCTS,
  STAGE_CONFIG,
} from './config/products.js';
import { createStage } from './scene/createStage.js';
import { createLighting } from './scene/createLighting.js';
import { createPostProcessing } from './scene/createPostProcessing.js';
import { loadModels } from './scene/loadModels.js';
import { SilhouetteOutline } from './scene/SilhouetteOutline.js';
import { DigitalConstructEffect } from './scene/DigitalConstructEffect.js';
import { InteractionManager } from './interaction/InteractionManager.js';
import { CursorLoader } from './ui/CursorLoader.js';
import { TagOverlay } from './ui/TagOverlay.js';
import { DebugMenu } from './ui/DebugMenu.js';

export async function createBaazEcosystemStage(container, options = {}) {
  const config = {
    demoMode: STAGE_CONFIG.demoMode,
    routes: {},
    onNavigate: null,
    ...options,
  };

  // Loading UI
  const loadingOverlay = document.createElement('div');
  loadingOverlay.className = 'baaz-loading-overlay';
  loadingOverlay.innerHTML = `
    <div class="baaz-loading-label">LOADING BAAZ ECOSYSTEM</div>
    <div class="baaz-loading-bar-track">
      <div class="baaz-loading-bar-fill"></div>
    </div>
  `;
  container.appendChild(loadingOverlay);
  const progressFill = loadingOverlay.querySelector('.baaz-loading-bar-fill');

  // Top Basement Grotesque hero headings
  const heroHeader = document.createElement('header');
  heroHeader.className = 'baaz-hero-header';
  heroHeader.innerHTML = `
    <span class="baaz-hero-badge">BUILT FOR INDIA'S GROWING GIG ECONOMY</span>
    <h1 class="baaz-hero-title">BAAZ INFRASTRUCTURE</h1>
  `;
  container.appendChild(heroHeader);

  // Floating Center-Stage interaction prompts
  const centerPrompts = document.createElement('div');
  centerPrompts.className = 'baaz-center-prompts';
  centerPrompts.innerHTML = `
    <span class="baaz-prompt-item"><span class="baaz-prompt-key">↔ DRAG</span> ROTATE PRODUCT</span>
    <span class="baaz-prompt-sep"></span>
    <span class="baaz-prompt-item"><span class="baaz-prompt-key">CLICK HERO</span> VISIT PAGE</span>
    <span class="baaz-prompt-sep"></span>
    <button type="button" class="baaz-prompt-exit-btn">CLICK OUTSIDE / [ESC] TO EXIT</button>
  `;
  container.appendChild(centerPrompts);
  for (const evtName of ['pointerdown', 'pointermove', 'pointerup']) {
    centerPrompts.addEventListener(evtName, (evt) => evt.stopPropagation());
  }

  // Reconfirmation modal for navigating to a product page
  const confirmBackdrop = document.createElement('div');
  confirmBackdrop.className = 'baaz-confirm-backdrop';
  confirmBackdrop.innerHTML = `
    <div class="baaz-confirm-card" role="dialog" aria-modal="true">
      <span class="baaz-confirm-eyebrow">CONFIRM NAVIGATION</span>
      <h2 class="baaz-confirm-title"></h2>
      <p class="baaz-confirm-desc"></p>
      <div class="baaz-confirm-actions">
        <button type="button" class="baaz-confirm-btn" data-confirm="cancel">STAY HERE</button>
        <button type="button" class="baaz-confirm-btn baaz-confirm-btn--primary" data-confirm="go">GO TO PAGE →</button>
      </div>
    </div>
  `;
  container.appendChild(confirmBackdrop);
  for (const evtName of ['pointerdown', 'pointermove', 'pointerup']) {
    confirmBackdrop.addEventListener(evtName, (evt) => evt.stopPropagation());
  }

  const confirmTitleEl = confirmBackdrop.querySelector('.baaz-confirm-title');
  const confirmDescEl = confirmBackdrop.querySelector('.baaz-confirm-desc');
  const confirmCancelBtn = confirmBackdrop.querySelector('[data-confirm="cancel"]');
  const confirmGoBtn = confirmBackdrop.querySelector('[data-confirm="go"]');

  // Navigation preview toast (used when demoMode = true)
  const navToast = document.createElement('div');
  navToast.className = 'baaz-nav-toast';
  navToast.innerHTML = `
    <span class="baaz-nav-toast-dot"></span>
    <span class="baaz-nav-toast-text"></span>
    <button type="button" class="baaz-nav-toast-close" aria-label="Close notification">×</button>
  `;
  container.appendChild(navToast);
  const navToastText = navToast.querySelector('.baaz-nav-toast-text');
  const navToastClose = navToast.querySelector('.baaz-nav-toast-close');
  let toastTimer = null;

  navToastClose.addEventListener('click', (evt) => {
    evt.stopPropagation();
    navToast.classList.remove('is-visible');
  });

  const handleProductSelect = (productId) => {
    const product = PRODUCT_BY_ID[productId];
    if (!product) return;

    const targetUrl = config.routes[productId] || product.url;
    if (typeof config.onNavigate === 'function') {
      config.onNavigate(product, targetUrl);
      return;
    }

    if (!config.demoMode) {
      window.location.href = targetUrl;
      return;
    }

    navToastText.textContent = `REDIRECT → ${product.title} (${targetUrl})`;
    navToast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      navToast.classList.remove('is-visible');
    }, 3600);
  };

  let pendingConfirmId = null;
  let interaction = null;

  const openConfirmModal = (productId) => {
    const product = PRODUCT_BY_ID[productId];
    if (!product) return;
    const targetUrl = config.routes[productId] || product.url;
    pendingConfirmId = productId;
    confirmTitleEl.textContent = `EXPLORE ${product.title}?`;
    confirmDescEl.textContent = `Open the ${product.title} page (${targetUrl}) or stay here to keep inspecting in 3D.`;
    confirmBackdrop.classList.add('is-open');
    interaction?.setModalOpen(true);
  };

  const closeConfirmModal = () => {
    pendingConfirmId = null;
    confirmBackdrop.classList.remove('is-open');
    interaction?.setModalOpen(false);
  };

  confirmCancelBtn.addEventListener('click', () => closeConfirmModal());
  confirmBackdrop.addEventListener('click', (evt) => {
    if (evt.target === confirmBackdrop) closeConfirmModal();
  });
  confirmGoBtn.addEventListener('click', () => {
    const targetId = pendingConfirmId;
    closeConfirmModal();
    if (targetId) handleProductSelect(targetId);
  });

  const onModalKeyDown = (evt) => {
    if (evt.key === 'Escape' && pendingConfirmId) {
      closeConfirmModal();
    }
  };
  window.addEventListener('keydown', onModalKeyDown);

  // Renderer & Scene
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height);
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  container.appendChild(renderer.domElement);

  const vignette = document.createElement('div');
  vignette.className = 'baaz-vignette';
  vignette.setAttribute('aria-hidden', 'true');
  container.appendChild(vignette);

  const scene = new THREE.Scene();

  const cameraSettings = {
    camY: STAGE_CONFIG.camera.basePosition[1],
    camZ: STAGE_CONFIG.camera.basePosition[2],
    fov: STAGE_CONFIG.camera.fov,
    shiftY: STAGE_CONFIG.camera.viewShiftYFraction,
  };

  const camera = new THREE.PerspectiveCamera(cameraSettings.fov, width / height, 0.1, 60);
  const baseCamPos = new THREE.Vector3(0, cameraSettings.camY, cameraSettings.camZ);
  const orbitAnchor = new THREE.Vector3(...STAGE_CONFIG.camera.orbitAnchor);
  camera.position.copy(baseCamPos);
  camera.lookAt(orbitAnchor);

  const stage = createStage(scene);
  const lighting = createLighting(scene, renderer);
  const postProcessing = createPostProcessing(renderer, scene, camera, width, height, dpr);
  const outline = new SilhouetteOutline(width, height, dpr);

  const [, models] = await Promise.all([
    lighting.ready,
    loadModels(scene, renderer, (fraction) => {
      progressFill.style.width = `${Math.round(fraction * 100)}%`;
    }),
  ]);

  // Capture per-product home transforms for smooth Center Stage choreography
  const homeTransforms = new Map();
  const syncHomeTransform = (id) => {
    const entry = models.entries[id];
    if (!entry) return;
    homeTransforms.set(id, {
      position: entry.group.position.clone(),
      rotationY: entry.group.rotation.y,
      scale: entry.group.scale.x,
    });
  };

  const DEG = Math.PI / 180;
  const applyProfile = (profileId, updateView = true) => {
    const prof = LAYOUT_PROFILES[profileId];
    if (!prof) return;

    // Camera & Backdrop
    cameraSettings.camY = prof.camera.basePosition[1];
    cameraSettings.camZ = prof.camera.basePosition[2];
    cameraSettings.fov = prof.camera.fov;
    cameraSettings.shiftY = prof.camera.viewShiftYFraction;
    Object.assign(stage.backdropSettings, prof.backdrop);
    stage.applyBackdrop();

    // Main products first, then attach horizontal battery in world coordinates as child of main battery
    for (const id of ['scooter', 'swapStation', 'battery']) {
      const pDef = prof[id];
      const entry = models.entries[id];
      if (!pDef || !entry) continue;
      entry.group.position.set(...pDef.position);
      entry.group.rotation.set(
        pDef.rotationDeg[0] * DEG,
        pDef.rotationDeg[1] * DEG,
        pDef.rotationDeg[2] * DEG,
      );
      entry.group.scale.setScalar(pDef.scale ?? 1);
      syncHomeTransform(id);
    }

    const hDef = prof.batteryHoriz;
    const hEntry = models.entries.batteryHoriz;
    const bEntry = models.entries.battery;
    if (hDef && hEntry && bEntry) {
      models.productsGroup.attach(hEntry.group);
      hEntry.group.position.set(...hDef.position);
      hEntry.group.rotation.set(
        hDef.rotationDeg[0] * DEG,
        hDef.rotationDeg[1] * DEG,
        hDef.rotationDeg[2] * DEG,
      );
      hEntry.group.scale.setScalar(hDef.scale ?? 1);
      hEntry.group.userData.profileVisible = Boolean(hDef.visible);
      hEntry.group.visible = Boolean(hDef.visible);
      bEntry.group.updateMatrixWorld(true);
      hEntry.group.updateMatrixWorld(true);
      bEntry.group.attach(hEntry.group);
      syncHomeTransform('batteryHoriz');
    }

    // Hawkeye sub-parts (laptop + phone stand)
    const phoneEntry = models.entries.phone;
    if (phoneEntry?.subParts) {
      if (prof.hawkeyeLaptop && phoneEntry.subParts.laptop) {
        phoneEntry.subParts.laptop.position.set(...prof.hawkeyeLaptop.position);
        phoneEntry.subParts.laptop.rotation.set(
          prof.hawkeyeLaptop.rotationDeg[0] * DEG,
          prof.hawkeyeLaptop.rotationDeg[1] * DEG,
          prof.hawkeyeLaptop.rotationDeg[2] * DEG,
        );
        phoneEntry.subParts.laptop.scale.setScalar(prof.hawkeyeLaptop.scale ?? 1);
      }
      if (prof.hawkeyePhone && phoneEntry.subParts.phone) {
        phoneEntry.subParts.phone.position.set(...prof.hawkeyePhone.position);
        phoneEntry.subParts.phone.rotation.set(
          prof.hawkeyePhone.rotationDeg[0] * DEG,
          prof.hawkeyePhone.rotationDeg[1] * DEG,
          prof.hawkeyePhone.rotationDeg[2] * DEG,
        );
        phoneEntry.subParts.phone.scale.setScalar(prof.hawkeyePhone.scale ?? 1);
      }
      phoneEntry.syncBounds?.();
      syncHomeTransform('phone');
    }

    if (updateView) {
      updateViewportSize();
    }
    renderer.shadowMap.needsUpdate = true;
  };

  for (const p of PRODUCTS) syncHomeTransform(p.id);
  syncHomeTransform('batteryHoriz');
  applyProfile(DEFAULT_PROFILE_ID, false);

  // Render initial shadow map cleanly once all models are loaded
  renderer.shadowMap.needsUpdate = true;

  // Highlight scooter, swap station, and battery (which now parents horizontal battery too!) in HAWKEYE hover state
  const digitalConstructTargets = [
    models.entries.scooter,
    models.entries.swapStation,
    models.entries.battery,
  ].filter(Boolean);
  const digitalConstruct = new DigitalConstructEffect(digitalConstructTargets);

  interaction = new InteractionManager({
    domElement: renderer.domElement,
    camera,
    productsGroup: models.productsGroup,
    hitProxies: models.hitProxies,
    onSelect: handleProductSelect,
    onConfirmRequest: openConfirmModal,
  });

  const promptExitBtn = centerPrompts.querySelector('.baaz-prompt-exit-btn');
  promptExitBtn.addEventListener('click', () => {
    interaction.exitCenterStage();
  });

  const cursorLoader = new CursorLoader(container);
  const tagOverlay = new TagOverlay(container, models.entries, (productId) => {
    const cfg = PRODUCT_BY_ID[productId];
    if (cfg?.centerStageEnabled) {
      openConfirmModal(productId);
    } else {
      handleProductSelect(productId);
    }
  });

  // Spherical orbital coordinates strictly around platform center (0, 0, 0)
  const baseOffset = baseCamPos.clone().sub(orbitAnchor);
  const baseSpherical = new THREE.Spherical().setFromVector3(baseOffset);
  const orbitSpherical = new THREE.Spherical();
  const orbitCartesian = new THREE.Vector3();

  // Responsive framing with view offset so orbit anchor remains strictly platform center (0, 0, 0)
  let responsiveZOffset = 0;
  const updateViewportSize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const currentDpr = Math.min(window.devicePixelRatio || 1, 2);
    const aspect = w / h;

    responsiveZOffset = aspect < 1.38 ? (1.38 - aspect) * 4.8 : 0;

    camera.fov = cameraSettings.fov;
    camera.aspect = aspect;
    const offsetY = Math.round(h * cameraSettings.shiftY);
    camera.setViewOffset(w, h, 0, offsetY, w, h);
    camera.updateProjectionMatrix();

    baseCamPos.set(0, cameraSettings.camY, cameraSettings.camZ);
    baseOffset.copy(baseCamPos).sub(orbitAnchor);
    baseSpherical.setFromVector3(baseOffset);

    renderer.setPixelRatio(currentDpr);
    renderer.setSize(w, h);
    postProcessing.resize(w, h, currentDpr);
    outline.resize(w, h, currentDpr);
  };

  let isTransparentBg = false;

  // tuning panel (press D) only with ?debug in the URL
  const debugMenu = new URLSearchParams(location.search).has('debug') ? new DebugMenu(
    container,
    models.entries,
    cameraSettings,
    stage.backdropSettings,
    postProcessing.fxSettings,
    outline.settings,
    LAYOUT_PROFILES,
    DEFAULT_PROFILE_ID,
    {
      onTransformChange: (changedId) => {
        if (changedId === 'phone') {
          models.entries.phone?.syncBounds?.();
        }
        syncHomeTransform(changedId);
        renderer.shadowMap.needsUpdate = true;
      },
      onCameraChange: () => {
        updateViewportSize();
      },
      onBackdropChange: () => {
        stage.applyBackdrop();
        renderer.shadowMap.needsUpdate = true;
      },
      onFxChange: () => {
        postProcessing.applyFxSettings();
      },
      onOutlineChange: () => {
        outline.applySettings();
      },
      onProfileChange: (nextProfileId) => {
        interaction.exitCenterStage();
        applyProfile(nextProfileId, true);
      },
      onToggleUI: (hidden) => {
        container.classList.toggle('is-ui-hidden', hidden);
      },
      onToggleTransparentBg: (enabled) => {
        isTransparentBg = Boolean(enabled);
        stage.setTransparentMode(isTransparentBg);
        lighting.setTransparentBg(isTransparentBg);
        renderer.setClearColor(0x000000, isTransparentBg ? 0 : 1);
        container.classList.toggle('is-transparent-bg', isTransparentBg);
      },
      onScreenshot: () => {
        if (isTransparentBg) {
          renderer.setClearColor(0x000000, 0);
          renderer.clear(true, true, true);
        }
        postProcessing.render(0, lighting.spotlightMix);
        outline.render(renderer, scene, camera);
        const link = document.createElement('a');
        link.download = `baaz-stage-${Date.now()}.png`;
        link.href = renderer.domElement.toDataURL('image/png');
        link.click();
      },
    },
  ) : null;

  // Hide loading overlay cleanly once all assets are ready
  requestAnimationFrame(() => {
    loadingOverlay.classList.add('is-hidden');
  });

  updateViewportSize();

  const resizeObserver = new ResizeObserver(updateViewportSize);
  resizeObserver.observe(container);

  let currentFocusRadius = 0;
  let desiredFocusRadius = 0;
  const focusLookOffset = new THREE.Vector3();
  const desiredFocusLook = new THREE.Vector3();
  const currentLookAt = new THREE.Vector3();
  const tempTargetPos = new THREE.Vector3();

  let isVisible = true;
  let isTabVisible = document.visibilityState !== 'hidden';
  let rafId = null;
  let lastTime = performance.now();

  const renderFrame = (now) => {
    rafId = null;
    if (!isVisible || !isTabVisible) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const snapshot = interaction.update(dt);

    // Outline active ONLY during base-state hover / HAWKEYE hover — OFF in Center Stage!
    let outlineTargets = [];
    if (snapshot.outlineId && !snapshot.isCenterStage) {
      const mainGrp = models.entries[snapshot.outlineId]?.group;
      if (mainGrp) outlineTargets.push(mainGrp);
      if (snapshot.outlineId === 'battery' && models.entries.batteryHoriz?.group?.visible) {
        outlineTargets.push(models.entries.batteryHoriz.group);
      }
    }
    outline.setSelectedObject(outlineTargets);
    outline.update(dt);

    // Center-Stage choreography: active hero glides to center + rotates; others line up cleanly ON the shadowed back edge of the plinth
    let transformMoved = false;
    const moveAlpha = 1 - Math.exp(-5.4 * dt);
    const rotAlpha = 1 - Math.exp(-9.0 * dt);

    // Back-row slots pushed further back into deep unlit shadow
    const backRowSlots = [
      [-2.35, 0.0, -3.45],
      [0.0, 0.0, -3.65],
      [2.35, 0.0, -3.45],
    ];
    const retreatSlotMap = new Map();
    if (snapshot.isCenterStage && snapshot.activeId) {
      const others = PRODUCTS.filter((p) => p.id !== snapshot.activeId).sort((a, b) => {
        const ax = homeTransforms.get(a.id)?.position.x ?? a.position[0];
        const bx = homeTransforms.get(b.id)?.position.x ?? b.position[0];
        return ax - bx;
      });
      others.forEach((p, i) => {
        retreatSlotMap.set(p.id, backRowSlots[i] || [0, -0.04, -3.6]);
      });
    }

    const TWO_PI = Math.PI * 2;
    for (const p of PRODUCTS) {
      const entry = models.entries[p.id];
      const home = homeTransforms.get(p.id);
      if (!entry || !home) continue;

      let targetScale = home.scale;
      let targetRotY = home.rotationY;
      const isHero = snapshot.isCenterStage && p.id === snapshot.activeId;

      if (snapshot.isCenterStage && snapshot.activeId) {
        if (isHero) {
          const csPos = p.centerStagePos || [0, 0, 0.35];
          tempTargetPos.set(csPos[0], csPos[1], csPos[2]);
          targetScale = home.scale * (p.centerStageScale ?? 1.1);
          targetRotY = home.rotationY + snapshot.dragRotationY;
        } else {
          const slot = retreatSlotMap.get(p.id) || [0, -0.04, -3.6];
          tempTargetPos.set(slot[0], slot[1], slot[2]);
          targetScale = home.scale * 0.9;
        }
      } else {
        tempTargetPos.copy(home.position);
      }

      const prevPosDist = entry.group.position.distanceToSquared(tempTargetPos);
      const prevScaleDiff = Math.abs(entry.group.scale.x - targetScale);

      if (prevPosDist > 1e-6) {
        entry.group.position.lerp(tempTargetPos, moveAlpha);
        transformMoved = true;
      } else if (prevPosDist > 0) {
        entry.group.position.copy(tempTargetPos);
      }

      if (prevScaleDiff > 1e-4) {
        const nextScale = entry.group.scale.x + (targetScale - entry.group.scale.x) * moveAlpha;
        entry.group.scale.setScalar(nextScale);
        transformMoved = true;
      } else if (prevScaleDiff > 0) {
        entry.group.scale.setScalar(targetScale);
      }

      if (isHero) {
        const diff = targetRotY - entry.group.rotation.y;
        if (Math.abs(diff) > 1e-4) {
          entry.group.rotation.y += diff * rotAlpha;
          transformMoved = true;
        } else {
          entry.group.rotation.y = targetRotY;
        }
      } else {
        // Shortest-path angular unwind (e.g. spinning 720 deg unwinds 0 deg cleanly!)
        const shortestDelta =
          THREE.MathUtils.euclideanModulo(targetRotY - entry.group.rotation.y + Math.PI, TWO_PI) -
          Math.PI;
        if (Math.abs(shortestDelta) > 1e-4) {
          entry.group.rotation.y += shortestDelta * rotAlpha;
          transformMoved = true;
        } else {
          entry.group.rotation.y = targetRotY;
        }
      }
    }

    // Companion horizontal battery (parented to main battery) ONLY disappears in Battery's own Center Stage state;
    // in other products' Center Stage states it stays visible and retreats to the dark back row with the main battery!
    const horizFadeTarget = snapshot.isCenterStage && snapshot.activeId === 'battery' ? 1 : 0;
    const prevHorizFade = models._horizFade ?? 0;
    const nextHorizFade =
      prevHorizFade + (horizFadeTarget - prevHorizFade) * (1 - Math.exp(-7.5 * dt));
    models._horizFade = Math.abs(nextHorizFade - horizFadeTarget) < 0.002 ? horizFadeTarget : nextHorizFade;
    models.setBatteryHorizFade(models._horizFade);
    if (Math.abs(models._horizFade - prevHorizFade) > 0.001) {
      transformMoved = true;
    }

    // Scooter rig animation: parked lean + side stand down in base state, upright + stand retracted in Center Stage
    const poseMoved = models.updateScooterPose(
      dt,
      snapshot.isCenterStage && snapshot.activeId === 'scooter',
    );

    // Phone hover triggers digital cyber-blue constructs ONLY after the 2s loader completes
    const isPhoneDigitalMode = snapshot.spotlightId === 'phone' && !snapshot.isCenterStage;
    const digitalMix = digitalConstruct.update(dt, isPhoneDigitalMode);

    // Spotlight + dark stage activates on ALL 4 objects (including HAWKEYE) after 2s dwell completes
    const spotEntry = snapshot.spotlightId ? models.entries[snapshot.spotlightId] : null;
    const { spotlightMix, shadowDirty } = lighting.update(
      dt,
      snapshot.spotlightId,
      spotEntry,
      snapshot.isCenterStage,
    );
    if (shadowDirty || transformMoved || poseMoved) {
      renderer.shadowMap.needsUpdate = true;
    }

    stage.update(spotlightMix);
    models.setProductDimming(snapshot.isCenterStage ? snapshot.activeId : null, spotlightMix);
    models.updateEmissives(spotlightMix, snapshot.spotlightId);
    models.updateHeadlightGlow(
      camera,
      postProcessing.fxSettings.headlightGlow,
      spotlightMix,
      snapshot.spotlightId,
    );

    const isDarkStage = spotlightMix > 0.35;
    vignette.classList.toggle('is-dark', isDarkStage);
    heroHeader.classList.toggle('is-dark-stage', isDarkStage);
    centerPrompts.classList.toggle('is-visible', snapshot.isCenterStage);

    // Subtle spotlight focus dolly + spherical orbital pointer parallax around platform center
    if (spotEntry) {
      desiredFocusRadius = spotEntry.config.focusRadiusDelta ?? 0;
      desiredFocusLook.set(...spotEntry.config.lookAtFocusOffset);
    } else {
      desiredFocusRadius = 0;
      desiredFocusLook.set(0, 0, 0);
    }

    const focusAlpha = 1 - Math.exp(-4.2 * dt);
    currentFocusRadius += (desiredFocusRadius - currentFocusRadius) * focusAlpha;
    focusLookOffset.lerp(desiredFocusLook, focusAlpha);

    const px = interaction.parallax.x;
    const py = interaction.parallax.y;
    const { maxAzimuth, maxPolarOffset, minPolar, maxPolar } = STAGE_CONFIG.parallax;

    orbitSpherical.set(
      baseSpherical.radius + responsiveZOffset + currentFocusRadius * spotlightMix,
      THREE.MathUtils.clamp(baseSpherical.phi - py * maxPolarOffset, minPolar, maxPolar),
      baseSpherical.theta + px * maxAzimuth,
    );
    orbitCartesian.setFromSpherical(orbitSpherical);

    currentLookAt.copy(orbitAnchor).addScaledVector(focusLookOffset, spotlightMix);
    camera.position.copy(currentLookAt).add(orbitCartesian);
    camera.lookAt(currentLookAt);
    camera.updateMatrixWorld();

    cursorLoader.update(snapshot);
    tagOverlay.update(camera, snapshot, spotlightMix, digitalMix);

    postProcessing.render(dt, spotlightMix);
    outline.render(renderer, scene, camera);

    rafId = requestAnimationFrame(renderFrame);
  };

  const startLoop = () => {
    if (rafId === null && isVisible && isTabVisible) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) startLoop();
      else stopLoop();
    },
    { threshold: 0.02 },
  );
  intersectionObserver.observe(container);

  const onVisibilityChange = () => {
    isTabVisible = document.visibilityState !== 'hidden';
    if (isTabVisible) startLoop();
    else stopLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  startLoop();

  return {
    destroy() {
      stopLoop();
      if (toastTimer) clearTimeout(toastTimer);
      window.removeEventListener('keydown', onModalKeyDown);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      interaction.dispose();
      cursorLoader.dispose();
      tagOverlay.dispose();
      debugMenu?.dispose();
      digitalConstruct.dispose();
      postProcessing.dispose();
      outline.dispose();
      models.dispose();
      stage.dispose();
      lighting.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      vignette.remove();
      heroHeader.remove();
      centerPrompts.remove();
      confirmBackdrop.remove();
      loadingOverlay.remove();
      navToast.remove();
    },
  };
}
