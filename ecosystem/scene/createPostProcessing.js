import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const CinemaFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.06 },
    uTemperature: { value: 0.03 },
    uTint: { value: -0.01 },
    uShadows: { value: -0.025 },
    uHighlights: { value: 0.02 },
    uVignette: { value: 0.16 },
    uGrainIntensity: { value: 0.01 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uTemperature;
    uniform float uTint;
    uniform float uShadows;
    uniform float uHighlights;
    uniform float uVignette;
    uniform float uGrainIntensity;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      // Preserve true transparent alpha pixels when Transparent BG mode is active
      if (texel.a <= 0.004) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
      }
      vec3 col = texel.rgb;

      // White balance: warm/cool temperature & green/magenta tint
      col.r *= 1.0 + uTemperature * 0.22 + uTint * 0.08;
      col.g *= 1.0 - uTint * 0.14;
      col.b *= 1.0 - uTemperature * 0.22 + uTint * 0.08;

      // Filmic shadows & highlights sculpting (subtle split-tone studio grade)
      float luma0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.48, luma0);
      float highMask = smoothstep(0.52, 1.0, luma0);
      // Cool-tinted shadow depth + warm highlight rolloff
      col += vec3(uShadows * 0.92, uShadows * 0.96, uShadows * 1.05) * shadowMask;
      col += vec3(uHighlights * 1.04, uHighlights * 1.0, uHighlights * 0.94) * highMask;

      // Photographic contrast curve
      col = (col - 0.5) * uContrast + 0.5;

      // Vibrance / saturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Subtle optical lens vignette
      vec2 centered = (vUv - 0.5) * vec2(1.45, 1.0);
      float vig = 1.0 - dot(centered, centered) * uVignette;
      col *= clamp(vig, 0.55, 1.0);

      // Micro film grain (breaks sterile digital banding on white studio gradients)
      float n = rand(vUv * vec2(1440.0, 900.0) + fract(uTime * 17.3)) - 0.5;
      col += n * uGrainIntensity;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

export function createPostProcessing(renderer, scene, camera, width, height, dpr) {
  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(width * dpr)),
    Math.max(1, Math.floor(height * dpr)),
    {
      type: THREE.HalfFloatType,
      samples: 4,
    },
  );

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Ground-Truth Ambient Occlusion: real-time crevice & contact darkening
  const gtaoPass = new GTAOPass(scene, camera, width, height);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.blendIntensity = 0.72;
  gtaoPass.updateGtaoMaterial({
    radius: 0.24,
    distanceExponent: 1.8,
    thickness: 0.85,
    scale: 1.0,
    samples: 12,
    distanceFallOff: 1.0,
    screenSpaceRadius: false,
  });
  gtaoPass.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 6,
    radiusExponent: 2,
    rings: 2,
    samples: 12,
  });
  composer.addPass(gtaoPass);

  // Live debuggable FX & Cinematic Color Grading settings
  const fxSettings = {
    bloomStrength: 0.04,
    bloomRadius: 0.56,
    bloomThreshold: 2.6,
    headlightGlow: 0.78,
    exposure: 1.0,
    contrast: 1.23,
    saturation: 1.06,
    temperature: 0.03,
    tint: -0.01,
    shadows: -0.03,
    highlights: 0.02,
    vignette: 0.51,
    grain: 0.01,
  };

  // Ultra-subtle high-threshold bloom (prevents rotation flashing; dedicated sprite drives circular headlight glow)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    fxSettings.bloomStrength,
    fxSettings.bloomRadius,
    fxSettings.bloomThreshold,
  );
  composer.addPass(bloomPass);

  // Tone mapping (AgX) + linear-to-sRGB output conversion
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // Cinematic color grading & film finish
  const finishPass = new ShaderPass(CinemaFinishShader);
  composer.addPass(finishPass);

  const applyFxSettings = () => {
    renderer.toneMappingExposure = fxSettings.exposure;
    bloomPass.strength = fxSettings.bloomStrength;
    bloomPass.radius = fxSettings.bloomRadius;
    bloomPass.threshold = fxSettings.bloomThreshold;
    finishPass.uniforms.uContrast.value = fxSettings.contrast;
    finishPass.uniforms.uSaturation.value = fxSettings.saturation;
    finishPass.uniforms.uTemperature.value = fxSettings.temperature;
    finishPass.uniforms.uTint.value = fxSettings.tint;
    finishPass.uniforms.uShadows.value = fxSettings.shadows;
    finishPass.uniforms.uHighlights.value = fxSettings.highlights;
    finishPass.uniforms.uVignette.value = fxSettings.vignette;
    finishPass.uniforms.uGrainIntensity.value = fxSettings.grain;
  };
  applyFxSettings();

  let elapsed = 0;

  return {
    composer,
    gtaoPass,
    bloomPass,
    fxSettings,
    applyFxSettings,
    render(dt, spotlightMix = 0) {
      elapsed += dt;
      finishPass.uniforms.uTime.value = elapsed;
      bloomPass.strength = fxSettings.bloomStrength * (1 + spotlightMix * 0.35);
      gtaoPass.blendIntensity = THREE.MathUtils.lerp(0.72, 0.52, spotlightMix);
      composer.render();
    },
    resize(w, h, nextDpr) {
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
    },
    dispose() {
      gtaoPass.dispose();
      bloomPass.dispose();
      outputPass.dispose();
      finishPass.dispose();
      renderTarget.dispose();
      composer.dispose();
    },
  };
}
