import * as THREE from 'three';
import { PRODUCT_BY_ID, STAGE_CONFIG } from '../config/products.js';

export const INTERACTION_STATE = {
  IDLE: 'IDLE',
  CHARGING: 'CHARGING',
  SPOTLIGHTED: 'SPOTLIGHTED',
  CENTER_STAGE: 'CENTER_STAGE',
};

export class InteractionManager {
  constructor({ domElement, camera, productsGroup, hitProxies, onSelect, onConfirmRequest }) {
    this.domElement = domElement;
    this.camera = camera;
    this.productsGroup = productsGroup;
    this.hitProxies = hitProxies || productsGroup.children;
    this.onSelect = onSelect;
    this.onConfirmRequest = onConfirmRequest;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.set(2);
    this.pointerNDC = new THREE.Vector2(99, 99);
    this.pointerClient = { x: 0, y: 0 };
    this.pointerActive = false;
    this.pointerType = 'mouse';

    this.rawParallax = new THREE.Vector2(0, 0);
    this.parallax = new THREE.Vector2(0, 0);

    this.state = INTERACTION_STATE.IDLE;
    this.activeId = null;
    this.chargeElapsedMs = 0;
    this.chargeProgress = 0;
    this.exitGraceMs = 0;
    this.downPos = null;

    // Center-stage drag-to-rotate state
    this.isDragging = false;
    this.lastDragX = 0;
    this.dragMoved = 0;
    this.dragRotationY = 0;
    this.targetDragRotationY = 0;
    this.isModalOpen = false;
    this.stickySpotlight = false;

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);

