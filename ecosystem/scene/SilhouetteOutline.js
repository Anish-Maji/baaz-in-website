import * as THREE from 'three';

export class SilhouetteOutline {
  constructor(width = 1, height = 1, dpr = 1) {
    const maskScale = Math.min(dpr, 1.0);
    this.maskRT = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * maskScale)),
      Math.max(1, Math.floor(height * maskScale)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
      },
    );

    this.maskMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.quadMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tMask: { value: this.maskRT.texture },
        uTexelSize: { value: new THREE.Vector2(1 / Math.max(1, width), 1 / Math.max(1, height)) },
        uColor: { value: new THREE.Color(0xff7f24) },
        uOpacity: { value: 0.0 },
        uThickness: { value: 2.35 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMask;
        uniform vec2 uTexelSize;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uThickness;
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.001) discard;

          float center = texture2D(tMask, vUv).r;
          if (center > 0.85) discard;

          float innerMax = 0.0;
          float outerMax = 0.0;

          // 16 radial samples across 2 concentric rings for smooth anti-aliased contours
          const int DIRS = 16;
          for (int i = 0; i < DIRS; i++) {
            float angle = float(i) * 0.3926990817; // 2*PI / 16
            vec2 dir = vec2(cos(angle), sin(angle));
            float s1 = texture2D(tMask, vUv + dir * uTexelSize * uThickness).r;
            float s2 = texture2D(tMask, vUv + dir * uTexelSize * (uThickness * 1.75)).r;
            innerMax = max(innerMax, s1);
            outerMax = max(outerMax, s2);
          }

          float edge = clamp(innerMax - center, 0.0, 1.0);
          float halo = clamp(outerMax - max(center, innerMax), 0.0, 1.0) * 0.28;
          float alpha = clamp(edge * 0.96 + halo, 0.0, 1.0) * uOpacity;

          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <colorspace_fragment>
        }
      `,
    });

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(quadGeo, this.quadMaterial);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    this.selectedGroups = [];
    this.opacity = 0;
    this.targetOpacity = 0;
    this.settings = {
      enabled: true,
      color: '#ff7f24',
      thickness: 2.35,
      opacity: 1.0,
    };
  }

  applySettings() {
    this.quadMaterial.uniforms.uColor.value.set(this.settings.color);
    this.quadMaterial.uniforms.uThickness.value = this.settings.thickness;
  }

  setSelectedObject(groupOrGroups) {
    const nextGroups = Array.isArray(groupOrGroups)
      ? groupOrGroups.filter(Boolean)
      : groupOrGroups
        ? [groupOrGroups]
        : [];

    const same =
      nextGroups.length === this.selectedGroups.length &&
      nextGroups.every((g, i) => g === this.selectedGroups[i]);
    if (same) return;

    for (const prev of this.selectedGroups) {
      prev.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isHitProxy && !obj.userData?.isDigitalOverlay) {
          obj.layers.disable(1);
        }
      });
    }
    this.selectedGroups = nextGroups;
    for (const g of this.selectedGroups) {
      g.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isHitProxy && !obj.userData?.isDigitalOverlay) {
          obj.layers.enable(1);
        }
      });
    }
    this.targetOpacity = this.selectedGroups.length > 0 ? 1.0 : 0.0;
  }

  update(dt) {
    const desired = this.settings.enabled ? this.targetOpacity : 0.0;
    const speed = desired > this.opacity ? 14.0 : 12.0;
    this.opacity += (desired - this.opacity) * (1 - Math.exp(-speed * dt));
    if (Math.abs(this.opacity - desired) < 0.002) {
      this.opacity = desired;
    }
    this.quadMaterial.uniforms.uOpacity.value = this.opacity * this.settings.opacity;
  }

  resize(width, height, dpr) {
    const maskScale = Math.min(dpr, 1.0);
    const w = Math.max(1, Math.floor(width * maskScale));
    const h = Math.max(1, Math.floor(height * maskScale));
    this.maskRT.setSize(w, h);
    // Keep outline thickness consistent in CSS pixels regardless of DPR
    this.quadMaterial.uniforms.uTexelSize.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }

  render(renderer, scene, camera) {
    if (this.selectedGroups.length === 0 || this.opacity <= 0.002) return;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevBg = scene.background;
    const prevOverride = scene.overrideMaterial;
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();

    camera.layers.set(1);
    scene.background = null;
    scene.overrideMaterial = this.maskMaterial;

    renderer.setRenderTarget(this.maskRT);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);

    camera.layers.set(0);
    scene.background = prevBg;
    scene.overrideMaterial = prevOverride;
    renderer.setClearColor(prevClearColor, prevClearAlpha);

    // Composite crisp outline over the main framebuffer
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = false;
    renderer.render(this.quadScene, this.quadCamera);
    renderer.autoClear = prevAutoClear;
  }

  dispose() {
    this.maskRT.dispose();
    this.maskMaterial.dispose();
    this.quadMaterial.dispose();
    this.quadMesh.geometry.dispose();
  }
}
