import {
  Color3,
  Color4,
  Constants,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  ParticleSystem,
  PointLight,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  SSAO2RenderingPipeline,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
  type Camera,
} from '@babylonjs/core';
import { loadModel } from '../assets/models';
import { getSoftParticleTexture } from '../effects/textures';
import {
  createBarbedWire,
  createGabion,
  createHedgehog,
  createJerseyBarrier,
  createTimber,
  type PlacedProp,
} from './fieldProps';
import { GROUND_SIZE, terrainHeight } from './terrain';

export async function buildBattlefield(scene: Scene, camera: Camera) {
  scene.clearColor = new Color4(0.32, 0.7, 1, 1);
  scene.ambientColor = new Color3(0.45, 0.48, 0.52);
  scene.fogMode = Scene.FOGMODE_NONE;
  scene.fogDensity = 0;
  scene.fogColor = new Color3(0.55, 0.78, 1);
  scene.environmentIntensity = 0.78;
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.contrast = 1.08;
  scene.imageProcessingConfiguration.exposure = 1.18;
  scene.environmentTexture = createEnvironment(scene);

  createSky(scene);

  const hemi = new HemisphericLight('hemi', new Vector3(0.15, 1, 0.05), scene);
  hemi.intensity = 0.55;
  hemi.groundColor = new Color3(0.4, 0.34, 0.24);
  hemi.diffuse = new Color3(1, 1, 1);

  const sun = new DirectionalLight('sun', new Vector3(-0.45, -1, -0.28), scene);
  sun.position = new Vector3(30, 48, 20);
  sun.intensity = 3.2;
  sun.diffuse = new Color3(1, 0.95, 0.86);
  sun.specular = new Color3(1, 0.97, 0.9);
  sun.shadowEnabled = true;
  sun.autoUpdateExtends = false;
  sun.orthoLeft = -36;
  sun.orthoRight = 36;
  sun.orthoTop = 36;
  sun.orthoBottom = -36;
  sun.shadowMinZ = 0.2;
  sun.shadowMaxZ = 160;

  const fill = new DirectionalLight('fill', new Vector3(0.55, -0.35, 0.4), scene);
  fill.intensity = 0.32;
  fill.diffuse = new Color3(0.65, 0.78, 1);
  fill.shadowEnabled = false;

  const shadowGen = new ShadowGenerator(2048, sun);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias = 0.0006;
  shadowGen.normalBias = 0.018;
  shadowGen.setDarkness(0.28);

  try {
    const pipeline = new DefaultRenderingPipeline('grade', true, scene, [camera]);
    pipeline.fxaaEnabled = true;
    pipeline.samples = 1;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 1.05;
    pipeline.bloomWeight = 0.2;
    pipeline.bloomKernel = 36;
    pipeline.imageProcessingEnabled = true;
    pipeline.imageProcessing.toneMappingEnabled = true;
    pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    pipeline.imageProcessing.contrast = 1.08;
    pipeline.imageProcessing.exposure = 1.18;
    pipeline.sharpenEnabled = true;
    pipeline.sharpen.edgeAmount = 0.18;

    const ssao = new SSAO2RenderingPipeline('ssao', scene, 0.6, [camera]);
    ssao.radius = 2.2;
    ssao.totalStrength = 1.15;
    ssao.samples = 12;
    ssao.maxZ = 70;
  } catch (error) {
    console.warn('Post processing unavailable', error);
  }

  const obstacles: Mesh[] = [];

  const ground = MeshBuilder.CreateGround(
    'ground',
    { width: GROUND_SIZE, height: GROUND_SIZE, subdivisions: 200, updatable: true },
    scene,
  );
  sculptTerrain(ground);
  const groundMat = new PBRMaterial('ground', scene);
  const groundTex = paintGround(scene);
  groundTex.uScale = 1;
  groundTex.vScale = 1;
  groundMat.albedoTexture = groundTex;
  groundMat.roughness = 0.94;
  groundMat.metallic = 0;
  groundMat.environmentIntensity = 0.35;
  ground.material = groundMat;
  ground.receiveShadows = true;
  ground.isPickable = false;

  await scatterProps(scene, obstacles, shadowGen);
  createHorizon(scene);
  createBattleSmoke(scene);
  createBanners(scene);

  return { obstacles, shadowGen, sun };
}

