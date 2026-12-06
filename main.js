import * as THREE from 'three';
import { KTX2Loader } from './vendor/loaders/KTX2Loader.js';
import { createLoader, fetchWithProgress, trackVideo } from './loader.js';
import { initNavScramble } from './nav-scramble.js';
import { splitWords, decode } from './text-fx.js';

/* =====================================================================
   SETTINGS — the numbers you are most likely to tweak
   ===================================================================== */

// Text that appears while scrolling (Figma node 2366:122). `from` / `to` are scroll
// progress (0–1). `width` is the text box width in px at the 48px heading size; it
// decides where the heading wraps, and scales with the type on smaller screens.
const CAPTIONS = [
  { from: 0.00, to: 0.20, width: 640, text: "India's gig economy is booming" },
  { from: 0.26, to: 0.50, width: 830, text: 'Meet the riders who keep India moving' },
  { from: 0.56, to: 0.80, width: 700, text: 'But the engine behind it is broken' },
];

const HERO_SCROLL_VH = 110;     // scrolling it takes for the clouds to cover the hero

// Hero → clouds hand-over, as parts of that hero scroll (0 → 1):
const HERO_TRANSITION = {
  cloudRise: [0.0, 0.8],   // a wavy line of clouds rises from the bottom of the screen over the video
  heroFade: [0.3, 0.9],    // the video fades out (and pushes in a little) underneath
  skyFade: [0.4, 0.95],    // the sky and map fade in behind the clouds
  headerRise: [0.55, 1.0], // the first caption comes up from below
};
const SCROLL_LENGTH_VH = 368;   // how much "scrolling" the cloud fly-through takes
const LANDING_IN = 0.985;       // the 'gig economy' banner plays in once clouds have cleared (scroll progress)…
const LANDING_OUT = 0.98;       // …and leaves as soon as a scroll heads back up past this, before the clouds return
const MOBILE_SCROLL_FACTOR = 0.7;
const MOBILE_WIDTH = 768;

const FOV_DESKTOP = 30;
const FOV_MOBILE = 40;

const MAP_Z = -40;              // the map sits this far from the camera
const MAP_ZOOM_END = 1.45;      // how much the map grows as you descend
const MAP_OVERSCAN = 1.15;      // extra map around the edges so camera tilt never shows a gap
const HAZE_START = 0.42;        // blue haze over the map at the top, clears as you descend
const HAZE_COLOR = new THREE.Color(0x9fcdf2);
const SKY_COLOR = new THREE.Color(0xcfe6f8);

const SHADOW_BASE = 0.15;       // cloud shadow strength on the map while flying
const SHADOW_END = 0.5;         // …and once you have landed
const SHADOW_SPEED = 0.05;      // how fast the shadows slide sideways
const SHADOW_TILING = 2.4;

const TILT = 0.035;             // camera tilt (radians) from phone tilt

// Exploring the map once you have landed
const MAP_NAV = {
  landedAt: 0.985,      // scroll progress after which the map can be zoomed and dragged
  maxZoom: 4,           // how far in you can zoom (1 = the landed view)
  buttonStep: 1.6,      // zoom change per +/− click
  wheelSpeed: 0.01,     // pinch / ctrl+wheel sensitivity
  ease: 12,             // how quickly zoom and pan catch up (higher = snappier)
};

/* ---------- cloud atlas: where each cloud sits in the 2048 grid ---------- */
const ATLAS = 2048;
const rect = (x, y, w, h) => ({
  offset: [x / ATLAS, 1 - (y + h) / ATLAS],
  scale: [w / ATLAS, h / ATLAS],
  aspect: w / h,
});

const CLOUD_SPRITES = [
  rect(0, 0, 1019, 570),
  rect(1028, 0, 1020, 569),
  rect(0, 584, 973, 377),
  rect(928, 1076, 1120, 411),
  rect(0, 1487, 973, 515),
  rect(1053, 1497, 995, 505),
];
const SHADOW_SPRITE = { x: 1170, y: 581, w: 878, h: 483 };

/* ---------- cloud depth layers: far layers hold bigger clouds ---------- */
const LAYERS = [
  { z: -1.5, count: 1,  scaleMin: 1.5, scaleMax: 2.6 },
  { z: -3,   count: 3,  scaleMin: 2.2, scaleMax: 3.8 },
  { z: -5,   count: 5,  scaleMin: 2.8, scaleMax: 5 },
  { z: -7,   count: 8,  scaleMin: 3.6, scaleMax: 6.2 },
  { z: -9.5, count: 12, scaleMin: 4.4, scaleMax: 7.4 },
  { z: -12,  count: 24, scaleMin: 5.2, scaleMax: 8.6 },
  { z: -15,  count: 26, scaleMin: 6,   scaleMax: 9.8 },
  { z: -18,  count: 27, scaleMin: 7,   scaleMax: 11 },
  { z: -21,  count: 27, scaleMin: 8,   scaleMax: 12.5 },
  { z: -24,  count: 25, scaleMin: 9,   scaleMax: 14 },
  { z: -27.5, count: 22, scaleMin: 10, scaleMax: 15.5 },
  { z: -31,  count: 18, scaleMin: 11,  scaleMax: 17 },
  { z: -34,  count: 15, scaleMin: 12,  scaleMax: 18.5 },
  { z: -37,  count: 12, scaleMin: 13,  scaleMax: 20 },
  { z: -40,  count: 10, scaleMin: 14,  scaleMax: 21.5 },
  { z: -43,  count: 8,  scaleMin: 15,  scaleMax: 23 },
  { z: -46,  count: 6,  scaleMin: 16,  scaleMax: 24.5 },
];