    domElement.addEventListener('pointermove', this._onPointerMove);
    domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    domElement.addEventListener('pointerleave', this._onPointerLeave);
    window.addEventListener('keydown', this._onKeyDown);
  }

  setModalOpen(open) {
    this.isModalOpen = Boolean(open);
    if (this.isModalOpen) {
      this.isDragging = false;
      this.downPos = null;
    }
  }

  exitCenterStage() {
    this._resetToIdle();
  }

  _updatePointerCoords(evt) {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((evt.clientY - rect.top) / rect.height) * 2 - 1);

    this.pointerNDC.set(nx, ny);
    this.pointerClient.x = evt.clientX;
    this.pointerClient.y = evt.clientY;
    this.pointerType = evt.pointerType || 'mouse';
    this.pointerActive = true;

    if (this.pointerType !== 'touch' && this.state !== INTERACTION_STATE.CENTER_STAGE) {
      this.rawParallax.set(
        THREE.MathUtils.clamp(nx, -1, 1),
        THREE.MathUtils.clamp(ny, -1, 1),
      );
    }
  }

  _raycastProduct() {
    if (!this.pointerActive || this.hitProxies.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);
    for (const hit of hits) {
      if (hit.object.userData?.productId) {
        return hit.object.userData.productId;
      }
    }
    return null;
  }

  _onPointerMove(evt) {
    if (this.isModalOpen) return;
    this._updatePointerCoords(evt);

    if (this.state === INTERACTION_STATE.CENTER_STAGE && this.isDragging) {
      const dx = evt.clientX - this.lastDragX;
      this.lastDragX = evt.clientX;
      this.dragMoved += Math.abs(dx);
      this.targetDragRotationY += dx * 0.009;
    }
  }

  _onPointerDown(evt) {
    if (this.isModalOpen) return;
    this._updatePointerCoords(evt);
    this.downPos = { x: evt.clientX, y: evt.clientY };

    if (this.state === INTERACTION_STATE.CENTER_STAGE) {
      this.isDragging = true;
      this.lastDragX = evt.clientX;
      this.dragMoved = 0;
    }
  }

  _onPointerUp(evt) {
    if (this.isModalOpen) return;
    if (!this.downPos) return;

    const movedDist = Math.hypot(evt.clientX - this.downPos.x, evt.clientY - this.downPos.y);
    const wasDragging = this.isDragging;
    this.downPos = null;
    this.isDragging = false;

    if (movedDist > 10 || (wasDragging && this.dragMoved > 10)) {
      return;
    }

    this._updatePointerCoords(evt);
    const hitId = this._raycastProduct();

    // In Center Stage mode: clicking the active hero opens confirmation; clicking outside exits
    if (this.state === INTERACTION_STATE.CENTER_STAGE) {
      if (hitId && hitId === this.activeId) {
        if (this.onConfirmRequest) {
          this.onConfirmRequest(this.activeId);
        } else {
          this.onSelect?.(this.activeId);
        }
      } else {
        this._resetToIdle();
      }
      return;
    }

    // In sticky SPOTLIGHTED mode (e.g. clicked HAWKEYE): clicking active opens confirm/select; clicking outside exits
    if (this.state === INTERACTION_STATE.SPOTLIGHTED && this.stickySpotlight) {
      if (hitId && hitId === this.activeId) {
        if (this.onConfirmRequest) {
          this.onConfirmRequest(this.activeId);
        } else {
          this.onSelect?.(this.activeId);
        }
      } else {
        this._resetToIdle();
      }
      return;
    }

    // Click on any product enters Center Stage or HAWKEYE hover state directly (no immediate redirect!)
    if (hitId) {
      const cfg = PRODUCT_BY_ID[hitId];
      this.activeId = hitId;
      this.chargeElapsedMs = STAGE_CONFIG.dwellDurationMs;
      this.chargeProgress = 1;
      this.dragRotationY = 0;
      this.targetDragRotationY = 0;
      if (cfg?.centerStageEnabled) {
        this.state = INTERACTION_STATE.CENTER_STAGE;
        this.stickySpotlight = false;
      } else {
        this.state = INTERACTION_STATE.SPOTLIGHTED;
        this.stickySpotlight = true;
      }
    } else if (this.pointerType === 'touch') {
      this._resetToIdle();
    }
  }

  _onPointerLeave() {
    if (this.pointerType === 'touch') return;
    if (
      this.state === INTERACTION_STATE.CENTER_STAGE ||
      (this.state === INTERACTION_STATE.SPOTLIGHTED && this.stickySpotlight)
    ) {
      return;
    }
    this.pointerActive = false;
    this.pointerNDC.set(99, 99);
    this.rawParallax.set(0, 0);
  }

  _onKeyDown(evt) {
    if (
      evt.key === 'Escape' &&
      (this.state === INTERACTION_STATE.CENTER_STAGE || this.stickySpotlight) &&
      !this.isModalOpen
    ) {
      this._resetToIdle();
    }
  }

  _resetToIdle() {
    this.state = INTERACTION_STATE.IDLE;
    this.activeId = null;
    this.chargeElapsedMs = 0;
    this.chargeProgress = 0;
    this.exitGraceMs = 0;
    this.isDragging = false;
    this.stickySpotlight = false;
    this.dragRotationY = 0;
    this.targetDragRotationY = 0;
  }

  selectProduct(productId) {
    if (productId) this.onSelect?.(productId);
  }

  update(dtSeconds) {
    // Damped cursor parallax (settles gently toward neutral during center-stage inspection)
    if (this.state === INTERACTION_STATE.CENTER_STAGE) {
      this.rawParallax.set(0, 0);
    }
    const pAlpha = 1 - Math.exp(-STAGE_CONFIG.parallax.damping * dtSeconds);
    this.parallax.lerp(this.rawParallax, pAlpha);

    // Smooth inertia on drag-to-rotate
    const dragAlpha = 1 - Math.exp(-10.0 * dtSeconds);
    this.dragRotationY += (this.targetDragRotationY - this.dragRotationY) * dragAlpha;

    // Center Stage is sticky until user clicks outside or presses Esc
    if (this.state === INTERACTION_STATE.CENTER_STAGE) {
      if (this.isDragging) {
        this.domElement.style.cursor = 'grabbing';
      } else {
        const hitId = this._raycastProduct();
        this.domElement.style.cursor = hitId === this.activeId ? 'pointer' : 'grab';
      }
      return this.getSnapshot();
    }

    // Sticky clicked HAWKEYE spotlight stays active until user clicks outside or presses Esc
    if (this.state === INTERACTION_STATE.SPOTLIGHTED && this.stickySpotlight) {
      const hitId = this._raycastProduct();
      this.domElement.style.cursor = hitId === this.activeId ? 'pointer' : 'default';
      return this.getSnapshot();
    }

    // Touch spotlight state stays sticky until next tap
    if (this.pointerType === 'touch') {
      return this.getSnapshot();
    }

    const dtMs = dtSeconds * 1000;
    const hitId = this._raycastProduct();

    if (hitId) {
      this.exitGraceMs = 0;

      if (hitId !== this.activeId) {
        this.activeId = hitId;
        this.state = INTERACTION_STATE.CHARGING;
        this.chargeElapsedMs = 0;
        this.chargeProgress = 0;
      } else if (this.state === INTERACTION_STATE.CHARGING) {
        this.chargeElapsedMs = Math.min(STAGE_CONFIG.dwellDurationMs, this.chargeElapsedMs + dtMs);
        this.chargeProgress = this.chargeElapsedMs / STAGE_CONFIG.dwellDurationMs;

        if (this.chargeElapsedMs >= STAGE_CONFIG.dwellDurationMs) {
          const cfg = PRODUCT_BY_ID[this.activeId];
          if (cfg?.centerStageEnabled) {
            this.state = INTERACTION_STATE.CENTER_STAGE;
            this.dragRotationY = 0;
            this.targetDragRotationY = 0;
          } else {
            // HAWKEYE stack stays in normal dark-stage + digital construct hover mode
            this.state = INTERACTION_STATE.SPOTLIGHTED;
          }
          this.chargeProgress = 1;
        }
      }
    } else if (this.activeId !== null) {
      this.exitGraceMs += dtMs;
      if (this.exitGraceMs >= STAGE_CONFIG.hoverExitGraceMs || !this.pointerActive) {
        this._resetToIdle();
      }
    }

    this.domElement.style.cursor = this.activeId ? 'pointer' : 'default';

    return this.getSnapshot();
  }

  getSnapshot() {
    const isCenterStage = this.state === INTERACTION_STATE.CENTER_STAGE;
    const isSpotlighted =
      this.state === INTERACTION_STATE.SPOTLIGHTED || isCenterStage;
    return {
      state: this.state,
      activeId: this.activeId,
      outlineId: this.activeId,
      spotlightId: isSpotlighted ? this.activeId : null,
      isCenterStage,
      isDragging: this.isDragging,
      dragRotationY: this.dragRotationY,
      chargeProgress: this.chargeProgress,
      pointerClient: this.pointerClient,
      pointerActive: this.pointerActive,
      isTouch: this.pointerType === 'touch',
    };
  }

  dispose() {
    this.domElement.removeEventListener('pointermove', this._onPointerMove);
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.domElement.removeEventListener('pointerleave', this._onPointerLeave);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