function plantProp(
  prop: PlacedProp,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  obstacles: Mesh[],
  shadowGen: ShadowGenerator,
  solid: boolean,
) {
  prop.root.position.set(x, terrainHeight(x, z) + (prop.groundOffset ?? 0), z);
  prop.root.rotation.y = yaw;
  prop.root.scaling.setAll(scale);
  for (const mesh of prop.root.getChildMeshes(false)) {
    mesh.receiveShadows = true;
    if (solid) shadowGen.addShadowCaster(mesh);
  }
  if (solid) obstacles.push(...prop.colliders);
}

async function scatterProps(
  scene: Scene,
  obstacles: Mesh[],
  shadowGen: ShadowGenerator,
) {
  const barriers: [string, number, number, number, number][] = [
    ['b1', -12, 8, 0.4, 1],
    ['b2', 14, -6, -0.5, 1],
    ['b3', -8, -18, 1.1, 1],
    ['b4', 22, 16, 0.2, 1],
    ['b5', -28, 6, 0.15, 1],
    ['b6', 8, 28, 0.8, 1],
    ['b7', -34, -20, 0.3, 1],
    ['b8', 32, 8, -0.4, 1],
  ];
  const spread = 2.15;
  for (const [id, x, z, yaw, scale] of barriers) {
    plantProp(createJerseyBarrier(scene, id), x * spread, z * spread, yaw, scale, obstacles, shadowGen, true);
  }
  const extraBarriers: [string, number, number, number, number][] = [
    ['b9', -95, 25, 0.4, 1],
    ['b10', 110, -40, 1.1, 1],
    ['b11', -40, 95, 0.2, 1],
    ['b12', 55, 80, -0.6, 1],
    ['b13', -140, -55, 0.7, 1],
    ['b14', 150, 60, 0.3, 1],
    ['b15', 20, -110, 1.4, 1],
    ['b16', -160, 90, 0.5, 1],
  ];
  for (const [id, x, z, yaw, scale] of extraBarriers) {
    plantProp(createJerseyBarrier(scene, id), x, z, yaw, scale, obstacles, shadowGen, true);
  }

  const gabions: [string, number, number, number, number][] = [
    ['g1', -16, -8, 0.4, 1],
    ['g2', -14, -11, 0.9, 1],
    ['g3', 11, 12, 0.2, 1],
    ['g4', 26, -18, 1.2, 1],
    ['g5', 4, -28, 0.5, 1],
    ['g6', -6, 24, 0.1, 1],
  ];
  for (const [id, x, z, yaw, scale] of gabions) {
    plantProp(createGabion(scene, id), x * spread, z * spread, yaw, scale, obstacles, shadowGen, true);
  }

  const hedgehogs: [string, number, number, number, number][] = [
    ['h1', -48, 36, 0.4, 1.15],
    ['h2', 52, 28, 1.1, 1.25],
    ['h3', -46, -48, 0.2, 1.1],
    ['h4', 46, -42, 0.8, 1.2],
    ['h5', -22, 48, 0.6, 1],
    ['h6', 18, -50, 1.4, 1.05],
  ];
  for (const [id, x, z, yaw, scale] of hedgehogs) {
    plantProp(createHedgehog(scene, id), x * spread, z * spread, yaw, scale, obstacles, shadowGen, true);
  }

  const wires: [string, number, number, number, number][] = [
    ['w1', 62, 8, 0.3, 1.1],
    ['w2', -60, 12, 0.9, 1.1],
    ['w3', 0, 8, 1.2, 1],
  ];
  for (const [id, x, z, yaw, scale] of wires) {
    plantProp(createBarbedWire(scene, id), x * spread, z * spread, yaw, scale, obstacles, shadowGen, false);
  }

  const trees: [number, number, number, number][] = [
    [-58, -36, 1.15, 0],
    [-50, 42, 0.9, 1],
    [54, -28, 1.25, 2],
    [46, 52, 1, 3],
    [-62, 18, 0.85, 4],
    [60, 16, 1.1, 5],
    [-24, 62, 1.3, 6],
    [20, -64, 1.05, 7],
    [-66, -8, 0.95, 0],
    [64, -46, 1.2, 2],
    [-8, 70, 1.4, 4],
    [8, 74, 1.1, 1],
  ];
  for (const [x, z, scale, variant] of trees) {
    const timber = await createTimber(scene, `t-${x}-${z}`, variant);
    plantProp(timber, x * spread, z * spread, x * 0.1, scale, obstacles, shadowGen, false);
  }

  const fortZ = 168;
  await placeProp(scene, 'gate.glb', 'gate', 0, fortZ, Math.PI, 1.15, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-l', -12.4, fortZ, Math.PI, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-r', 12.4, fortZ, Math.PI, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-bl', -10, fortZ + 14, 0, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-br', 10, fortZ + 14, 0, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-side-l', -18.5, fortZ + 7, Math.PI / 2, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'wall.glb', 'wall-side-r', 18.5, fortZ + 7, -Math.PI / 2, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'tower.glb', 'tower-l', -18.5, fortZ - 2, 0.2, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'tower.glb', 'tower-r', 18.5, fortZ - 2, -0.4, 1, obstacles, shadowGen, true);
  await placeProp(scene, 'tower.glb', 'tower-watch', -120, 90, 0.6, 0.62, obstacles, shadowGen, true);
}

async function placeProp(
  scene: Scene,
  file: string,
  id: string,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  obstacles: Mesh[],
  shadowGen: ShadowGenerator,
  solid: boolean,
) {
  const container = await loadModel(scene, file);
  const entry = container.instantiateModelsToScene((name) => `${name}@${id}`, false);
  const node = entry.rootNodes[0] as TransformNode;
  node.position.set(x, terrainHeight(x, z), z);
  node.rotation.y = yaw;
  node.scaling.setAll(scale);
  for (const mesh of node.getChildMeshes(false)) {
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    if (solid) shadowGen.addShadowCaster(mesh);
    if (solid && mesh.name.includes('_body')) obstacles.push(mesh as Mesh);
  }
}

function sculptTerrain(ground: Mesh) {
  const source = ground.getVerticesData(VertexBuffer.PositionKind);
  if (!source) return;
  // Copy first. The static buffer ignores in-place updates, so the hills never reach the GPU.
  const positions = new Float32Array(source);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i + 1] = terrainHeight(positions[i], positions[i + 2]);
  }
  ground.setVerticesData(VertexBuffer.PositionKind, positions, true);
  ground.createNormals(true);
  ground.refreshBoundingInfo();
}