const CLOUD = {
  spreadX: 0.55,        // how wide clouds spread, per unit of depth
  spreadY: 0.42,
  travel: 30,           // how far the clouds come toward you over the full scroll
  startPush: 6,         // everything starts this much further away
  wrapPad: 6,           // loop is (depth + this) wide on each side — always wider than the screen
  driftSpeed: 1.2,      // sideways drift, units per second
  driftBoost: 3,        // extra drift while scrolling fast
  velocityEase: 0.08,
  parallax: 0.08,       // far clouds drift slower
  edgeFade: 0.35,
  endFadeFrom: 0.9,     // all clouds fade out over the last 10% of the scroll
  nearFadeStart: -2,    // fade out just before hitting the camera
  nearFadeEnd: -0.3,
  farFadeStart: -62,    // fade in from far away
  farFadeEnd: -10,
  bobAmp: [0.2, 0.6],
  bobFreq: [0.25, 0.7],
};

/* =====================================================================
   HELPERS
   ===================================================================== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const smoothstep = (a, b, v) => smooth(clamp((v - a) / (b - a), 0, 1));
const rand = (a, b) => a + Math.random() * (b - a);
const isMobile = () => window.innerWidth <= MOBILE_WIDTH;

/* =====================================================================
   CLOUD LAYER
   A fixed set of flat cloud cards. Nothing is ever spawned or removed:
   sideways position is computed with modulo from one drift counter, so
   the sky can never empty out. Forward motion comes from scroll progress.
   ===================================================================== */
const CLOUD_VERT = /* glsl */ `
  attribute float aOpacity;
  varying float vOpacity;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vOpacity = aOpacity;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  precision mediump float;
  uniform sampler2D uTexture;
  uniform vec2 uTexOffset;
  uniform vec2 uTexScale;
  uniform float uFill;      // 0 → 1: how far the cloud wall has risen over the hero
  uniform vec2 uView;       // drawing-buffer size in pixels
  uniform float uWave;      // time, to keep the rising edge gently moving
  varying float vOpacity;
  varying vec2 vUv;
  void main() {
    // crop the big atlas down to this one cloud
    vec2 atlasUv = vUv * uTexScale + uTexOffset;
    vec4 c = texture2D(uTexture, atlasUv);   // premultiplied (see softenAtlas)

    // feather the card's own border so a hard rectangle edge can never show
    float border = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x)
                 * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float a = c.a * vOpacity * border;

    // over the hero: clouds only show below a soft, wavy line that rises with uFill
    if (uFill < 1.0) {
      vec2 sp = gl_FragCoord.xy / uView;          // 0,0 = bottom left
      float line = uFill * 1.5 - 0.25
                 + 0.05 * sin(sp.x * 8.0 + uWave * 0.6)
                 + 0.03 * sin(sp.x * 21.0 - uWave * 0.9);
      a *= smoothstep(line + 0.02, line - 0.25, sp.y);
    }

    // un-premultiply for the colour conversion, then premultiply again for blending
    gl_FragColor = vec4(c.rgb / max(c.a, 0.0001), a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;
  }
`;

/* ---------------------------------------------------------------------
   softenAtlas
   The KTX2 file has a single mip level, and compressed textures can't
   build mipmaps themselves. Without mipmaps, small far-away clouds
   sample only a few pixels each, which makes grainy, jagged edges.
   Fix: copy the atlas once into a normal GPU texture, premultiplying
   alpha on the way (stops dark/bright fringes around the soft edges),
   then build a full mipmap chain from it.
   --------------------------------------------------------------------- */
