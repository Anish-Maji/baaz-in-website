import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

function buildStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const disposables = [];

  const track = (geo, mat) => {
    disposables.push(geo, mat);
    return new THREE.Mesh(geo, mat);
  };

  // Dark studio velvet shell creates dramatic specular strip contrast on glossy clearcoat & chrome
  const shell = track(
    new THREE.BoxGeometry(18, 11, 18),
    new THREE.MeshBasicMaterial({ color: 0x181d26, side: THREE.BackSide }),
  );
  envScene.add(shell);

  // Subtle ambient sky dome
  const skyCeiling = track(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 1.5, 1.6),
      side: THREE.DoubleSide,
    }),
  );
  skyCeiling.position.set(0, 5.2, 0);
  skyCeiling.rotation.x = Math.PI / 2;
  envScene.add(skyCeiling);

  // Crisp narrow overhead automotive strip-softbox
  const topSoftbox = track(
    new THREE.PlaneGeometry(9.0, 2.2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(11.5, 11.2, 10.6),
      side: THREE.DoubleSide,
    }),
  );
  topSoftbox.position.set(0, 4.9, 1.0);
  topSoftbox.rotation.x = Math.PI / 2.1;
  envScene.add(topSoftbox);

  // Left sunlit window softbox
  const leftSoftbox = track(
    new THREE.PlaneGeometry(5.5, 4.8),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(11.0, 10.2, 8.8),
      side: THREE.DoubleSide,
    }),
  );
  leftSoftbox.position.set(-7.8, 2.6, 2.2);
  leftSoftbox.lookAt(0, 0.8, 0);
  envScene.add(leftSoftbox);

  // Cool architectural right rim strip
  const rightFillCard = track(
    new THREE.PlaneGeometry(3.4, 5.2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(5.5, 6.2, 7.6),
      side: THREE.DoubleSide,
    }),
  );
  rightFillCard.position.set(7.8, 2.6, -1.6);
  rightFillCard.lookAt(0, 0.8, 0);
  envScene.add(rightFillCard);

  // Warm amber accent card echoing the left studio wall stripe
  const amberBounce = track(
    new THREE.PlaneGeometry(3.2, 4.5),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 1.5, 0.3),
      side: THREE.DoubleSide,
    }),
  );
  amberBounce.position.set(-6.2, 1.8, -5.5);
  amberBounce.lookAt(0, 1.0, 0);
  envScene.add(amberBounce);

  // Dark studio side baffles for sharp reflection falloff on curved panels
  const leftFlag = track(
    new THREE.PlaneGeometry(2.8, 5.4),
    new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide }),
  );
  leftFlag.position.set(-5.2, 2.0, 5.8);
  leftFlag.lookAt(0, 0.8, 0);
  envScene.add(leftFlag);

  const rightFlag = track(
    new THREE.PlaneGeometry(2.8, 5.4),
    new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide }),
  );
  rightFlag.position.set(5.2, 2.0, 5.2);
  rightFlag.lookAt(0, 0.8, 0);
  envScene.add(rightFlag);

  // Soft studio floor bounce
  const floorBounce = track(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.3, 1.35, 1.45),
      side: THREE.DoubleSide,
    }),
  );
  floorBounce.position.set(0, -5.1, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(envScene, 0.03);
  pmremGenerator.dispose();

  for (const item of disposables) item.dispose();
  return envTarget;
}