function paintGround(scene: Scene) {
  const size = 640;
  const texture = new DynamicTexture('groundTex', { width: size, height: size }, scene, false);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  const span = GROUND_SIZE;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wx = (x / (size - 1) - 0.5) * span;
      const wz = (0.5 - y / (size - 1)) * span;
      const h = terrainHeight(wx, wz);
      const slope =
        Math.abs(terrainHeight(wx + 4, wz) - terrainHeight(wx - 4, wz)) +
        Math.abs(terrainHeight(wx, wz + 4) - terrainHeight(wx, wz - 4));
      let r: number;
      let g: number;
      let b: number;
      if (h < -2.2) {
        r = 62;
        g = 48;
        b = 34;
      } else if (h < -0.6) {
        r = 96;
        g = 78;
        b = 46;
      } else if (h > 8) {
        r = 176;
        g = 164;
        b = 140;
      } else if (h > 3.8) {
        r = 168;
        g = 132;
        b = 84;
      } else {
        r = 168;
        g = 126;
        b = 74;
      }
      const shade = 1 - Math.min(0.42, slope * 0.07);
      const grit = 0.9 + ((x * 17 + y * 9) % 13) / 80;
      const i = (y * size + x) * 4;
      data[i] = r * shade * grit;
      data[i + 1] = g * shade * grit;
      data[i + 2] = b * shade * grit;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.update();
  texture.wrapU = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return texture;
}