function softenAtlas(renderer, source) {
  const w = source.image?.width || source.mipmaps?.[0]?.width || 1024;
  const h = source.image?.height || source.mipmaps?.[0]?.height || 1024;

  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.UnsignedByteType,
    colorSpace: THREE.SRGBColorSpace,       // 8-bit sRGB storage: no banding in soft greys
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uTex: { value: source } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D uTex;
        varying vec2 vUv;
        void main(){
          vec4 c = texture2D(uTex, vUv);
          gl_FragColor = vec4(c.rgb * c.a, c.a);
        }`,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.Camera();

  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);

  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}

class CloudLayer {
  constructor(texture, sprites, fov, aspect) {
    this.group = new THREE.Group();
    this.tanHalfFov = Math.tan((fov * Math.PI) / 360);
    this.aspect = aspect;
    this.drift = 5 * CLOUD.driftSpeed;
    this.lastProgress = 0;
    this.velocity = 0;
    this.time = 0;

    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.clouds = [];
    const perSprite = sprites.map(() => []);

    for (const layer of LAYERS) {
      for (let i = 0; i < layer.count; i++) {
        const spriteIdx = Math.floor(Math.random() * sprites.length);
        const z = layer.z + (Math.random() - 0.5) * 2;
        const depth = Math.abs(z);
        const size = rand(layer.scaleMin, layer.scaleMax);
        this.clouds.push({
          baseX: (Math.random() * 2 - 1) * CLOUD.spreadX * depth,
          baseY: (Math.random() * 2 - 1) * CLOUD.spreadY * depth,
          baseZ: z,
          scaleX: size,
          scaleY: size / sprites[spriteIdx].aspect,
          rotZ: (Math.random() - 0.5) * 0.5,
          bobPhase: Math.random() * Math.PI * 2,
          bobFreq: rand(...CLOUD.bobFreq),
          bobAmp: rand(...CLOUD.bobAmp),
          wrapHalf: depth + CLOUD.wrapPad,
          parallax: 1 / (depth * CLOUD.parallax + 1),
          spriteIdx,
          instanceIdx: -1,
        });
        perSprite[spriteIdx].push(this.clouds.length - 1);
      }
    }

    // one instanced mesh per cloud picture — 6 draw calls for ~250 clouds
    this.meshes = [];
    // shared by every cloud material (see the hero hand-over in frame())
    this.fillUniforms = {
      uFill: { value: 1 },
      uView: { value: new THREE.Vector2(1, 1) },
      uWave: { value: 0 },
    };

    sprites.forEach((sprite, s) => {
      const ids = perSprite[s];
      if (!ids.length) { this.meshes.push(null); return; }

      const geo = new THREE.InstancedBufferGeometry();
      geo.index = this.geometry.index;
      geo.attributes.position = this.geometry.attributes.position;
      geo.attributes.uv = this.geometry.attributes.uv;
      const opacity = new THREE.InstancedBufferAttribute(new Float32Array(ids.length).fill(1), 1);
      opacity.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aOpacity', opacity);

      const material = new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        uniforms: {
          uTexture: { value: texture },
          uTexOffset: { value: new THREE.Vector2(...sprite.offset) },
          uTexScale: { value: new THREE.Vector2(...sprite.scale) },
          ...this.fillUniforms,
        },
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.InstancedMesh(geo, material, ids.length);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.renderOrder = 10;
      ids.forEach((cloudIdx, i) => { this.clouds[cloudIdx].instanceIdx = i; });
      this.group.add(mesh);
      this.meshes.push({ mesh, opacity });
    });

    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._scale = new THREE.Vector3();
    this._mat = new THREE.Matrix4();
    this._euler = new THREE.Euler();
  }

  resize(fov, aspect) {
    this.tanHalfFov = Math.tan((fov * Math.PI) / 360);
    this.aspect = aspect;
  }

  update(dt, progress) {
    const p = clamp(progress, 0, 1);

    // scrolling fast makes the clouds drift faster for a moment
    const rawVelocity = dt > 0 ? (p - this.lastProgress) / dt : 0;
    this.lastProgress = p;
    this.velocity = lerp(this.velocity, rawVelocity, CLOUD.velocityEase);
    this.drift += (CLOUD.driftSpeed + this.velocity * CLOUD.driftBoost) * dt;
    this.time += dt;
    this.fillUniforms.uWave.value = this.time;

    const forward = smooth(p) * CLOUD.travel;
    const endFade = p > CLOUD.endFadeFrom ? 1 - (p - CLOUD.endFadeFrom) / (1 - CLOUD.endFadeFrom) : 1;
    const endFade2 = endFade * endFade;

    for (const c of this.clouds) {
      const bob = c.bobAmp * Math.sin(this.time * c.bobFreq + c.bobPhase);
      const z = c.baseZ - CLOUD.startPush + forward + bob;

      // sideways: wrap with modulo so the cloud loops forever, off screen
      const range = c.wrapHalf * 2;
      const x = ((((c.baseX + this.drift * c.parallax + c.wrapHalf) % range) + range) % range) - c.wrapHalf;
      const y = c.baseY;

      // fade in from far away, fade out just before the camera
      let depthFade;
      if (z >= CLOUD.nearFadeEnd) depthFade = 0;
      else if (z >= CLOUD.nearFadeStart) depthFade = (CLOUD.nearFadeEnd - z) / (CLOUD.nearFadeEnd - CLOUD.nearFadeStart);
      else if (z <= CLOUD.farFadeStart) depthFade = 0;
      else if (z <= CLOUD.farFadeEnd) depthFade = (z - CLOUD.farFadeStart) / (CLOUD.farFadeEnd - CLOUD.farFadeStart);
      else depthFade = 1;

      // fade near the screen edges so the wrap is never seen
      const halfH = this.tanHalfFov * Math.max(0.5, Math.abs(z));
      const halfW = halfH * this.aspect;
      const padW = halfW * CLOUD.edgeFade;
      const padH = halfH * CLOUD.edgeFade;
      const edge =
        clamp((halfW + padW - Math.abs(x)) / padW, 0, 1) *
        clamp((halfH + padH - Math.abs(y)) / padH, 0, 1);

      this._pos.set(x, y, z);
      this._euler.set(0, 0, c.rotZ);
      this._quat.setFromEuler(this._euler);
      this._scale.set(c.scaleX, c.scaleY, 1);
      this._mat.compose(this._pos, this._quat, this._scale);

      const g = this.meshes[c.spriteIdx];
      g.mesh.setMatrixAt(c.instanceIdx, this._mat);
      g.opacity.array[c.instanceIdx] = edge * depthFade * endFade2;
    }

    for (const g of this.meshes) {
      if (!g) continue;
      g.mesh.instanceMatrix.needsUpdate = true;
      g.opacity.needsUpdate = true;
    }
  }
}

/* =====================================================================
   MAP (your city image) with drifting cloud shadows and a blue haze
   ===================================================================== */
const MAP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MAP_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform sampler2D uShadowMap;
  uniform vec2 uShadowOffset;
  uniform vec2 uShadowTiling;
  uniform vec2 uShadowAtlasOffset;
  uniform vec2 uShadowAtlasScale;
  uniform float uShadowStrength;
  uniform float uHaze;
  uniform vec3 uHazeColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec4 m = texture2D(uMap, vUv);

    // repeat the blurry shadow tile from the atlas across the whole map
    vec2 tiled = fract(vUv * uShadowTiling + uShadowOffset);
    vec3 cloudRgb = texture2D(uShadowMap, tiled * uShadowAtlasScale + uShadowAtlasOffset).rgb;
    // the texture is read in linear light; go back to display values so white stays white
    float density = 1.0 - dot(pow(cloudRgb, vec3(1.0 / 2.2)), vec3(0.299, 0.587, 0.114));
    density = smoothstep(0.04, 1.0, density);
    m.rgb *= 1.0 - density * uShadowStrength;

    m.rgb = mix(m.rgb, uHazeColor, uHaze);
    gl_FragColor = vec4(m.rgb, uOpacity);
    #include <colorspace_fragment>
  }
`;

class CityMap {
  constructor(mapTexture, cloudsTexture) {
    this.aspect = mapTexture.image.width / mapTexture.image.height;
    const texel = 0.5 / (cloudsTexture.image?.width || 1024);
    const s = SHADOW_SPRITE;
    const tileAspect = s.w / s.h;

    this.uniforms = {
      uMap: { value: mapTexture },
      uShadowMap: { value: cloudsTexture },
      uShadowOffset: { value: new THREE.Vector2(0, 0) },
      // keep the shadow tile's own proportions on the wide map
      uShadowTiling: { value: new THREE.Vector2(SHADOW_TILING, (SHADOW_TILING * tileAspect) / this.aspect) },
      uShadowAtlasOffset: { value: new THREE.Vector2(s.x / ATLAS + texel, 1 - (s.y + s.h) / ATLAS + texel) },
      uShadowAtlasScale: { value: new THREE.Vector2(s.w / ATLAS - 2 * texel, s.h / ATLAS - 2 * texel) },
      uShadowStrength: { value: 0 },
      uHaze: { value: HAZE_START },
      uHazeColor: { value: HAZE_COLOR },
      uOpacity: { value: 0 },
    };

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: MAP_VERT,
        fragmentShader: MAP_FRAG,
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.mesh.renderOrder = 0;

    this.group = new THREE.Group();
    this.group.position.set(0, 0, MAP_Z);
    this.group.add(this.mesh);
    this.reveal = 0;
    this.fade = 1;      // set by the hero hand-over: the map fades in as the clouds cover the hero

    // user zoom / pan on top of the scroll-driven zoom
    this.zoom = 1;
    this.zoomTarget = 1;
    this.pan = new THREE.Vector2();
    this.panTarget = new THREE.Vector2();
    this.baseScale = 1;
  }

  // size the plane so the image always covers the screen
  resize(camera) {
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * Math.abs(MAP_Z);
    const halfW = halfH * camera.aspect;
    this.halfW = halfW;
    this.halfH = halfH;
    // the nav bar covers the top of the screen: when exploring, the map only needs
    // to fill the area below it (so fully zoomed out, its top edge meets the nav)
    const navPx = document.querySelector('.nav')?.offsetHeight || 0;
    const navWorld = navPx * ((halfH * 2) / window.innerHeight);
    this.viewHalfH = halfH - navWorld / 2;
    this.viewCenterY = -navWorld / 2;
    let w, h;
    if (this.aspect > camera.aspect) { h = halfH * 2; w = h * this.aspect; }
    else { w = halfW * 2; h = w / this.aspect; }
    this.mesh.scale.set(w * MAP_OVERSCAN, h * MAP_OVERSCAN, 1);
    this.clampPan();
  }

  // furthest zoom-out: the whole height of the image fits the screen
  // (or the whole width, on screens wider than the image)
  get minZoom() {
    const fitX = this.halfW / ((this.mesh.scale.x / 2) * this.baseScale);
    const fitY = this.viewHalfH / ((this.mesh.scale.y / 2) * this.baseScale);
    return Math.min(1, Math.max(fitX, fitY));
  }

  // the mouse tilt fades out as you zoom out, so the image edge never peeks in
  tiltFactor(zoom = this.zoom) {
    const min = this.minZoom;
    return min >= 1 ? 1 : clamp((zoom - min) / (1 - min), 0, 1);
  }

  // keep the map edge from ever coming into view
  clampPan() {
    const s = this.baseScale * this.zoomTarget;
    const margin = Math.abs(MAP_Z) * TILT * 1.2 * this.tiltFactor(this.zoomTarget);   // room for the mouse tilt
    const maxX = Math.max(0, (this.mesh.scale.x / 2) * s - this.halfW - margin);
    const maxY = Math.max(0, (this.mesh.scale.y / 2) * s - this.viewHalfH - margin);
    const cy = this.viewCenterY;
    this.panTarget.x = clamp(this.panTarget.x, -maxX, maxX);
    this.panTarget.y = clamp(this.panTarget.y, cy - maxY, cy + maxY);
  }

  // zoom toward a point on screen (ndc: -1…1), keeping that point under the cursor
  zoomAt(newZoom, ndcX = 0, ndcY = 0) {
    newZoom = clamp(newZoom, this.minZoom, MAP_NAV.maxZoom);
    const ratio = newZoom / this.zoomTarget;
    const wx = ndcX * this.halfW;
    const wy = ndcY * this.halfH;
    this.panTarget.x = wx - (wx - this.panTarget.x) * ratio;
    this.panTarget.y = wy - (wy - this.panTarget.y) * ratio;
    this.zoomTarget = newZoom;
    this.clampPan();
  }

  // drag by a number of screen pixels
  panBy(dxPx, dyPx) {
    const perPx = (this.halfH * 2) / window.innerHeight;
    this.panTarget.x += dxPx * perPx;
    this.panTarget.y -= dyPx * perPx;
    this.clampPan();
    this.pan.copy(this.panTarget);                       // follow the finger exactly
  }

  resetView() {
    this.zoomTarget = 1;
    this.panTarget.set(0, 0);
  }

  update(dt, progress) {
    const e = smooth(clamp(progress, 0, 1));
    this.baseScale = lerp(1, MAP_ZOOM_END, e);

    const k = 1 - Math.exp(-MAP_NAV.ease * dt);
    this.zoom = lerp(this.zoom, this.zoomTarget, k);
    this.pan.lerp(this.panTarget, k);
    this.group.scale.setScalar(this.baseScale * this.zoom);
    this.group.position.set(this.pan.x, this.pan.y, MAP_Z);

    this.reveal = Math.min(1, this.reveal + dt / 3.5);          // slow fade-in on load
    this.uniforms.uOpacity.value = smooth(this.reveal) * this.fade;
    this.uniforms.uHaze.value = HAZE_START * (1 - e);
    this.uniforms.uShadowStrength.value = lerp(SHADOW_BASE, SHADOW_END, smoothstep(0.8, 1, progress));

    const o = this.uniforms.uShadowOffset.value;
    o.x = (o.x - dt * SHADOW_SPEED + 1) % 1;
  }
}

/* =====================================================================
   FAKE SCROLL
   The page never scrolls. Wheel, touch and keys push a target number,
   and the real position eases toward it every frame.
   ===================================================================== */
class ScrollManager {
  constructor() {
    this.pos = 0;
    this.target = 0;
    this.progress = 0;
    this.smoothSpeed = -Math.log(1 - 0.075) * 60;   // same feel at 60Hz and 120Hz
    this.intercept = null;                           // MapNav: takes wheel / touch input on the landed map
    this.resize();

    window.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.intercept?.wheel(e)) return;
      let d = e.deltaY;
      if (e.deltaMode === 1) d *= 33;                 // lines → pixels
      else if (e.deltaMode === 2) d *= window.innerHeight;
      this.add(clamp(d * 1.2, -500, 500));            // cap hard flicks
    }, { passive: false });

    let lastY = null;
    window.addEventListener('touchstart', (e) => { lastY = e.touches[0].clientY; }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const y = e.touches[0].clientY;
      if (this.intercept?.touchmove(e)) { lastY = y; return; }
      if (lastY !== null) this.add(clamp((lastY - y) * 2.6, -500, 500));   // fingers move less than wheels
      lastY = y;
    }, { passive: false });
    window.addEventListener('touchend', () => { lastY = null; }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (this.intercept?.keydown(e)) return;
      const step = window.innerHeight * 0.35;
      if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); this.add(step); }
      else if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); this.add(-step); }
      else if (e.key === 'Home') this.target = 0;
      else if (e.key === 'End') this.target = this.total;
    });
  }

  add(delta) {
    if (document.documentElement.classList.contains('is-loading')) return;   // no scrolling under the loader
    this.target = clamp(this.target + delta, 0, this.total);
  }

  // Two stages, like the original site: the hero first, then the clouds.
  resize() {
    // a hidden or minimised tab can report a ~0 height; ignore it so the position isn't lost
    if (window.innerHeight < 50 && this.total) return;
    const keep = this.total ? this.target / this.total : 0;
    const keepPos = this.total ? this.pos / this.total : 0;
    const unit = (window.innerHeight / 100) * (isMobile() ? MOBILE_SCROLL_FACTOR : 1);
    this.heroLength = HERO_SCROLL_VH * unit;
    this.cloudLength = SCROLL_LENGTH_VH * unit;
    this.total = this.heroLength + this.cloudLength;
    this.target = keep * this.total;
    this.pos = keepPos * this.total;
    this._split();
  }

  // jump straight to a point in the cloud stage (0–1)
  jump(cloudProgress) {
    this.target = this.pos = this.heroLength + clamp(cloudProgress, 0, 1) * this.cloudLength;
    this._split();
  }

  _split() {
    this.heroProgress = clamp(this.pos / this.heroLength, 0, 1);
    this.progress = clamp((this.pos - this.heroLength) / this.cloudLength, 0, 1);
    // where the scroll is heading: changes the instant you scroll, before the smoothed position catches up
    this.targetProgress = clamp((this.target - this.heroLength) / this.cloudLength, 0, 1);
    this.overall = this.pos / this.total;
  }

  update(dt) {
    const k = 1 - Math.exp(-this.smoothSpeed * dt);
    this.pos = lerp(this.pos, this.target, k);
    if (Math.abs(this.pos - this.target) < 0.5) this.pos = this.target;
    this._split();
  }
}

