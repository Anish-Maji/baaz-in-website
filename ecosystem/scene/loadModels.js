import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { DEFAULT_PROFILE_ID, LAYOUT_PROFILES, PRODUCTS } from '../config/products.js';
import { createPhoneStand } from './createPhoneStand.js';

function createHeadlightGlowTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2);
      const edgeFade = Math.max(0, 1 - Math.pow(Math.min(1, r / 0.96), 4));

      // 1. Hot circular optical bloom core + wide soft atmospheric halo
      const core = Math.exp(-r2 * 48.0) * 1.0;
      const innerBloom = Math.exp(-r2 * 14.0) * 0.58;
      const outerHalo = Math.exp(-r2 * 4.2) * 0.24;

      // 2. Photorealistic anamorphic horizontal lens flare streak
      const streakY = Math.exp(-(dy * dy) * 520.0);
      const streakX = Math.exp(-(dx * dx) * 3.2);
      const anamorphic = streakY * streakX * 0.62;

      // 3. Delicate 6-point optical diffraction starburst
      const ang = Math.atan2(dy, dx);
      const starSpike = Math.pow(Math.abs(Math.cos(ang * 3.0)), 22.0) * Math.exp(-r * 5.2) * 0.34;

      // 4. Subtle chromatic iris ring
      const ringDist = r - 0.34;
      const irisRing = Math.exp(-(ringDist * ringDist) * 180.0) * 0.08;

      const total = Math.min(1, (core + innerBloom + outerHalo + anamorphic + starSpike + irisRing) * edgeFade);
      const idx = (y * size + x) * 4;

      // Warm-white core with subtle cool-cyan tint along the outer anamorphic streak
      const coolMix = Math.min(1, anamorphic * 0.7 + irisRing * 2.0);
      const cr = 1.0 - coolMix * 0.14;
      const cg = 0.96 - coolMix * 0.02;
      const cb = 0.88 + coolMix * 0.12;

      data[idx] = Math.round(255 * Math.min(1, total * cr));
      data[idx + 1] = Math.round(255 * Math.min(1, total * cg));
      data[idx + 2] = Math.round(255 * Math.min(1, total * cb));
      data[idx + 3] = Math.round(255 * total);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function loadModels(scene, renderer, onProgress) {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./assets/ecosystem/draco/');

  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('./vendor/basis/');
  ktx2Loader.detectSupport(renderer);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setKTX2Loader(ktx2Loader);

  const textureLoader = new THREE.TextureLoader();
  const glbProducts = PRODUCTS.filter((p) => Boolean(p.modelPath));

  const progressMap = new Map(glbProducts.map((p) => [p.id, 0]));
  const reportProgress = () => {
    if (!onProgress) return;
    let sum = 0;
    for (const v of progressMap.values()) sum += v;
    onProgress(sum / Math.max(1, glbProducts.length));
  };

  const loadBatteryNormal = () =>
    new Promise((resolve) => {
      textureLoader.load(
        './assets/ecosystem/models/textures/Battery_normal.png',
        (tex) => {
          tex.flipY = false;
          tex.colorSpace = THREE.NoColorSpace;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          resolve(tex);
        },
        undefined,
        () => resolve(null),
      );
    });

  const loadGLB = (product) =>
    new Promise((resolve, reject) => {
      gltfLoader.load(
        product.modelPath,
        (gltf) => {
          progressMap.set(product.id, 1);
          reportProgress();
          resolve(gltf);
        },
        (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            progressMap.set(product.id, Math.min(0.98, evt.loaded / evt.total));
            reportProgress();
          }
        },
        (err) => reject(err),
      );
    });

  const [batteryNormalTex, ...gltfs] = await Promise.all([
    loadBatteryNormal(),
    ...glbProducts.map((p) => loadGLB(p)),
  ]);

  const productsGroup = new THREE.Group();
  productsGroup.name = 'BaazProducts';
  scene.add(productsGroup);

  const entries = {};
  const hitProxies = [];
  const emissiveRecords = [];
  const proceduralDisposables = [];
  let scooterMixer = null;
  let scooterParkActions = [];
  let scooterUprightMix = 0;
  let headlightGlowSprite = null;
  let headlightAnchorObj = null;
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  for (const config of PRODUCTS) {
    if (!config.modelPath && config.id === 'phone') {
      const phoneBuild = createPhoneStand(config);
      productsGroup.add(phoneBuild.entry.group);
      entries[config.id] = phoneBuild.entry;
      if (phoneBuild.hitProxies) hitProxies.push(...phoneBuild.hitProxies);
      if (phoneBuild.emissiveRecord) emissiveRecords.push(phoneBuild.emissiveRecord);
      if (phoneBuild.emissiveRecords) emissiveRecords.push(...phoneBuild.emissiveRecords);
      proceduralDisposables.push(() => phoneBuild.dispose());
    }
  }

  glbProducts.forEach((config, idx) => {
    const gltf = gltfs[idx];
    const rootModel = gltf.scene;

    if (config.id === 'scooter') {
      // Align Scooter v2 (+Z front, -Z rear) to local -X front to match staging & hit proxies
      rootModel.rotation.y = -Math.PI / 2;

      // Wire all ParkToUpright rig & side-stand clips (t=0 parked lean + side stand down, t=duration upright + stand retracted)
      if (gltf.animations && gltf.animations.length > 0) {
        scooterMixer = new THREE.AnimationMixer(rootModel);
        scooterParkActions = gltf.animations.map((clip) => {
          const action = scooterMixer.clipAction(clip);
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
          action.play();
          action.paused = true;
          // Measure scale & ground offset in exact upright rest pose so height matches spec
          action.time = Math.max(0.001, clip.duration);
          return action;
        });
        scooterMixer.update(0);
      }
    }

    rootModel.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(rootModel);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const scaleFactor = config.targetHeight / Math.max(rawSize.y, 0.0001);
    rootModel.scale.multiplyScalar(scaleFactor);
    rootModel.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(rootModel);
    const scaledSize = scaledBox.getSize(new THREE.Vector3());
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());

    // Ground at y = 0 and center horizontally on wrapper origin
    rootModel.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

    // Start scooter in Parked pose (leaning on deployed side stand)
    if (config.id === 'scooter' && scooterParkActions.length > 0 && scooterMixer) {
      for (const action of scooterParkActions) {
        action.time = 0;
      }
      scooterMixer.update(0);
      rootModel.updateMatrixWorld(true);
    }

    const wrapper = new THREE.Group();
    wrapper.name = `Product_${config.id}`;
    wrapper.position.set(...config.position);
    wrapper.rotation.y = config.rotationY;
    wrapper.userData.productId = config.id;
    wrapper.userData.size = scaledSize;
    wrapper.add(rootModel);

    // 3D world anchor node for projected leader-line callout
    const anchorNode = new THREE.Object3D();
    anchorNode.position.set(
      config.anchorRatio[0] * scaledSize.x,
      config.anchorRatio[1] * scaledSize.y,
      config.anchorRatio[2] * scaledSize.z,
    );
    wrapper.add(anchorNode);

    // Invisible raycast-only hit proxies (60 triangles total vs 1.15M+ CAD tris)
    const hitProxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    if (config.id === 'scooter') {
      const frontProxy = new THREE.Mesh(
        new THREE.BoxGeometry(scaledSize.x * 0.48, scaledSize.y * 1.0, scaledSize.z * 1.0),
        hitProxyMat,
      );
      frontProxy.position.set(-scaledSize.x * 0.26, scaledSize.y * 0.5, 0);
      frontProxy.castShadow = false;
      frontProxy.receiveShadow = false;
      frontProxy.userData.productId = config.id;
      frontProxy.userData.isHitProxy = true;
      frontProxy.layers.set(2);
      wrapper.add(frontProxy);
      hitProxies.push(frontProxy);

      const rearProxy = new THREE.Mesh(
        new THREE.BoxGeometry(scaledSize.x * 0.58, scaledSize.y * 0.72, scaledSize.z * 0.72),
        hitProxyMat,
      );
      rearProxy.position.set(scaledSize.x * 0.21, scaledSize.y * 0.36, 0);
      rearProxy.castShadow = false;
      rearProxy.receiveShadow = false;
      rearProxy.userData.productId = config.id;
      rearProxy.userData.isHitProxy = true;
      rearProxy.layers.set(2);
      wrapper.add(rearProxy);
      hitProxies.push(rearProxy);
    } else {
      const hitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(scaledSize.x * 1.02, scaledSize.y * 1.01, scaledSize.z * 1.02),
        hitProxyMat,
      );
      hitProxy.position.y = scaledSize.y * 0.505;
      hitProxy.castShadow = false;
      hitProxy.receiveShadow = false;
      hitProxy.userData.productId = config.id;
      hitProxy.userData.isHitProxy = true;
      hitProxy.layers.set(2);
      wrapper.add(hitProxy);
      hitProxies.push(hitProxy);
    }

    const materialUpgrades = new Map();
    const upgradeToPhysical = (mat, overrides) => {
      if (materialUpgrades.has(mat)) return materialUpgrades.get(mat);
      const phys = new THREE.MeshPhysicalMaterial({
        name: mat.name,
        color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
        map: mat.map || null,
        normalMap: mat.normalMap || null,
        normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
        roughnessMap: mat.roughnessMap || null,
        metalnessMap: mat.metalnessMap || null,
        emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: mat.emissiveMap || null,
        emissiveIntensity: mat.emissiveIntensity ?? 1,
        side: mat.side,
        transparent: mat.transparent,
        opacity: mat.opacity,
        roughness: mat.roughness ?? 0.5,
        metalness: mat.metalness ?? 0.0,
        ...overrides,
      });
      materialUpgrades.set(mat, phys);
      mat.dispose();
      return phys;
    };

    const seenMaterials = new Set();

    rootModel.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.userData.productId = config.id;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (config.id === 'scooter') {
        const upgradeOne = (m) => {
          if (!m) return m;
          if (m.name === 'Body white' || m.name === 'Body white_decal') {
            return upgradeToPhysical(m, {
              roughness: 0.16,
              metalness: 0.06,
              clearcoat: 0.92,
              clearcoatRoughness: 0.08,
              envMapIntensity: 1.38,
            });
          }
          if (
            m.name === 'Orange' ||
            m.name === 'Orange metallic' ||
            m.name === 'Orange metallic.002'
          ) {
            return upgradeToPhysical(m, {
              roughness: 0.13,
              metalness: 0.34,
              clearcoat: 1.0,
              clearcoatRoughness: 0.05,
              envMapIntensity: 1.6,
            });
          }
          if (
            m.name === 'Grey chassis' ||
            m.name === 'Grey chassis.001' ||
            m.name === 'Grey chassis_decal'
          ) {
            return upgradeToPhysical(m, {
              roughness: 0.3,
              metalness: 0.32,
              clearcoat: 0.58,
              clearcoatRoughness: 0.18,
              envMapIntensity: 1.35,
            });
          }
          if (m.name === 'Black') {
            return upgradeToPhysical(m, {
              color: new THREE.Color(0x111419),
              roughness: 0.18,
              metalness: 0.15,
              clearcoat: 0.85,
              clearcoatRoughness: 0.1,
              envMapIntensity: 1.4,
            });
          }
          return m;
        };

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(upgradeOne);
        } else {
          obj.material = upgradeOne(obj.material);
        }
      }

      // Upgrade Swap Station's transparent glass / polycarbonate covers (exported as OPAQUE from Blender)
      if (config.id === 'swapStation') {
        const upgradeSwapGlass = (m) => {
          if (!m) return m;
          const lower = (m.name || '').toLowerCase();
          if (m.name === 'Opaque(202,209,238)' || lower.includes('glass')) {
            return upgradeToPhysical(m, {
              color: new THREE.Color(0xdce8f8),
              transparent: true,
              opacity: 0.16,
              roughness: 0.05,
              metalness: 0.05,
              clearcoat: 1.0,
              clearcoatRoughness: 0.04,
              depthWrite: false,
              envMapIntensity: 1.55,
            });
          }
          if (m.name === 'Dark PC') {
            return upgradeToPhysical(m, {
              color: new THREE.Color(0x0d121a),
              transparent: true,
              opacity: 0.36,
              roughness: 0.07,
              metalness: 0.08,
              clearcoat: 1.0,
              clearcoatRoughness: 0.05,
              depthWrite: false,
              envMapIntensity: 1.45,
            });
          }
          return m;
        };
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(upgradeSwapGlass);
        } else {
          obj.material = upgradeSwapGlass(obj.material);
        }
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || seenMaterials.has(mat)) continue;
        seenMaterials.add(mat);

        // Apply max anisotropic filtering on every texture slot so decals & text stay razor-sharp at tilted angles
        for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          const t = mat[slot];
          if (t && t.isTexture) {
            t.anisotropy = maxAnisotropy;
            t.needsUpdate = true;
          }
        }

        // Wire Battery's external normal map & brushed aluminum sheen
        if (config.id === 'battery' && mat.name === 'Bat body') {
          mat.metalness = 0.58;
          mat.roughness = 0.28;
          if (batteryNormalTex) {
            mat.normalMap = batteryNormalTex;
            mat.normalScale = new THREE.Vector2(1.05, 1.05);
            mat.needsUpdate = true;
          }
        }

        // Calibrate scooter v2 rubbers, chrome, wheels, seat leather & dash screen
        if (config.id === 'scooter') {
          if (mat.name === 'Black rubber' || mat.name === 'tire' || mat.name === 'Procedural Rubber') {
            mat.color.setHex(0x121419);
            mat.roughness = 0.8;
            mat.metalness = 0.02;
            mat.envMapIntensity = 0.85;
            if (mat.normalMap && mat.normalScale) {
              mat.normalScale.set(1.25, 1.25);
            }
          } else if (mat.name === 'Matte black' || mat.name === 'Plastic' || mat.name === 'dark grey black') {
            mat.roughness = Math.max(mat.roughness ?? 0.48, 0.42);
            mat.envMapIntensity = 1.05;
          } else if (mat.name === 'chrome' || mat.name === 'Chrome') {
            mat.roughness = 0.05;
            mat.metalness = 1.0;
            mat.envMapIntensity = 1.75;
          } else if (mat.name === 'Black metalliic' || mat.name === 'wheel black') {
            mat.color.setHex(0x11141a);
            mat.roughness = 0.2;
            mat.metalness = 0.72;
            mat.envMapIntensity = 1.48;
          } else if (mat.name === 'Leather Fabric - Black 70') {
            mat.envMapIntensity = 0.92;
          } else if (mat.name === 'Screen') {
            mat.emissiveIntensity = 0.82;
            mat.roughness = 0.06;
            mat.envMapIntensity = 1.2;
          } else if (mat.name === 'LED Lights') {
            // Balanced HDR emissive prevents sub-pixel bloom fireflies during rotation
            mat.color.setHex(0xffffff);
            mat.emissive = new THREE.Color(0xfff9f0);
            mat.emissiveIntensity = 3.8;
          } else if (mat.name === 'Reflector') {
            // Even circular headlight reflector disc for smooth, non-squarish headlight bloom
            mat.color.setHex(0xffffff);
            mat.emissive = new THREE.Color(0xfff5e4);
            mat.emissiveIntensity = 2.9;
          } else if (mat.name === 'Headstock glass') {
            mat.color.setHex(0xffffff);
            mat.roughness = 0.04;
            mat.transmission = 0.92;
            mat.transparent = true;
            mat.opacity = 0.42;
          } else if ('envMapIntensity' in mat && !(mat instanceof THREE.MeshPhysicalMaterial)) {
            mat.envMapIntensity = 1.18;
          }
        }

        // Reveal diagonal ribbing & brushed chassis depth on Swap Station while keeping front fascia satin-clean
        if (config.id === 'swapStation') {
          if (mat.name === 'SS Doors') {
            mat.roughness = 0.3;
            mat.metalness = 0.36;
            mat.envMapIntensity = 1.38;
          } else if (mat.name === 'SS front') {
            // Satin anodized finish suppresses harsh glare on front canopy bevels
            mat.roughness = 0.44;
            mat.metalness = 0.16;
            mat.envMapIntensity = 1.0;
          } else if (mat.name === 'SS body') {
            mat.roughness = 0.28;
            mat.metalness = 0.12;
            mat.envMapIntensity = 1.24;
          }
        }

        // Calibrated studio environment reflections on remaining metals & painted bodies
        if ('envMapIntensity' in mat && config.id !== 'scooter' && config.id !== 'swapStation') {
          if (mat.name === 'chrome' || mat.name === 'Metal' || mat.name === 'Bolts') {
            mat.envMapIntensity = 1.48;
          } else if (mat.name === 'Orange' || mat.name === 'Bat body') {
            mat.envMapIntensity = 1.38;
          } else {
            mat.envMapIntensity = 1.02;
          }
        }

        // Tone Swap Station screen base emissive so embedded UI graphics remain legible in daylight
        if (config.id === 'swapStation' && mat.name === 'SS Screen') {
          mat.emissiveIntensity = 0.45;
        }

        // Capture emissive parts (Swap Station screen, Scooter dashboard/lights)
        if (
          mat.emissive &&
          (mat.emissive.r > 0.02 ||
            mat.emissive.g > 0.02 ||
            mat.emissive.b > 0.02 ||
            mat.emissiveMap)
        ) {
          emissiveRecords.push({
            productId: config.id,
            material: mat,
            baseIntensity: mat.emissiveIntensity ?? 1.0,
            spotBoost: mat.name === 'SS Screen' ? 1.15 : 1.4,
          });
        }
      }
    });

    const rigBones = {};
    rootModel.traverse((obj) => {
      if (obj.name) {
        rigBones[obj.name] = obj;
      }
    });

    // Attach dedicated smooth circular optical glow halo to Scooter's headlight Reflector
    if (config.id === 'scooter') {
      let reflectorMesh = null;
      rootModel.traverse((obj) => {
        if (!obj.isMesh || reflectorMesh) return;
        const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (ms.some((m) => m && (m.name === 'Reflector' || m.name === 'LED Lights'))) {
          reflectorMesh = obj;
        }
      });
      if (reflectorMesh && reflectorMesh.parent) {
        const geo = reflectorMesh.geometry;
        const posAttr = geo.attributes.position;
        const idxAttr = geo.index;
        const ms = Array.isArray(reflectorMesh.material)
          ? reflectorMesh.material
          : [reflectorMesh.material];
        const reflMatIdx = ms.findIndex((m) => m && m.name === 'Reflector');
        const reflBox = new THREE.Box3();
        const tmpV = new THREE.Vector3();

        if (posAttr && geo.groups && geo.groups.length > 0 && reflMatIdx >= 0) {
          for (const grp of geo.groups) {
            if (grp.materialIndex !== reflMatIdx) continue;
            const end = grp.start + grp.count;
            for (let i = grp.start; i < end; i++) {
              const vi = idxAttr ? idxAttr.getX(i) : i;
              tmpV.fromBufferAttribute(posAttr, vi);
              reflBox.expandByPoint(tmpV);
            }
          }
        }
        if (reflBox.isEmpty()) {
          geo.computeBoundingBox();
          if (geo.boundingBox) reflBox.copy(geo.boundingBox);
        }

        // Compute exact Reflector lens center & guaranteed outward-facing normal
        const rCenter = reflBox.getCenter(new THREE.Vector3());
        headlightAnchorObj = new THREE.Object3D();
        headlightAnchorObj.name = 'HeadlightGlowAnchor';
        headlightAnchorObj.position.copy(rCenter);
        reflectorMesh.add(headlightAnchorObj);

        // Compute outward forward vector in reflectorMesh's local space aligned with Scooter's forward (-X in wrapper space)
        wrapper.updateMatrixWorld(true);
        const worldFwd = new THREE.Vector3(-1, 0, 0)
          .applyQuaternion(wrapper.getWorldQuaternion(new THREE.Quaternion()))
          .normalize();
        const invReflQuat = reflectorMesh.getWorldQuaternion(new THREE.Quaternion()).invert();
        const localFwd = worldFwd.clone().applyQuaternion(invReflQuat).normalize();
        headlightAnchorObj.position.addScaledVector(localFwd, 0.04);
        headlightAnchorObj.userData.localForward = localFwd;

        const glowTex = createHeadlightGlowTexture();
        const glowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: new THREE.Color(0xfff6e8),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        });
        headlightGlowSprite = new THREE.Sprite(glowMat);
        headlightGlowSprite.name = 'HeadlightCircularGlow';
        headlightGlowSprite.scale.set(0.95, 0.72, 1);
        headlightGlowSprite.renderOrder = 20;
        headlightAnchorObj.add(headlightGlowSprite);
        proceduralDisposables.push(() => {
          glowTex.dispose();
          glowMat.dispose();
        });
      }
    }

    productsGroup.add(wrapper);

    entries[config.id] = {
      config,
      group: wrapper,
      anchorNode,
      rigBones,
    };

    // Add companion horizontal Battery 2.0 model for the staggered default profile (with independent debug controls)
    if (config.id === 'battery') {
      const horizClone = rootModel.clone(true);
      // Clone materials so horizontal battery dims independently in Center Stage
      const clonedMatMap = new Map();
      horizClone.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const cloneMat = (m) => {
          if (!m) return m;
          if (!clonedMatMap.has(m)) clonedMatMap.set(m, m.clone());
          return clonedMatMap.get(m);
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(cloneMat)
          : cloneMat(obj.material);
      });

      const horizPivot = new THREE.Group();
      horizPivot.add(horizClone);
      horizClone.position.set(0, 0, 0);
      // Roll 90 deg around local Y then tip 90 deg around Z so handles face upwards instead of sideways
      horizClone.rotation.order = 'ZYX';
      horizClone.rotation.set(0, Math.PI / 2, Math.PI / 2);
      horizPivot.updateMatrixWorld(true);
      const hBox = new THREE.Box3().setFromObject(horizPivot);
      const hCenter = hBox.getCenter(new THREE.Vector3());
      const hSize = hBox.getSize(new THREE.Vector3());
      horizClone.position.set(-hCenter.x, -hBox.min.y, -hCenter.z);

      const horizMaterials = Array.from(clonedMatMap.values());
      for (const m of horizMaterials) {
        m.userData.baseTransparent = Boolean(m.transparent);
        m.userData.baseOpacity = typeof m.opacity === 'number' ? m.opacity : 1.0;
      }

      const hDef = LAYOUT_PROFILES[DEFAULT_PROFILE_ID].batteryHoriz;
      const horizWrapper = new THREE.Group();
      horizWrapper.name = 'Product_batteryHoriz';
      horizWrapper.position.set(...hDef.position);
      horizWrapper.rotation.set(
        THREE.MathUtils.degToRad(hDef.rotationDeg[0]),
        THREE.MathUtils.degToRad(hDef.rotationDeg[1]),
        THREE.MathUtils.degToRad(hDef.rotationDeg[2]),
      );
      horizWrapper.scale.setScalar(hDef.scale ?? 1);
      horizWrapper.visible = Boolean(hDef.visible);
      horizWrapper.userData.productId = 'battery';
      horizWrapper.userData.profileVisible = Boolean(hDef.visible);
      horizWrapper.userData.baseScale = hDef.scale ?? 1;
      horizWrapper.userData.size = hSize;
      horizWrapper.add(horizPivot);

      // Layer-2 hitProxy so hovering/clicking the horizontal battery also highlights & selects the Battery stack
      const horizHitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(hSize.x * 1.06, hSize.y * 1.12, hSize.z * 1.06),
        hitProxyMat,
      );
      horizHitProxy.position.y = hSize.y * 0.52;
      horizHitProxy.userData.productId = 'battery';
      horizHitProxy.userData.isHitProxy = true;
      horizHitProxy.layers.set(2);
      horizWrapper.add(horizHitProxy);
      hitProxies.push(horizHitProxy);

      // Parent horizontal battery directly to the main upright Battery group so they move, outline, and retreat together!
      productsGroup.add(horizWrapper);
      wrapper.updateMatrixWorld(true);
      horizWrapper.updateMatrixWorld(true);
      wrapper.attach(horizWrapper);

      entries.batteryHoriz = {
        config: { ...config, id: 'batteryHoriz', centerStageEnabled: false },
        group: horizWrapper,
        innerPivot: horizPivot,
        anchorNode: null,
        rigBones: {},
        fadeMaterials: horizMaterials,
      };
    }
  });

  // Track every product's original material color & envMapIntensity for deep unlit dimming in Center Stage
  const dimRecords = [];
  const darkTint = new THREE.Color(0x020305);
  for (const [productId, entry] of Object.entries(entries)) {
    const seen = new Set();
    entry.group.traverse((obj) => {
      if (!obj.isMesh || obj.userData?.isHitProxy || obj.userData?.isDigitalOverlay) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        dimRecords.push({
          productId,
          material: m,
          baseColor: m.color ? m.color.clone() : null,
          baseEnv: typeof m.envMapIntensity === 'number' ? m.envMapIntensity : 1.0,
        });
      }
    });
  }

  dracoLoader.dispose();
  ktx2Loader.dispose();

  const glowWorldPos = new THREE.Vector3();
  const glowForward = new THREE.Vector3();
  const glowToCam = new THREE.Vector3();
  const glowQuat = new THREE.Quaternion();

  return {
    entries,
    productsGroup,
    hitProxies,
    updateScooterPose(dt, isScooterCenterStage) {
      if (!scooterMixer || scooterParkActions.length === 0) return false;
      const target = isScooterCenterStage ? 1 : 0;
      const prev = scooterUprightMix;
      const speed = target > prev ? 4.4 : 3.8;
      scooterUprightMix += (target - prev) * (1 - Math.exp(-speed * dt));
      if (Math.abs(scooterUprightMix - target) < 0.0008) {
        scooterUprightMix = target;
      }
      if (Math.abs(scooterUprightMix - prev) < 1e-5) {
        return false;
      }
      // Smooth S-curve scrubbing of all Blender-baked ParkToUpright clips (rig + side stand)
      const eased = scooterUprightMix * scooterUprightMix * (3 - 2 * scooterUprightMix);
      for (const action of scooterParkActions) {
        action.time = eased * Math.max(0.001, action.getClip().duration);
      }
      scooterMixer.update(0);
      return true;
    },
    updateHeadlightGlow(camera, glowStrength = 0.72, spotlightMix = 0, spotlightProductId = null) {
      if (!headlightGlowSprite || !headlightAnchorObj) return;
      headlightAnchorObj.getWorldPosition(glowWorldPos);
      headlightAnchorObj.getWorldQuaternion(glowQuat);
      // Use exact Reflector lens outward normal in world space
      const localFwd = headlightAnchorObj.userData.localForward;
      if (localFwd) {
        glowForward.copy(localFwd).applyQuaternion(glowQuat).normalize();
      } else {
        glowForward.set(0, 0, 1).applyQuaternion(glowQuat).normalize();
      }
      glowToCam.subVectors(camera.position, glowWorldPos).normalize();
      const facing = THREE.MathUtils.smoothstep(glowForward.dot(glowToCam), 0.14, 0.58);
      const isScooterDimmed = Boolean(spotlightProductId) && spotlightProductId !== 'scooter';
      const dimMult = isScooterDimmed ? 1 - spotlightMix * 0.96 : 1 + spotlightMix * 0.4;
      const opacity = THREE.MathUtils.clamp(glowStrength * facing * dimMult, 0, 1);
      headlightGlowSprite.visible = opacity > 0.01;
      headlightGlowSprite.material.opacity = opacity;
      const s = 0.65 + glowStrength * 0.58;
      headlightGlowSprite.scale.set(s * 1.42, s, 1);
    },
    setBatteryHorizFade(fadeAmount) {
      const hEntry = entries.batteryHoriz;
      if (!hEntry) return;
      const profileVis = hEntry.group.userData.profileVisible !== false;
      if (!profileVis) {
        hEntry.group.visible = false;
        return;
      }
      // Smooth opaque scale-and-sink vanish (ONLY used in Battery's own Center Stage state)
      const alpha = THREE.MathUtils.clamp(1 - fadeAmount, 0, 1);
      const smooth = alpha * alpha * (3 - 2 * alpha);
      hEntry.group.visible = smooth > 0.015;
      if (hEntry.innerPivot) {
        const sc = Math.max(0.001, smooth);
        hEntry.innerPivot.scale.setScalar(sc);
        hEntry.innerPivot.position.y = -(1 - smooth) * 0.08;
      }
      const allowShadow = smooth > 0.65;
      hEntry.group.traverse((obj) => {
        if (obj.isMesh && !obj.userData?.isHitProxy) {
          obj.castShadow = allowShadow;
        }
      });
    },
    setProductDimming(centerStageId, spotlightMix) {
      for (const rec of dimRecords) {
        const isBatteryPair = centerStageId === 'battery' && rec.productId === 'batteryHoriz';
        const shouldDim = Boolean(centerStageId) && rec.productId !== centerStageId && !isBatteryPair;
        const dimAmount = shouldDim ? spotlightMix : 0;
        if (rec.baseColor && rec.material.color) {
          rec.material.color.copy(rec.baseColor).lerp(darkTint, dimAmount * 0.94);
        }
        if ('envMapIntensity' in rec.material) {
          rec.material.envMapIntensity = THREE.MathUtils.lerp(rec.baseEnv, 0.008, dimAmount);
        }
      }
    },
    updateEmissives(spotlightMix, spotlightProductId) {
      for (const rec of emissiveRecords) {
        const isActive = spotlightProductId === rec.productId;
        const factor = isActive
          ? 1.0 + spotlightMix * ((rec.spotBoost ?? 1.45) - 1.0)
          : 1.0 - spotlightMix * 1.0;
        rec.material.emissiveIntensity = rec.baseIntensity * factor;
      }
    },
    dispose() {
      batteryNormalTex?.dispose();
      for (const fn of proceduralDisposables) fn();
      productsGroup.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose());
        }
      });
    },
  };
}
