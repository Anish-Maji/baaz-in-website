import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

function createArchitecturalWallTexture() {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Subtle sunlit-left to cool-right architectural GI falloff
  const horizGrad = ctx.createLinearGradient(0, 0, w, 0);
  horizGrad.addColorStop(0.0, '#fcfcfd');
  horizGrad.addColorStop(0.45, '#f6f7f9');
  horizGrad.addColorStop(1.0, '#eaedf2');
  ctx.fillStyle = horizGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle top ceiling falloff and baseboard floor-contact AO along bottom
  const vertGrad = ctx.createLinearGradient(0, 0, 0, h);
  vertGrad.addColorStop(0.0, 'rgba(210, 216, 226, 0.24)');
  vertGrad.addColorStop(0.24, 'rgba(255, 255, 255, 0.0)');
  vertGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.0)');
  vertGrad.addColorStop(1.0, 'rgba(180, 188, 200, 0.34)');
  ctx.fillStyle = vertGrad;
  ctx.fillRect(0, 0, w, h);

  // Ultra-fine plaster micro-grain (±2.5%)
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  let seed = 4242;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const delta = ((seed / 2147483647) - 0.5) * 9;
    data[i] = Math.max(0, Math.min(255, data[i] + delta));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta));
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createStage(scene) {
  const stageGroup = new THREE.Group();
  stageGroup.name = 'BaazGalleryStage';

  const wallGITex = createArchitecturalWallTexture();

  const wallBaseColor = new THREE.Color(0xe9ecf1);
  const wallDarkColor = new THREE.Color(0x0c0f14);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallBaseColor.clone(),
    map: wallGITex,
    roughness: 0.92,
    metalness: 0.0,
  });

  const accentWallBaseColor = new THREE.Color(0xe2e6ec);
  const accentWallDarkColor = new THREE.Color(0x0e1218);
  const accentWallMat = new THREE.MeshStandardMaterial({
    color: accentWallBaseColor.clone(),
    map: wallGITex,
    roughness: 0.9,
    metalness: 0.0,
  });

  const stripeBaseColor = new THREE.Color(0xff6300);
  const stripeDarkColor = new THREE.Color(0x1f0c00);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeBaseColor.clone(),
    map: wallGITex,
    roughness: 0.68,
    metalness: 0.02,
  });

  const floorBaseColor = new THREE.Color(0xe4e8ee);
  const floorDarkColor = new THREE.Color(0x05070a);
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: floorBaseColor.clone(),
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.05,
    transparent: true,
    opacity: 0.76,
  });

  const plinthBaseLightColor = new THREE.Color(0xf0f2f6);
  const plinthSpotlightSurfaceColor = new THREE.Color(0x090b0f);
  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: plinthBaseLightColor.clone(),
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.92,
  });

  const plinthBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.82,
    metalness: 0.05,
  });

  // Live soft studio reflector beneath semi-translucent satin floor
  const floorReflector = new Reflector(new THREE.PlaneGeometry(68, 46), {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0xd8dee6,
  });
  floorReflector.rotation.x = -Math.PI / 2;
  floorReflector.position.set(0, -0.184, -4.0);
  stageGroup.add(floorReflector);

  // Satin glossy studio floor at y = -0.18
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(68, 46), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.18, -4.0);
  floor.receiveShadow = true;
  stageGroup.add(floor);

  const backdropSettings = {
    wallZ: -10.8,
    stripeX: -5.4,
    stripeWidth: 1.5,
    stripeColor: '#ffffff',
    wallColor: '#ffffff',
    floorColor: '#e4e8ee',
    plinthColor: '#f0f2f6',
  };

  // Main rear gallery wall pushed far back for deep architectural gallery feel
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(68, 22), wallMat);
  backWall.position.set(0, 8.2, backdropSettings.wallZ);
  backWall.receiveShadow = true;
  stageGroup.add(backWall);

  // Signature Baaz #FF6300 vertical wall stripe on left (unit width scaled by stripeWidth)
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 22), stripeMat);
  stripe.position.set(backdropSettings.stripeX, 8.2, backdropSettings.wallZ + 0.02);
  stripe.scale.x = backdropSettings.stripeWidth;
  stripe.receiveShadow = true;
  stageGroup.add(stripe);

  // Architectural stepped corner volume on right
  const rightCornerBlock = new THREE.Mesh(new THREE.BoxGeometry(14.0, 22, 1.8), accentWallMat);
  rightCornerBlock.position.set(11.4, 8.2, backdropSettings.wallZ + 0.85);
  rightCornerBlock.castShadow = true;
  rightCornerBlock.receiveShadow = true;
  stageGroup.add(rightCornerBlock);

  // Architectural ceiling cap (no hard frustum shadow onto plinth)
  const ceilingSlab = new THREE.Mesh(new THREE.PlaneGeometry(68, 40), wallMat);
  ceilingSlab.rotation.x = Math.PI / 2;
  ceilingSlab.position.set(0, 9.2, -3.0);
  ceilingSlab.castShadow = false;
  stageGroup.add(ceilingSlab);

  // Right far return wall
  const rightReturnWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 22), wallMat);
  rightReturnWall.rotation.y = -Math.PI / 2;
  rightReturnWall.position.set(12.2, 8.2, -1.0);
  rightReturnWall.receiveShadow = true;
  stageGroup.add(rightReturnWall);

  // Left far return wall
  const leftReturnWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 22), wallMat);
  leftReturnWall.rotation.y = Math.PI / 2;
  leftReturnWall.position.set(-12.2, 8.2, -1.0);
  leftReturnWall.receiveShadow = true;
  stageGroup.add(leftReturnWall);

  // Elevated circular white plinth (bottom-to-top profile ensures +Y outward top normals)
  const plinthRadius = 3.28;
  const plinthPoints = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(plinthRadius - 0.015, -0.14),
    new THREE.Vector2(plinthRadius, -0.132),
    new THREE.Vector2(plinthRadius, -0.022),
    new THREE.Vector2(plinthRadius - 0.025, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPoints, 128);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  stageGroup.add(plinth);

  // Recessed shadow plinth under-lip
  const plinthFootGeo = new THREE.CylinderGeometry(plinthRadius - 0.09, plinthRadius - 0.11, 0.045, 96);
  const plinthFoot = new THREE.Mesh(plinthFootGeo, plinthBaseMat);
  plinthFoot.position.y = -0.158;
  plinthFoot.castShadow = true;
  plinthFoot.receiveShadow = true;
  stageGroup.add(plinthFoot);

  scene.add(stageGroup);

  const applyBackdrop = () => {
    backWall.position.z = backdropSettings.wallZ;
    stripe.position.set(backdropSettings.stripeX, 8.2, backdropSettings.wallZ + 0.02);
    stripe.scale.x = backdropSettings.stripeWidth;
    rightCornerBlock.position.z = backdropSettings.wallZ + 0.85;

    stripeBaseColor.set(backdropSettings.stripeColor);
    stripeDarkColor.copy(stripeBaseColor).multiplyScalar(0.1);
    wallBaseColor.set(backdropSettings.wallColor);
    accentWallBaseColor.copy(wallBaseColor).multiplyScalar(0.96);
    if (backdropSettings.floorColor) {
      floorBaseColor.set(backdropSettings.floorColor);
    }
    if (backdropSettings.plinthColor) {
      plinthBaseLightColor.set(backdropSettings.plinthColor);
      // Keep spotlight plinth dark obsidian so only the spotlight pool illuminates the hero
      plinthSpotlightSurfaceColor.copy(plinthBaseLightColor).multiplyScalar(0.055);
    }
  };
  applyBackdrop();

  return {
    group: stageGroup,
    backdropSettings,
    applyBackdrop,
    setTransparentMode(enabled) {
      stageGroup.visible = !enabled;
    },
    update(spotlightMix) {
      const darken = spotlightMix * 0.96;
      wallMat.color.copy(wallBaseColor).lerp(wallDarkColor, darken);
      accentWallMat.color.copy(accentWallBaseColor).lerp(accentWallDarkColor, darken);
      floorMat.color.copy(floorBaseColor).lerp(floorDarkColor, darken);
      stripeMat.color.copy(stripeBaseColor).lerp(stripeDarkColor, spotlightMix * 0.94);
      plinthMat.color.copy(plinthBaseLightColor).lerp(plinthSpotlightSurfaceColor, spotlightMix);

      // Kill grazing-angle HDRI clearcoat reflections on floor & plinth in dark mode so floor matches dark wall!
      floorMat.envMapIntensity = THREE.MathUtils.lerp(1.05, 0.015, spotlightMix);
      floorMat.clearcoat = THREE.MathUtils.lerp(0.92, 0.03, spotlightMix);
      plinthMat.envMapIntensity = THREE.MathUtils.lerp(0.92, 0.02, spotlightMix);
      plinthMat.clearcoat = THREE.MathUtils.lerp(0.45, 0.04, spotlightMix);

      // Disable live reflector completely in dark mode
      floorReflector.visible = spotlightMix < 0.35;
      floorMat.opacity = THREE.MathUtils.lerp(0.76, 1.0, spotlightMix);
    },
    dispose() {
      wallGITex.dispose();
      floorReflector.dispose();
      stageGroup.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          obj.material?.dispose();
        }
      });
    },
  };
}