/* =====================================================================
   CAMERA RIG — slight tilt from the phone's gyro (the mouse no longer moves it)
   ===================================================================== */
class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.inputX = 0;
    this.inputY = 0;
    this.x = 0;
    this.y = 0;
    this.strength = 1;     // the map turns this down when zoomed all the way out

    // (no mouse tilt: the clouds and map stay still under the cursor)

    // Android gives tilt data straight away; iOS needs a permission tap first.
    let betaRef = null, gammaRef = null;
    const onTilt = (e) => {
      if (e.beta === null || e.gamma === null) return;
      if (betaRef === null) { betaRef = e.beta; gammaRef = e.gamma; }
      this.inputX = clamp((e.gamma - gammaRef) / 25, -1, 1);
      this.inputY = clamp((e.beta - betaRef) / 25, -1, 1);
      betaRef += (e.beta - betaRef) * 0.01;      // slowly re-centre on how the phone is held
      gammaRef += (e.gamma - gammaRef) * 0.01;
    };
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      window.addEventListener('touchend', () => {
        DOE.requestPermission().then((r) => {
          if (r === 'granted') window.addEventListener('deviceorientation', onTilt);
        }).catch(() => {});
      }, { once: true });
    } else if (DOE) {
      window.addEventListener('deviceorientation', onTilt);
    }
  }

  update(dt) {
    const k = 1 - Math.exp(-3 * dt);
    this.x = lerp(this.x, this.inputX, k);
    this.y = lerp(this.y, this.inputY, k);
    const tilt = TILT * this.strength;
    this.camera.rotation.set(-this.y * tilt, -this.x * tilt, 0);
  }
}