export function createLighting(scene, renderer) {
  RectAreaLightUniformsLib.init();

  let envTarget = buildStudioEnvironment(renderer);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 1.12;
  if (scene.environmentRotation) {
    scene.environmentRotation.y = 0.95;
  }

  // Load high-contrast 32-bit studio softbox HDRI for photographic reflections & sculptural contrast
  const ready = new Promise((resolve) => {
    const rgbeLoader = new RGBELoader();
    rgbeLoader.load(
      './assets/ecosystem/env/studio_small_08_1k.hdr',
      (hdrTex) => {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const realEnvTarget = pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();
        pmrem.dispose();

        const oldTarget = envTarget;
        envTarget = realEnvTarget;
        scene.environment = envTarget.texture;
        oldTarget.dispose();
        resolve(true);
      },
      undefined,
      () => resolve(false),
    );
  });

  const brightBg = new THREE.Color(0xe9ecf1);
  const darkBg = new THREE.Color(0x040507);
  scene.background = brightBg.clone();

  // Subtle studio softbox specular wraps (kept very restrained so high-contrast HDRI + directional shadows drive photorealism)
  const areaTop = new THREE.RectAreaLight(0xfffbf4, 0.18, 7.5, 4.5);
  areaTop.position.set(0, 4.7, 0.5);
  areaTop.lookAt(0, 0.3, 0);
  scene.add(areaTop);

  const areaLeft = new THREE.RectAreaLight(0xfff4e4, 0.34, 5.2, 4.6);
  areaLeft.position.set(-5.4, 2.4, 1.8);
  areaLeft.lookAt(0, 0.8, 0);
  scene.add(areaLeft);

  const areaRight = new THREE.RectAreaLight(0xd2e4ff, 0.22, 3.2, 4.2);
  areaRight.position.set(5.4, 2.3, -0.8);
  areaRight.lookAt(0, 0.8, 0);
  scene.add(areaRight);

  // Minimal ambient bounce so shadow sides retain deep, photographic contrast
  const hemiLight = new THREE.HemisphereLight(0xf2f6ff, 0x8f99a8, 0.1);
  hemiLight.position.set(0, 8, 0);
  scene.add(hemiLight);

  // Primary left-high directional key casting silky VSM studio shadows
  const keyLight = new THREE.DirectionalLight(0xfff4e4, 3.85);
  keyLight.position.set(-5.2, 5.6, 4.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 20.0;
  keyLight.shadow.camera.left = -4.4;
  keyLight.shadow.camera.right = 4.4;
  keyLight.shadow.camera.top = 3.6;
  keyLight.shadow.camera.bottom = -2.4;
  keyLight.shadow.bias = -0.00025;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.blurSamples = 14;
  keyLight.shadow.radius = 4.5;
  scene.add(keyLight);

  // Secondary soft overhead studio boom creating natural multi-light penumbra
  const overheadKey = new THREE.DirectionalLight(0xf3f7ff, 0.65);
  overheadKey.position.set(2.4, 7.6, 3.0);
  overheadKey.castShadow = true;
  overheadKey.shadow.mapSize.set(2048, 2048);
  overheadKey.shadow.camera.near = 1.0;
  overheadKey.shadow.camera.far = 20.0;
  overheadKey.shadow.camera.left = -4.4;
  overheadKey.shadow.camera.right = 4.4;
  overheadKey.shadow.camera.top = 3.6;
  overheadKey.shadow.camera.bottom = -2.4;
  overheadKey.shadow.bias = -0.00025;
  overheadKey.shadow.normalBias = 0.015;
  overheadKey.shadow.blurSamples = 18;
  overheadKey.shadow.radius = 7.5;
  scene.add(overheadKey);

  // Sculpted dual rear rim lights to separate every product cleanly off the studio backdrop
  const rimLight = new THREE.DirectionalLight(0xc2dfff, 2.35);
  rimLight.position.set(5.2, 4.2, -4.4);
  scene.add(rimLight);

  const rimLightLeft = new THREE.DirectionalLight(0xffddb8, 1.35);
  rimLightLeft.position.set(-5.0, 3.8, -4.6);
  scene.add(rimLightLeft);

  // Dedicated Center-Stage hero studio lights (tight short-range SpotLights so retreating back-row objects stay pitch-dark!)
  const heroTarget = new THREE.Object3D();
  heroTarget.position.set(0, 0.78, 0.35);
  scene.add(heroTarget);

  const heroKeyLight = new THREE.SpotLight(0xfff4e4, 0, 6.2, 0.46, 0.85, 1.6);
  heroKeyLight.position.set(-2.35, 2.35, 3.15);
  heroKeyLight.target = heroTarget;
  scene.add(heroKeyLight);

  const heroRimLight = new THREE.SpotLight(0xd2e9ff, 0, 5.6, 0.48, 0.85, 1.6);
  heroRimLight.position.set(2.15, 2.55, -1.85);
  heroRimLight.target = heroTarget;
  scene.add(heroRimLight);

  const heroWarmRim = new THREE.SpotLight(0xffb570, 0, 5.4, 0.48, 0.85, 1.6);
  heroWarmRim.position.set(-2.25, 2.0, -1.65);
  heroWarmRim.target = heroTarget;
  scene.add(heroWarmRim);

  // Subtle warm bounce near left #FF6300 wall stripe
  const stripeBounce = new THREE.PointLight(0xff6300, 1.25, 8.5, 2.0);
  stripeBounce.position.set(-3.6, 2.0, -3.2);
  scene.add(stripeBounce);

  // Soft under-canopy bay wash tucked cleanly BELOW the Swap Station fascia so it reveals the 9 ribbed doors with zero top-left glare
  const canopyWash = new THREE.PointLight(0xfff3e0, 1.15, 2.4, 2.0);
  canopyWash.position.set(0.1, 1.56, -0.2);
  scene.add(canopyWash);

  // Focus SpotLight (active after 2s hover charge completes on ANY of the 4 objects)
  const spotLight = new THREE.SpotLight(0xfff2df, 0, 10.8, 0.38, 0.68, 1.6);
  spotLight.position.set(0, 4.1, 1.25);
  spotLight.visible = false;
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(2048, 2048);
  spotLight.shadow.camera.near = 0.5;
  spotLight.shadow.camera.far = 11.5;
  spotLight.shadow.bias = -0.00025;
  spotLight.shadow.normalBias = 0.015;
  spotLight.shadow.focus = 0.92;
  spotLight.shadow.blurSamples = 12;
  spotLight.shadow.radius = 4.5;
  scene.add(spotLight);
  scene.add(spotLight.target);

  // Subtle volumetric light-shaft cone (apex at origin, expanding along +Z)
  const coneGeo = new THREE.ConeGeometry(1, 1, 48, 1, true);
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);

  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xfff1dc) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        if (uOpacity <= 0.001) discard;
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.2);
        float topFade = smoothstep(1.0, 0.80, vUv.y);
        float bottomFade = smoothstep(0.0, 0.44, vUv.y);
        float alpha = fresnel * topFade * bottomFade * uOpacity;
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });

  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.visible = false;
  coneMesh.frustumCulled = false;
  scene.add(coneMesh);

  let transparentBg = false;
  let spotlightMix = 0;
  const desiredSpotPos = new THREE.Vector3(0, 4.1, 1.25);
  const desiredTargetPos = new THREE.Vector3(0, 0.8, 0);
  const prevSpotPos = new THREE.Vector3();
  const prevTargetPos = new THREE.Vector3();
  const beamDir = new THREE.Vector3();
  const beamEnd = new THREE.Vector3();
  let desiredSpotAngle = 0.38;
  let hasInitializedSpot = false;
  let prevKeyCast = true;
  let prevSpotVisible = false;

  return {
    ready,
    setTransparentBg(enabled) {
      transparentBg = Boolean(enabled);
      if (transparentBg) {
        scene.background = null;
      } else {
        scene.background = brightBg.clone().lerp(darkBg, spotlightMix * 0.99);
      }
    },
    get spotlightMix() {
      return spotlightMix;
    },
    update(dt, spotlightProduct, productEntry, isCenterStage = false) {
      const prevMix = spotlightMix;
      const wantsDarkSpotlight = Boolean(spotlightProduct);
      const targetSpotMix = wantsDarkSpotlight ? 1 : 0;
      const spotSpeed = targetSpotMix > spotlightMix ? 4.4 : 5.8;
      spotlightMix += (targetSpotMix - spotlightMix) * (1 - Math.exp(-spotSpeed * dt));
      if (Math.abs(spotlightMix - targetSpotMix) < 0.001) spotlightMix = targetSpotMix;

      let spotMoved = false;
      if (wantsDarkSpotlight && productEntry) {
        const { config, group } = productEntry;
        const sizeY = group.userData.size?.y ?? config.targetHeight;
        const pos = group.position;
        if (isCenterStage) {
          desiredSpotPos.set(pos.x - 0.15, pos.y + 4.35, pos.z + 1.15);
          desiredTargetPos.set(pos.x, pos.y + sizeY * 0.42, pos.z);
          desiredSpotAngle = Math.max(0.42, config.spotAngle + 0.06);
        } else {
          desiredSpotPos.set(
            pos.x + config.spotOffset[0],
            pos.y + config.spotOffset[1],
            pos.z + config.spotOffset[2],
          );
          desiredTargetPos.set(pos.x, pos.y + sizeY * 0.38, pos.z);
          desiredSpotAngle = config.spotAngle;
        }

        prevSpotPos.copy(spotLight.position);
        prevTargetPos.copy(spotLight.target.position);

        if (!hasInitializedSpot || spotlightMix < 0.02) {
          spotLight.position.copy(desiredSpotPos);
          spotLight.target.position.copy(desiredTargetPos);
          spotLight.angle = desiredSpotAngle;
          hasInitializedSpot = true;
        } else {
          const trackAlpha = 1 - Math.exp(-10.0 * dt);
          spotLight.position.lerp(desiredSpotPos, trackAlpha);
          spotLight.target.position.lerp(desiredTargetPos, trackAlpha);
          spotLight.angle += (desiredSpotAngle - spotLight.angle) * trackAlpha;
        }
        spotLight.target.updateMatrixWorld();

        spotMoved =
          prevSpotPos.distanceToSquared(spotLight.position) > 1e-6 ||
          prevTargetPos.distanceToSquared(spotLight.target.position) > 1e-6;
      } else if (spotlightMix === 0) {
        hasInitializedSpot = false;
      }

      // Gate shadow-caster passes cleanly for GPU speed
      const keyCast = spotlightMix < 0.98;
      const spotVisible = spotlightMix > 0.004;
      keyLight.castShadow = keyCast;
      overheadKey.castShadow = keyCast;
      spotLight.visible = spotVisible;

      const shadowDirty =
        Math.abs(spotlightMix - prevMix) > 0.0004 ||
        spotMoved ||
        keyCast !== prevKeyCast ||
        spotVisible !== prevSpotVisible;

      prevKeyCast = keyCast;
      prevSpotVisible = spotVisible;

      // Darken room studio lights & environment when ANY product is spotlighted (including HAWKEYE)
      areaTop.intensity = 0.18 * (1 - spotlightMix * 0.99);
      areaLeft.intensity = 0.34 * (1 - spotlightMix * 0.99);
      areaRight.intensity = 0.22 * (1 - spotlightMix * 0.985);

      hemiLight.intensity = 0.1 * (1 - spotlightMix * 0.99);
      keyLight.intensity = 3.85 * (1 - spotlightMix * 0.995);
      overheadKey.intensity = 0.65 * (1 - spotlightMix * 0.995);
      rimLight.intensity = 2.35 * (1 - spotlightMix * 0.975);
      rimLightLeft.intensity = 1.35 * (1 - spotlightMix * 0.975);
      stripeBounce.intensity = 1.15 * (1 - spotlightMix * 0.99);

      // Dedicated Center-Stage hero studio spotlights (only illuminate center stage, leaving back row deeply shadowed)
      const heroMix = isCenterStage ? spotlightMix : 0;
      if (isCenterStage && productEntry) {
        const sizeY = productEntry.group.userData.size?.y ?? productEntry.config.targetHeight;
        heroTarget.position.set(
          productEntry.group.position.x,
          productEntry.group.position.y + sizeY * 0.45,
          productEntry.group.position.z,
        );
        heroTarget.updateMatrixWorld();
      }
      heroKeyLight.intensity = 22.0 * heroMix;
      heroRimLight.intensity = 30.0 * heroMix;
      heroWarmRim.intensity = 16.0 * heroMix;

      const canopyTarget = spotlightProduct === 'swapStation' ? 1.55 : 0.0;
      canopyWash.intensity = THREE.MathUtils.lerp(1.15, canopyTarget, spotlightMix);

      const darkEnvIntensity = isCenterStage ? 0.22 : 0.06;
      scene.environmentIntensity = THREE.MathUtils.lerp(1.12, darkEnvIntensity, spotlightMix);
      if (transparentBg) {
        scene.background = null;
      } else {
        if (!scene.background) scene.background = brightBg.clone();
        scene.background.copy(brightBg).lerp(darkBg, spotlightMix * 0.99);
      }

      // Dramatic downward spotlight + subtle volumetric shaft
      spotLight.intensity = (isCenterStage ? 58.0 : 62.0) * Math.pow(spotlightMix, 0.85);

      if (spotlightMix > 0.01) {
        coneMesh.visible = true;
        beamDir.subVectors(spotLight.target.position, spotLight.position).normalize();
        const tGround =
          beamDir.y < -0.05
            ? Math.min(7.5, -spotLight.position.y / beamDir.y)
            : spotLight.position.distanceTo(spotLight.target.position) * 1.25;
        const beamLen = Math.max(1.5, tGround);
        const coneRadius = Math.tan(spotLight.angle) * beamLen * 0.88;

        beamEnd.copy(spotLight.position).addScaledVector(beamDir, beamLen);
        coneMesh.position.copy(spotLight.position);
        coneMesh.lookAt(beamEnd);
        coneMesh.scale.set(coneRadius, coneRadius, beamLen);
        coneMat.uniforms.uOpacity.value = 0.14 * Math.pow(spotlightMix, 1.2);
      } else {
        coneMesh.visible = false;
        coneMat.uniforms.uOpacity.value = 0.0;
      }

      return { spotlightMix, shadowDirty };
    },
    dispose() {
      envTarget.dispose();
      coneGeo.dispose();
      coneMat.dispose();
    },
  };
}