function createSky(scene: Scene) {
  const sky = MeshBuilder.CreateSphere('sky', { diameter: 520, segments: 24 }, scene);
  sky.infiniteDistance = true;
  sky.isPickable = false;
  const skyTex = new DynamicTexture('skyTex', { width: 1024, height: 512 }, scene, false);
  const ctx = skyTex.getContext() as CanvasRenderingContext2D;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#0580ff');
  gradient.addColorStop(0.4, '#1e96ff');
  gradient.addColorStop(0.7, '#3aabff');
  gradient.addColorStop(1, '#5cbcff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);

  const sun = ctx.createRadialGradient(760, 150, 10, 760, 150, 110);
  sun.addColorStop(0, 'rgba(255,252,235,1)');
  sun.addColorStop(0.25, 'rgba(255,236,170,0.75)');
  sun.addColorStop(1, 'rgba(255,210,140,0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(760, 150, 110, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 8; i++) {
    const cx = 100 + Math.random() * 820;
    const cy = 50 + Math.random() * 120;
    const r = 45 + Math.random() * 55;
    const cloud = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    cloud.addColorStop(0, 'rgba(255,255,255,0.45)');
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  skyTex.update();
  skyTex.vScale = -1;
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.backFaceCulling = false;
  skyMat.disableLighting = true;
  skyMat.emissiveTexture = skyTex;
  skyMat.diffuseTexture = skyTex;
  skyMat.emissiveColor = new Color3(1.15, 1.15, 1.15);
  sky.material = skyMat;
}

function createEnvironment(scene: Scene) {
  const size = 32;
  const skyTop = [90, 160, 230];
  const horizon = [200, 220, 240];
  const ground = [140, 110, 75];
  const faces = [
    faceGradient(size, skyTop, horizon, true),
    faceGradient(size, [110, 170, 230], horizon, false),
    faceGradient(size, [180, 210, 240], [150, 190, 230], false),
    faceGradient(size, ground, [90, 70, 48], false),
    faceGradient(size, skyTop, horizon, false),
    faceGradient(size, [255, 210, 140], horizon, false),
  ];
  const texture = new RawCubeTexture(
    scene,
    faces,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    false,
    false,
    Constants.TEXTURE_LINEAR_LINEAR,
  );
  texture.coordinatesMode = Constants.TEXTURE_CUBIC_MODE;
  return texture;
}

function faceGradient(size: number, top: number[], bottom: number[], sun: boolean) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = y / (size - 1);
      let r = top[0] * (1 - t) + bottom[0] * t;
      let g = top[1] * (1 - t) + bottom[1] * t;
      let b = top[2] * (1 - t) + bottom[2] * t;
      if (sun) {
        const dx = x / size - 0.62;
        const dy = y / size - 0.38;
        const d = Math.hypot(dx, dy);
        if (d < 0.22) {
          const k = 1 - d / 0.22;
          r = r * (1 - k) + 255 * k;
          g = g * (1 - k) + 240 * k;
          b = b * (1 - k) + 190 * k;
        }
      }
      const i = (y * size + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return data;
}

function createHorizon(scene: Scene) {
  const positions: number[] = [];
  const indices: number[] = [];
  const segments = 56;
  const inner = GROUND_SIZE * 0.5 + 30;
  const outer = inner + 80;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const peak = 12 + Math.abs(Math.sin(a * 3.2)) * 18 + Math.abs(Math.sin(a * 8.5)) * 7;
    const c = Math.cos(a);
    const s = Math.sin(a);
    positions.push(c * outer, -4, s * outer, c * inner, peak, s * inner);
  }
  for (let i = 0; i < segments; i++) {
    const base = i * 2;
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }
  const mesh = new Mesh('mountains', scene);
  mesh.isPickable = false;
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  const material = new PBRMaterial('mountain', scene);
  material.albedoColor = new Color3(0.55, 0.58, 0.64);
  material.roughness = 0.95;
  material.metallic = 0;
  material.emissiveColor = new Color3(0.08, 0.1, 0.14);
  mesh.material = material;
}

function createBattleSmoke(scene: Scene) {
  const anchor = new Vector3(140, terrainHeight(140, 80) + 1, 80);
  const light = new PointLight('battleFire', anchor.add(new Vector3(0, 4, 0)), scene);
  light.diffuse = new Color3(1, 0.45, 0.12);
  light.intensity = 40;
  light.range = 36;

  const fire = new ParticleSystem('horizonFire', 80, scene);
  fire.particleTexture = getSoftParticleTexture(scene);
  fire.emitter = anchor;
  fire.minEmitBox = new Vector3(-1.5, 0, -1.5);
  fire.maxEmitBox = new Vector3(1.5, 0.4, 1.5);
  fire.color1 = new Color4(1, 0.65, 0.15, 1);
  fire.color2 = new Color4(1, 0.25, 0.05, 0.8);
  fire.colorDead = new Color4(0.15, 0.08, 0.05, 0);
  fire.minSize = 0.8;
  fire.maxSize = 2.4;
  fire.minLifeTime = 0.4;
  fire.maxLifeTime = 0.9;
  fire.emitRate = 40;
  fire.direction1 = new Vector3(-0.6, 2, -0.6);
  fire.direction2 = new Vector3(0.6, 5, 0.6);
  fire.minEmitPower = 1;
  fire.maxEmitPower = 2.5;
  fire.updateSpeed = 0.016;
  fire.start();

  const smoke = new ParticleSystem('horizonSmoke', 40, scene);
  smoke.particleTexture = getSoftParticleTexture(scene);
  smoke.emitter = anchor.add(new Vector3(0, 2, 0));
  smoke.color1 = new Color4(0.25, 0.22, 0.2, 0.35);
  smoke.color2 = new Color4(0.1, 0.1, 0.1, 0.15);
  smoke.colorDead = new Color4(0.05, 0.05, 0.05, 0);
  smoke.minSize = 2;
  smoke.maxSize = 5;
  smoke.minLifeTime = 1.2;
  smoke.maxLifeTime = 2.4;
  smoke.emitRate = 8;
  smoke.direction1 = new Vector3(-0.4, 1.5, -0.4);
  smoke.direction2 = new Vector3(0.8, 3, 0.4);
  smoke.minEmitPower = 0.6;
  smoke.maxEmitPower = 1.4;
  smoke.updateSpeed = 0.016;
  smoke.start();
}

function createBanners(scene: Scene) {
  const tex = new DynamicTexture('bannerTex', { width: 256, height: 384 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = '#163a86';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#d6b25e';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 224, 352);
  ctx.fillStyle = '#e6c36a';
  ctx.beginPath();
  ctx.moveTo(128, 70);
  ctx.lineTo(196, 210);
  ctx.lineTo(128, 170);
  ctx.lineTo(60, 210);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(108, 190, 40, 120);
  tex.update();

  const mat = new StandardMaterial('bannerMat', scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.backFaceCulling = false;
  mat.specularColor = Color3.Black();

  for (const x of [-6.2, 6.2]) {
    const banner = MeshBuilder.CreatePlane(`banner-${x}`, { width: 2.4, height: 3.6 }, scene);
    banner.position.set(x, terrainHeight(x, 165) + 6.2, 165.2);
    banner.material = mat;
    banner.isPickable = false;
  }
}