/* =====================================================================
   CAPTIONS + small UI
   ===================================================================== */
class Captions {
  constructor(root, items) {
    this.items = items.map((item) => {
      const el = document.createElement('p');
      el.className = 'caption';
      el.textContent = item.text;
      if (item.width) el.style.setProperty('--caption-w', (item.width / 48).toFixed(3) + 'em');   // widths are given at 48px
      if (item.sub) {
        const sub = document.createElement('small');
        sub.textContent = item.sub;
        el.appendChild(sub);
      }
      root.appendChild(el);
      return { ...item, el };
    });
  }

  update(progress) {
    for (const c of this.items) {
      const span = c.to - c.from;
      const t = (progress - c.from) / span;          // 0 → 1 across the caption's life
      const fade = 0.22;
      let o = 0;
      if (t >= 0 && t <= 1) o = Math.min(1, t / fade, (1 - t) / fade);
      if (c.from <= 0 && t >= 0 && t < fade) o = 1;  // the first caption is visible from the start
      // text grows slightly as if it were flying past with the clouds
      const s = lerp(0.9, 1.14, clamp(t, 0, 1));
      c.el.style.opacity = smooth(clamp(o, 0, 1)).toFixed(3);
      c.el.style.transform = `scale(${s.toFixed(4)})`;
    }
  }
}

/* =====================================================================
   MAP NAVIGATION — zoom and drag the map once you have landed
   - mouse: drag to pan, double-click to zoom in, +/− buttons
   - trackpad: pinch to zoom; two-finger swipe pans while zoomed in
   - mouse wheel: pans while zoomed in; at the landed view it scrolls the page as before
   - touch: pinch to zoom, one finger pans while zoomed in
   - keys: + / − / 0, arrows pan while zoomed in
   ===================================================================== */
class MapNav {
  constructor(map, scroll, canvas, controls) {
    this.map = map;
    this.scroll = scroll;
    this.canvas = canvas;
    this.controls = controls;
    this.landed = false;
    this.drag = null;
    this.pinch = null;
    this.lastTouch = null;
    scroll.intercept = this;

    this.btnIn = controls.querySelector('[data-zoom="in"]');
    this.btnOut = controls.querySelector('[data-zoom="out"]');
    this.btnReset = controls.querySelector('[data-zoom="reset"]');
    this.btnIn.addEventListener('click', () => map.zoomAt(map.zoomTarget * MAP_NAV.buttonStep));
    this.btnOut.addEventListener('click', () => map.zoomAt(map.zoomTarget / MAP_NAV.buttonStep));
    this.btnReset.addEventListener('click', () => map.resetView());

    // mouse / pen drag
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.landed || e.pointerType === 'touch' || e.button !== 0) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      document.body.classList.add('is-dragging-map');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      map.panBy(e.clientX - this.drag.x, e.clientY - this.drag.y);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    const endDrag = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag = null;
      document.body.classList.remove('is-dragging-map');
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('dblclick', (e) => {
      if (!this.landed) return;
      const [x, y] = this.ndc(e.clientX, e.clientY);
      map.zoomAt(map.zoomTarget * 2, x, y);
    });

    // touch: remember where fingers start so pinches and pans don't jump
    const resetTouch = (e) => {
      this.lastTouch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      this.pinch = e.touches.length >= 2 ? this.pinchInfo(e.touches) : null;
      if (this.pinch) this.pinch.startZoom = map.zoomTarget;
    };
    window.addEventListener('touchstart', resetTouch, { passive: true });
    window.addEventListener('touchend', resetTouch, { passive: true });
  }

  ndc(clientX, clientY) {
    return [(clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2];
  }

  pinchInfo(touches) {
    const [a, b] = touches;
    return {
      dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
    };
  }

  get zoomedIn() { return this.map.zoomTarget > 1.01; }

  // return true when the map used the input (so the page doesn't scroll)
  wheel(e) {
    if (!this.landed) return false;
    let dx = e.deltaX, dy = e.deltaY;
    if (e.deltaMode === 1) { dx *= 33; dy *= 33; }
    if (e.ctrlKey || e.metaKey) {                        // trackpad pinch arrives as ctrl+wheel
      const [x, y] = this.ndc(e.clientX, e.clientY);
      this.map.zoomAt(this.map.zoomTarget * Math.exp(-dy * MAP_NAV.wheelSpeed), x, y);
      return true;
    }
    if (this.zoomedIn) {
      this.map.panBy(-dx, -dy);
      return true;
    }
    return false;
  }

  touchmove(e) {
    if (!this.landed) return false;
    if (e.touches.length >= 2) {
      const now = this.pinchInfo(e.touches);
      if (!this.pinch) { this.pinch = { ...now, startZoom: this.map.zoomTarget }; return true; }
      this.map.panBy(now.x - this.pinch.x, now.y - this.pinch.y);
      const [x, y] = this.ndc(now.x, now.y);
      this.map.zoomAt(this.pinch.startZoom * (now.dist / this.pinch.dist), x, y);
      this.pinch.x = now.x;
      this.pinch.y = now.y;
      return true;
    }
    if (this.zoomedIn) {
      const t = e.touches[0];
      if (this.lastTouch) this.map.panBy(t.clientX - this.lastTouch.x, t.clientY - this.lastTouch.y);
      this.lastTouch = { x: t.clientX, y: t.clientY };
      return true;
    }
    return false;
  }

  keydown(e) {
    if (!this.landed || e.target.closest?.('input, textarea')) return false;
    const m = this.map;
    if (e.key === '+' || e.key === '=') m.zoomAt(m.zoomTarget * MAP_NAV.buttonStep);
    else if (e.key === '-' || e.key === '_') m.zoomAt(m.zoomTarget / MAP_NAV.buttonStep);
    else if (e.key === '0') m.resetView();
    else if (this.zoomedIn && e.key.startsWith('Arrow')) {
      const step = 120;
      const d = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      m.panTarget.x += d[0] * (m.halfH * 2) / window.innerHeight;
      m.panTarget.y -= d[1] * (m.halfH * 2) / window.innerHeight;
      m.clampPan();
    } else return false;
    e.preventDefault();
    return true;
  }

  update(progress) {
    const landed = progress >= MAP_NAV.landedAt;
    if (landed !== this.landed) {
      this.landed = landed;
      this.controls.classList.toggle('is-visible', landed);
      this.controls.inert = !landed;
      document.body.classList.toggle('map-explore', landed);
      if (!landed) {
        this.drag = null;
        document.body.classList.remove('is-dragging-map');
      }
    }
    // heading back up into the clouds: ease the map back to its normal view
    if (!landed) this.map.resetView();

    const z = this.map.zoomTarget;
    this.btnIn.disabled = z >= MAP_NAV.maxZoom - 0.001;
    this.btnOut.disabled = z <= this.map.minZoom + 0.001;
    this.btnReset.disabled = Math.abs(z - 1) < 0.001 && this.map.panTarget.lengthSq() < 0.0001;
  }
}

/* =====================================================================
   BOOT
   ===================================================================== */
const canvas = document.getElementById('scene');
const loader = createLoader(document.getElementById('loader'));
const hintEl = document.getElementById('hint');
const progressEl = document.querySelector('#progress b');
const landingEl = document.getElementById('landing');
let landed = false;

/* ---------- hero: slides up with a little depth between its layers ---------- */
const hero = {
  root: document.getElementById('hero'),
  content: document.querySelector('.hero__content'),
  video: document.querySelector('.hero__video'),
  last: -1,
};

// Play only while the hero is on screen, so the clouds get the full GPU.
// People who ask their device for less motion see the still first frame.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function syncHeroVideo() {
  const shouldPlay = hero.last < 1 && !reduceMotion.matches;
  if (shouldPlay) hero.video.play().catch(() => {});   // blocked autoplay: the still frame stays
  else hero.video.pause();
}
reduceMotion.addEventListener('change', syncHeroVideo);
syncHeroVideo();

// The loader's white bar fills as these download. Weights are rough file sizes in bytes.
const loadJobs = {
  clouds: loader.track(85e3),
  map: loader.track(3.3e6),
  video: loader.track(5.1e6),
  fonts: loader.track(2e5),
  scene: loader.track(4e5),      // building the scene after the downloads
};
trackVideo(hero.video, loadJobs.video);
document.fonts.ready.then(() => loadJobs.fonts.done());

// start the video from its first frame as the loader opens onto it
document.documentElement.addEventListener('transitionstart', function restart(e) {
  if (!e.target.classList?.contains('loader__panel')) return;
  document.documentElement.removeEventListener('transitionstart', restart);
  if (!reduceMotion.matches) { hero.video.currentTime = 0; syncHeroVideo(); }
});

function updateHero(t) {
  if (Math.abs(t - hero.last) < 0.0001) return;
  const wasGone = hero.last >= 1;
  hero.last = t;
  if (wasGone !== (t >= 1)) syncHeroVideo();
  // The hero stays put: the clouds (drawn in front of it) rise over it while it
  // fades out and pushes in slightly, as if you were flying up into them.
  const [f0, f1] = HERO_TRANSITION.heroFade;
  hero.root.style.opacity = (1 - smoothstep(f0, f1, t)).toFixed(3);
  hero.root.style.transform = `scale(${(1 + 0.06 * smooth(t)).toFixed(4)})`;
  hero.content.style.opacity = (1 - clamp(t / 0.35, 0, 1)).toFixed(3);
  hero.root.style.visibility = t >= 1 ? 'hidden' : 'visible';
}

/* ---------- nav: hides while you scroll down, comes back when you want it ---------- */
// Shows again on: scrolling up, the mouse near the top of the window, or tabbing into it.
// Always shown at the very top of the page.
const NAV_REVEAL_ZONE = 90;   // px from the top of the window where the mouse brings the nav back
const nav = {
  el: document.querySelector('.nav'),
  hidden: false,
  lastTarget: 0,
  pointerNear: false,
};
function setNavHidden(hidden) {
  if (hidden === nav.hidden) return;
  nav.hidden = hidden;
  nav.el.classList.toggle('is-hidden', hidden);
  document.documentElement.classList.toggle('nav-hidden', hidden);
}
window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  nav.pointerNear = e.clientY < NAV_REVEAL_ZONE || nav.el.matches(':hover');
  if (nav.pointerNear) setNavHidden(false);
});
document.documentElement.addEventListener('pointerleave', () => { nav.pointerNear = false; });

function updateNav() {
  const moved = scroll.target - nav.lastTarget;   // scroll input, not the smoothed position
  nav.lastTarget = scroll.target;
  // keyboard users tabbing into the menu (not mouse clicks, which leave focus behind)
  const tabbedIn = !!nav.el.querySelector(':focus-visible');
  // stays during the hero (it sits right under the nav), hides once you are in the clouds
  if (scroll.heroProgress < 1 || moved < -1 || tabbedIn) return setNavHidden(false);
  if (moved > 1 && !nav.pointerNear) setNavHidden(true);
}

initNavScramble();   // nav words scramble on hover (nav-scramble.js)

/* ---------- hero key numbers: play in once the loader opens ----------
   Labels ("Battery Swapping in"…) scramble in from orange symbols, and the values
   ("50 secs"…) rise word by word just behind them. Quick: done in under a second. */
const STATS_DELAY = 550;   // ms after the loader starts opening (the panels are mostly apart by then)
const statsEl = document.querySelector('.hero__stats');
const statLabels = [...document.querySelectorAll('.hero__stat-label')];
document.querySelectorAll('.hero__stat-value').forEach((v) => splitWords(v));
loader.opening.then(() => {
  const go = () => {
    statsEl.classList.add('is-in');
    if (!reduceMotion.matches) statLabels.forEach((l) => decode(l, { duration: 600 }));
  };
  if (reduceMotion.matches) go(); else setTimeout(go, STATS_DELAY);
});

// menu: show the orange brackets on the item that was clicked
document.querySelectorAll('.nav__item').forEach((item, i, all) => {
  item.addEventListener('click', (ev) => {
    if (!item.getAttribute('href').startsWith('#')) return;   // another page: just go there
    ev.preventDefault();
    all.forEach((other) => { other.classList.remove('is-active'); other.removeAttribute('aria-current'); });
    item.classList.add('is-active');
    item.setAttribute('aria-current', 'page');
  });
});

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(SKY_COLOR, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  isMobile() ? FOV_MOBILE : FOV_DESKTOP,
  window.innerWidth / window.innerHeight,
  0.1,
  200,
);
camera.position.set(0, 0, 0);

const scroll = new ScrollManager();
const rig = new CameraRig(camera);
const captions = new Captions(document.getElementById('captions'), CAPTIONS);
const captionsEl = document.getElementById('captions');
const viewSize = new THREE.Vector2();

// Hero → clouds hand-over, driven by the hero scroll (t: 0 → 1). See HERO_TRANSITION.
let lastHandover = -1;
function updateHandover(t) {
  const T = HERO_TRANSITION;
  clouds.fillUniforms.uFill.value = smoothstep(T.cloudRise[0], T.cloudRise[1], t);
  clouds.fillUniforms.uView.value.copy(renderer.getDrawingBufferSize(viewSize));
  if (Math.abs(t - lastHandover) < 0.0001) return;
  lastHandover = t;

  const sky = smoothstep(T.skyFade[0], T.skyFade[1], t);
  renderer.setClearColor(SKY_COLOR, sky);
  cityMap.fade = sky;

  // the next section's header comes up from below
  const h = smoothstep(T.headerRise[0], T.headerRise[1], t);
  captionsEl.style.opacity = h.toFixed(3);
  captionsEl.style.transform = h >= 1 ? '' : `translate3d(0, ${((1 - h) * 32).toFixed(2)}vh, 0)`;
}

let clouds = null;
let cityMap = null;
let mapNav = null;

function loadTextures() {
  const ktx2 = new KTX2Loader().setTranscoderPath('./vendor/basis/').detectSupport(renderer);
  const cloudsFile = './assets/clouds.ktx2';
  const progress = (job) => (e) => { if (e.total) job.progress(e.loaded / e.total); };
  const mapBlob = fetchWithProgress('./assets/map.webp', (f) => loadJobs.map.progress(f));
  return Promise.all([
    ktx2.loadAsync(cloudsFile, progress(loadJobs.clouds)).finally(() => loadJobs.clouds.done()),
    mapBlob.then(async (blob) => {
      const url = URL.createObjectURL(blob);
      try { return await new THREE.TextureLoader().loadAsync(url); }
      finally { URL.revokeObjectURL(url); loadJobs.map.done(); }
    }),
  ]).then(([cloudsTex, mapTex]) => {
    ktx2.dispose();
    cloudsTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return { cloudsTex, mapTex };
  });
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.fov = isMobile() ? FOV_MOBILE : FOV_DESKTOP;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  scroll.resize();
  if (clouds) clouds.resize(camera.fov, camera.aspect);
  if (cityMap) cityMap.resize(camera);
}
window.addEventListener('resize', resize);

let last = performance.now();
let sceneDrawn = false;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  scroll.update(dt);
  const p = scroll.progress;

  rig.strength = cityMap.tiltFactor();
  rig.update(dt);
  mapNav.update(p);
  cityMap.update(dt, p);
  clouds.update(dt, p);
  captions.update(p);
  updateHandover(scroll.heroProgress);

  updateHero(scroll.heroProgress);
  // Map fully in view: show the banner. It leaves on the scroll input itself, not the smoothed
  // position, so it is gone before the clouds drift back in (they're drawn in the 3D canvas, under the banner).
  if (landed ? scroll.targetProgress < LANDING_OUT : p >= LANDING_IN && scroll.targetProgress >= LANDING_IN) {
    landed = !landed;
    landingEl.classList.toggle('is-landed', landed);
  }
  updateNav();
  hintEl.style.opacity = scroll.heroProgress < 1 || p > 0.02 ? 0 : 1;
  progressEl.style.transform = `scaleY(${scroll.overall.toFixed(4)})`;

  // While the hero fully covers the scene, don't draw clouds nobody can see.
  // The first frame is still drawn, so there's no hitch when scrolling starts.
  if (scroll.heroProgress > 0 || !sceneDrawn) {
    renderer.render(scene, camera);
    sceneDrawn = true;
  }
  requestAnimationFrame(frame);
}

loadTextures()
  .then(({ cloudsTex, mapTex }) => {
    cityMap = new CityMap(mapTex, cloudsTex);
    cityMap.resize(camera);
    scene.add(cityMap.group);
    mapNav = new MapNav(cityMap, scroll, canvas, document.getElementById('map-controls'));

    // flying clouds use a smoothed, mipmapped copy; map shadows keep the original
    clouds = new CloudLayer(softenAtlas(renderer, cloudsTex), CLOUD_SPRITES, camera.fov, camera.aspect);
    scene.add(clouds.group);

    // handy for checking a spot: open the page with ?p=0.5 to start halfway
    const startAt = parseFloat(new URLSearchParams(location.search).get('p'));
    if (!Number.isNaN(startAt)) scroll.jump(startAt);

    last = performance.now();
    requestAnimationFrame(frame);     // draw the scene now, so it's ready under the loader
    loadJobs.scene.done();          // the bar can now reach 100% and open
  })
  .catch((err) => {
    console.error(err);
    loader.fail(
      location.protocol === 'file:'
        ? 'This page needs a local server. Run "node serve.mjs" in this folder, then open http://localhost:5173'
        : 'Could not load the scene. Check the browser console for details.',
    );
  });
