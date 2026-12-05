/**
 * Builds the battlefield GLBs used by the game.
 * Geometry is original, modeled to match the supplied sci-fi tank concepts.
 * Run: node scripts/buildAssets.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  Color3,
  Mesh,
  MeshBuilder,
  NullEngine,
  PBRMaterial,
  Scene,
  TransformNode,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { GLTF2Export } from '@babylonjs/serializers';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(rootDir, 'public', 'assets', 'models');
fs.mkdirSync(outDir, { recursive: true });

function pbr(scene, name, color, roughness, metallic, emissive) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = color;
  material.roughness = roughness;
  material.metallic = metallic;
  material.environmentIntensity = 0.65;
  if (emissive) {
    material.emissiveColor = emissive;
    material.emissiveIntensity = 2.4;
  }
  return material;
}

function box(scene, name, width, height, depth, material) {
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  mesh.material = material;
  return mesh;
}

function tube(scene, name, diameter, length, material, tessellation = 16) {
  const mesh = MeshBuilder.CreateCylinder(
    name,
    { diameter, height: length, tessellation },
    scene,
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.material = material;
  return mesh;
}

function place(mesh, parent, x, y, z, rx = 0, ry = 0, rz = 0) {
  mesh.parent = parent;
  mesh.position.set(x, y, z);
  mesh.rotation.x += rx;
  mesh.rotation.y += ry;
  mesh.rotation.z += rz;
  return mesh;
}

function shearTopForward(mesh, amount) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!positions) return mesh;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    minY = Math.min(minY, positions[i]);
    maxY = Math.max(maxY, positions[i]);
  }
  const span = maxY - minY || 1;
  for (let i = 0; i < positions.length; i += 3) {
    const t = (positions[i + 1] - minY) / span;
    positions[i + 2] += amount * t;
  }
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  mesh.createNormals(true);
  return mesh;
}

function mergeNamed(name, meshes, parent, material) {
  const live = meshes.filter(Boolean);
  if (live.length === 0) return null;
  if (live.length === 1) {
    live[0].name = name;
    live[0].parent = parent;
    live[0].material = material;
    return live[0];
  }
  const merged = Mesh.MergeMeshes(live, true, true, undefined, false, true);
  if (!merged) throw new Error(`Failed to merge ${name}`);
  merged.name = name;
  merged.parent = parent;
  merged.material = material;
  return merged;
}

function tankMaterials(scene) {
  return {
    paint: pbr(scene, 'paint', new Color3(0.15, 0.4, 0.84), 0.4, 0.28),
    metal: pbr(scene, 'metal', new Color3(0.68, 0.7, 0.73), 0.34, 0.94),
    dark: pbr(scene, 'dark', new Color3(0.16, 0.17, 0.19), 0.52, 0.82),
    track: pbr(scene, 'track', new Color3(0.12, 0.12, 0.13), 0.62, 0.7),
    rubber: pbr(scene, 'rubber', new Color3(0.07, 0.07, 0.075), 0.78, 0.02),
    glow: pbr(scene, 'glow', new Color3(0.25, 0.9, 1), 0.22, 0.04, new Color3(0.2, 0.85, 1)),
    marker: pbr(scene, 'marker', new Color3(1, 0.16, 0.1), 0.3, 0.04, new Color3(1, 0.12, 0.06)),
    hazard: pbr(scene, 'hazard', new Color3(0.92, 0.62, 0.08), 0.46, 0.12),
    stripe: pbr(scene, 'stripe', new Color3(0.86, 0.9, 0.94), 0.38, 0.18),
  };
}

function buildTrack(scene, name, side, material, parent) {
  const positions = [];
  const indices = [];
  const halfW = 0.26;
  const x = side * 1.38;
  const radius = 0.48;
  const zFront = 1.78;
  const zRear = -1.88;
  const yCenter = 0.5;
  const arcSteps = 7;
  const straightSteps = 12;
  const pts = [];

  for (let i = 0; i <= straightSteps; i++) {
    const t = i / straightSteps;
    pts.push([yCenter - radius, zRear + (zFront - zRear) * t]);
  }
  for (let i = 1; i <= arcSteps; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / arcSteps;
    pts.push([yCenter + Math.sin(a) * radius, zFront + Math.cos(a) * radius]);
  }
  for (let i = 1; i <= straightSteps; i++) {
    const t = i / straightSteps;
    pts.push([yCenter + radius, zFront + (zRear - zFront) * t]);
  }
  for (let i = 1; i < arcSteps; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / arcSteps;
    pts.push([yCenter + Math.sin(a) * radius, zRear + Math.cos(a) * radius]);
  }

  const addQuad = (a, b, c, d) => {
    const base = positions.length / 3;
    for (const p of [a, b, c, d]) positions.push(p[0], p[1], p[2]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const n = pts[(i + 1) % pts.length];
    const dy = n[0] - p[0];
    const dz = n[1] - p[1];
    const len = Math.hypot(dy, dz) || 1;
    let py = dz / len;
    let pz = -dy / len;
    const midY = (p[0] + n[0]) / 2 - yCenter;
    const midZ = (p[1] + n[1]) / 2;
    if (py * midY + pz * midZ < 0) {
      py = -py;
      pz = -pz;
    }
    const tread = i % 2 === 0 ? 0.03 : 0.012;
    const lift = 0.045 + tread;
    const p0 = [x - halfW, p[0], p[1]];
    const p1 = [x + halfW, p[0], p[1]];
    const n0 = [x - halfW, n[0], n[1]];
    const n1 = [x + halfW, n[0], n[1]];
    const po0 = [x - halfW, p[0] + py * lift, p[1] + pz * lift];
    const po1 = [x + halfW, p[0] + py * lift, p[1] + pz * lift];
    const no0 = [x - halfW, n[0] + py * lift, n[1] + pz * lift];
    const no1 = [x + halfW, n[0] + py * lift, n[1] + pz * lift];
    addQuad(po0, no0, no1, po1);
    addQuad(p1, n1, n0, p0);
    addQuad(p1, po1, no1, n1);
    addQuad(po0, p0, n0, no0);
  }

  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.parent = parent;
  material.backFaceCulling = false;
  return mesh;
}

function makeWheel(scene, name, x, y, z, radius, width, tireMat, hubMat, parent) {
  const pivot = new TransformNode(name, scene);
  pivot.parent = parent;
  pivot.position.set(x, y, z);

  const tire = MeshBuilder.CreateCylinder(
    `${name}_tire`,
    { diameter: radius * 2, height: width, tessellation: 18 },
    scene,
  );
  tire.rotation.z = Math.PI / 2;
  tire.parent = pivot;
  tire.material = tireMat;

  const hub = MeshBuilder.CreateCylinder(
    `${name}_hub`,
    { diameter: radius * 0.48, height: width + 0.05, tessellation: 10 },
    scene,
  );
  hub.rotation.z = Math.PI / 2;
  hub.parent = pivot;
  hub.material = hubMat;

  const cap = MeshBuilder.CreateCylinder(
    `${name}_cap`,
    { diameter: radius * 0.22, height: width + 0.1, tessellation: 8 },
    scene,
  );
  cap.rotation.z = Math.PI / 2;
  cap.parent = pivot;
  cap.material = hubMat;
  return pivot;
}

function buildTank(scene) {
  const m = tankMaterials(scene);
  const root = new TransformNode('tank', scene);
  const hull = new TransformNode('hull', scene);
  hull.parent = root;

  const paint = [];
  const metal = [];
  const dark = [];
  const glow = [];
  const marker = [];
  const hazard = [];
  const stripe = [];

  const keep = (mesh, bucket) => {
    mesh.parent = null;
    bucket.push(mesh);
    return mesh;
  };

  keep(place(box(scene, 'lowerHull', 1.62, 0.48, 3.15, m.dark), null, 0, 0.62, -0.05), dark);
  keep(place(box(scene, 'upperHull', 1.78, 0.38, 2.55, m.paint), null, 0, 1.02, -0.12), paint);

  const glacis = box(scene, 'glacis', 1.7, 0.62, 1.15, m.paint);
  shearTopForward(glacis, 0.55);
  keep(place(glacis, null, 0, 0.95, 1.35), paint);

  keep(place(box(scene, 'nose', 1.45, 0.32, 0.42, m.dark), null, 0, 0.5, 1.82), dark);
  keep(place(box(scene, 'rearPlate', 1.55, 0.72, 0.28, m.dark), null, 0, 0.78, -1.72), dark);
  keep(place(box(scene, 'deck', 1.35, 0.1, 1.15, m.dark), null, 0, 1.26, -0.85), dark);
  keep(place(box(scene, 'grille', 0.9, 0.06, 0.7, m.metal), null, 0, 1.32, -0.9), metal);

  for (const side of [-1, 1]) {
    keep(place(box(scene, `skirt_${side}`, 0.1, 0.42, 3.55, m.paint), null, side * 1.16, 0.98, -0.02), paint);
    keep(place(box(scene, `fender_${side}`, 0.48, 0.07, 3.7, m.paint), null, side * 1.18, 1.2, -0.02), paint);
    keep(place(box(scene, `mudFront_${side}`, 0.12, 0.28, 0.08, m.dark), null, side * 1.22, 0.72, 1.95), dark);
    keep(place(box(scene, `mudRear_${side}`, 0.12, 0.28, 0.08, m.dark), null, side * 1.22, 0.72, -2.02), dark);

    keep(place(box(scene, `light_${side}`, 0.16, 0.42, 0.08, m.glow), null, side * 0.48, 0.62, 2.02), glow);
    keep(place(box(scene, `markerF_${side}`, 0.1, 0.1, 0.06, m.marker), null, side * 0.78, 0.95, 1.95), marker);
    keep(place(box(scene, `tail_${side}`, 0.28, 0.16, 0.08, m.marker), null, side * 0.42, 0.95, -1.9), marker);
    keep(place(box(scene, `rearGlow_${side}`, 0.55, 0.08, 0.06, m.glow), null, side * 0.4, 1.18, -1.84), glow);
    keep(place(tube(scene, `exhaust_${side}`, 0.14, 0.38, m.metal, 10), null, side * 0.42, 1.05, -1.95), metal);

    for (let i = 0; i < 8; i++) {
      const z = -1.45 + i * 0.4;
      const matBucket = i % 2 === 0 ? hazard : dark;
      const mat = i % 2 === 0 ? m.hazard : m.dark;
      keep(place(box(scene, `hz_${side}_${i}`, 0.04, 0.1, 0.2, mat), null, side * 1.23, 0.74, z), matBucket);
    }

    const chevA = box(scene, `chevA_${side}`, 0.03, 0.1, 0.55, m.stripe);
    chevA.rotation.x = side > 0 ? 0.7 : -0.7;
    keep(place(chevA, null, side * 1.23, 1.0, 0.15), stripe);
    const chevB = box(scene, `chevB_${side}`, 0.03, 0.1, 0.55, m.stripe);
    chevB.rotation.x = side > 0 ? -0.7 : 0.7;
    keep(place(chevB, null, side * 1.23, 1.0, 0.55), stripe);

    keep(place(box(scene, `hook_${side}`, 0.16, 0.1, 0.16, m.metal), null, side * 0.55, 0.4, 1.95), metal);
  }

  buildTrack(scene, 'track_L', 1, m.track, hull);
  buildTrack(scene, 'track_R', -1, m.track, hull);

  const wheelZ = [-1.15, -0.7, -0.25, 0.2, 0.65, 1.1];
  for (const side of [-1, 1]) {
    wheelZ.forEach((z, index) => {
      makeWheel(scene, `wheel_${side > 0 ? 'L' : 'R'}_${index}`, side * 1.08, 0.5, z, 0.4, 0.32, m.rubber, m.metal, hull);
    });
    makeWheel(scene, `wheel_${side > 0 ? 'L' : 'R'}_idler`, side * 1.08, 0.54, 1.62, 0.42, 0.3, m.rubber, m.metal, hull);
    makeWheel(scene, `wheel_${side > 0 ? 'L' : 'R'}_sprocket`, side * 1.08, 0.54, -1.58, 0.46, 0.34, m.dark, m.metal, hull);
  }

  mergeNamed('hull_paint', paint, hull, m.paint);
  mergeNamed('hull_metal', metal, hull, m.metal);
  mergeNamed('hull_dark', dark, hull, m.dark);
  mergeNamed('hull_glow', glow, hull, m.glow);
  mergeNamed('hull_marker', marker, hull, m.marker);
  mergeNamed('hull_hazard', hazard, hull, m.hazard);
  mergeNamed('hull_stripe', stripe, hull, m.stripe);

  const turret = new TransformNode('turret', scene);
  turret.parent = root;
  turret.position.set(0, 1.28, -0.18);

  const tPaint = [];
  const tMetal = [];
  const tGlow = [];
  const tDark = [];

  const ring = MeshBuilder.CreateCylinder('ring', { diameter: 1.28, height: 0.16, tessellation: 20 }, scene);
  keep(place(ring, null, 0, 0.08, 0), tMetal);

  keep(place(box(scene, 'turretBody', 1.42, 0.48, 1.7, m.paint), null, 0, 0.38, -0.05), tPaint);
  const cheeks = box(scene, 'turretFront', 1.15, 0.4, 0.7, m.paint);
  shearTopForward(cheeks, 0.28);
  keep(place(cheeks, null, 0, 0.42, 0.72), tPaint);
  keep(place(box(scene, 'bustle', 1.25, 0.36, 0.7, m.paint), null, 0, 0.34, -0.95), tPaint);
  keep(place(box(scene, 'rack', 1.05, 0.22, 0.42, m.dark), null, 0, 0.62, -1.05), tDark);
  keep(place(box(scene, 'rearBar', 0.9, 0.08, 0.06, m.glow), null, 0, 0.5, -1.18), tGlow);
  const antenna = tube(scene, 'antenna', 0.035, 0.9, m.metal, 6);
  antenna.rotation.x = 0;
  keep(place(antenna, null, -0.4, 1.15, -0.7), tMetal);
  keep(place(box(scene, 'sideL', 0.22, 0.28, 0.7, m.dark), null, -0.78, 0.4, 0.05), tDark);
  keep(place(box(scene, 'sideR', 0.22, 0.28, 0.7, m.dark), null, 0.78, 0.4, 0.05), tDark);

  keep(place(box(scene, 'sensor', 0.46, 0.22, 0.36, m.dark), null, 0, 0.72, -0.15), tDark);
  const lensL = tube(scene, 'lensL', 0.12, 0.08, m.glow, 12);
  keep(place(lensL, null, -0.12, 0.84, 0.02), tGlow);
  const lensR = tube(scene, 'lensR', 0.12, 0.08, m.glow, 12);
  keep(place(lensR, null, 0.12, 0.84, 0.02), tGlow);
  keep(place(box(scene, 'sensorBar', 0.7, 0.08, 0.08, m.glow), null, 0, 0.48, 1.02), tGlow);
  keep(place(box(scene, 'mantlet', 0.46, 0.36, 0.28, m.dark), null, 0, 0.36, 0.95), tDark);

  const hatch = MeshBuilder.CreateCylinder('hatch', { diameter: 0.42, height: 0.08, tessellation: 12 }, scene);
  keep(place(hatch, null, -0.28, 0.66, -0.35), tMetal);

  mergeNamed('turret_paint', tPaint, turret, m.paint);
  mergeNamed('turret_metal', tMetal, turret, m.metal);
  mergeNamed('turret_dark', tDark, turret, m.dark);
  mergeNamed('turret_glow', tGlow, turret, m.glow);

  const barrel = new TransformNode('barrel', scene);
  barrel.parent = turret;
  barrel.position.set(0, 0.38, 1.05);

  const bMetal = [];
  const bGlow = [];
  keep(place(tube(scene, 'breech', 0.36, 0.42, m.dark, 16), null, 0, 0, 0.2), bMetal);
  keep(place(tube(scene, 'gun', 0.22, 2.55, m.metal, 18), null, 0, 0, 1.6), bMetal);
  keep(place(tube(scene, 'collar', 0.32, 0.16, m.dark, 16), null, 0, 0, 0.62), bMetal);
  keep(place(tube(scene, 'ringGlow', 0.3, 0.08, m.glow, 16), null, 0, 0, 0.48), bGlow);
  keep(place(tube(scene, 'muzzleBrake', 0.34, 0.36, m.dark, 16), null, 0, 0, 2.95), bMetal);

  mergeNamed('barrel_metal', bMetal, barrel, m.metal);
  mergeNamed('barrel_glow', bGlow, barrel, m.glow);

  const muzzle = new TransformNode('muzzle', scene);
  muzzle.parent = barrel;
  muzzle.position.set(0, 0, 3.2);

  const exhaust = new TransformNode('exhaust', scene);
  exhaust.parent = hull;
  exhaust.position.set(0, 0.7, -2.15);

  return root;
}

function buildCrate(scene) {
  const wood = pbr(scene, 'wood', new Color3(0.45, 0.28, 0.13), 0.78, 0.02);
  const band = pbr(scene, 'band', new Color3(0.35, 0.32, 0.28), 0.4, 0.7);
  const root = new TransformNode('crate', scene);
  const body = box(scene, 'crate_body', 1.45, 1.45, 1.45, wood);
  place(body, root, 0, 0.78, 0);
  for (const y of [0.45, 1.1]) {
    place(box(scene, `bandY_${y}`, 1.52, 0.1, 1.52, band), root, 0, y, 0);
  }
  place(box(scene, 'lid', 1.5, 0.08, 1.5, wood), root, 0, 1.54, 0);
  return root;
}

function buildBarrier(scene) {
  const concrete = pbr(scene, 'concrete', new Color3(0.55, 0.54, 0.5), 0.82, 0.04);
  const hazard = pbr(scene, 'hazard', new Color3(0.9, 0.58, 0.08), 0.45, 0.1);
  const root = new TransformNode('barrier', scene);
  const hwBot = 0.42;
  const hwTop = 0.2;
  const height = 1.05;
  const hz = 1.7;
  const positions = [
    -hwBot, 0, -hz, hwBot, 0, -hz, hwTop, height, -hz, -hwTop, height, -hz,
    -hwBot, 0, hz, hwBot, 0, hz, hwTop, height, hz, -hwTop, height, hz,
  ];
  const indices = [
    4, 5, 6, 4, 6, 7, 1, 0, 3, 1, 3, 2, 0, 4, 7, 0, 7, 3, 5, 1, 2, 5, 2, 6, 7, 6, 2, 7, 2, 3, 0, 1, 5, 0, 5, 4,
  ];
  const mesh = new Mesh('barrier_body', scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.material = concrete;
  mesh.parent = root;
  place(box(scene, 'barrier_stripe', 0.06, 0.14, 3.1, hazard), root, hwTop + 0.01, 0.72, 0);
  place(box(scene, 'barrier_stripe2', 0.06, 0.14, 3.1, hazard), root, -hwTop - 0.01, 0.72, 0);
  return root;
}

function buildRock(scene) {
  const stone = pbr(scene, 'stone', new Color3(0.42, 0.4, 0.36), 0.92, 0.02);
  const root = new TransformNode('rock', scene);
  const mesh = MeshBuilder.CreateIcoSphere('rock_body', { radius: 1, subdivisions: 2 }, scene);
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const n = Math.sin(x * 3.1 + z * 2.2) * Math.cos(y * 4.4) * 0.18;
    const flatten = y < 0 ? 0.45 : 1;
    positions[i] = x * (1.15 + n);
    positions[i + 1] = y * (0.72 + n * 0.3) * flatten + 0.15;
    positions[i + 2] = z * (1.05 + n);
  }
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  mesh.createNormals(true);
  mesh.material = stone;
  mesh.parent = root;
  mesh.position.y = 0.15;
  return root;
}

function buildTree(scene) {
  const bark = pbr(scene, 'bark', new Color3(0.32, 0.2, 0.1), 0.9, 0);
  const leafA = pbr(scene, 'foliage', new Color3(0.13, 0.38, 0.16), 0.86, 0);
  const leafB = pbr(scene, 'foliage2', new Color3(0.18, 0.48, 0.2), 0.86, 0);
  const root = new TransformNode('tree', scene);
  const trunk = MeshBuilder.CreateCylinder(
    'trunk',
    { diameterTop: 0.28, diameterBottom: 0.5, height: 1.8, tessellation: 8 },
    scene,
  );
  trunk.material = bark;
  place(trunk, root, 0, 0.9, 0);
  const layers = [
    [2.3, 2.1, 1.7, leafA],
    [3.5, 1.55, 1.45, leafB],
    [4.5, 0.95, 1.15, leafA],
  ];
  for (const [y, radius, height, mat] of layers) {
    const cone = MeshBuilder.CreateCylinder(
      `foliage_${y}`,
      { diameterTop: 0.05, diameterBottom: radius * 2, height, tessellation: 9 },
      scene,
    );
    cone.material = mat;
    place(cone, root, 0, y, 0);
  }
  return root;
}

function buildWall(scene) {
  const stone = pbr(scene, 'stone', new Color3(0.48, 0.46, 0.42), 0.84, 0.06);
  const dark = pbr(scene, 'dark', new Color3(0.22, 0.22, 0.24), 0.7, 0.2);
  const glow = pbr(scene, 'glow', new Color3(0.25, 0.7, 1), 0.3, 0.1, new Color3(0.15, 0.45, 1));
  const root = new TransformNode('wall', scene);
  place(box(scene, 'wall_body', 8, 5.2, 1.7, stone), root, 0, 2.6, 0);
  place(box(scene, 'wall_base', 8.3, 0.7, 2.1, dark), root, 0, 0.35, 0);
  place(box(scene, 'wall_cap', 8.2, 0.28, 2, stone), root, 0, 5.35, 0);
  for (let i = -3; i <= 3; i++) {
    place(box(scene, `merlon_${i}`, 0.7, 0.9, 1.7, stone), root, i * 1.05, 5.9, 0);
  }
  place(box(scene, 'wall_light', 2.2, 0.12, 0.08, glow), root, 0, 3.4, 0.9);
  return root;
}

function buildTower(scene) {
  const stone = pbr(scene, 'stone', new Color3(0.45, 0.44, 0.41), 0.84, 0.06);
  const roof = pbr(scene, 'roof', new Color3(0.18, 0.28, 0.55), 0.45, 0.35);
  const glow = pbr(scene, 'glow', new Color3(0.3, 0.75, 1), 0.25, 0.1, new Color3(0.2, 0.55, 1));
  const root = new TransformNode('tower', scene);
  const shaft = MeshBuilder.CreateCylinder(
    'tower_body',
    { diameter: 5.2, height: 12, tessellation: 10 },
    scene,
  );
  shaft.material = stone;
  place(shaft, root, 0, 6, 0);
  const lip = MeshBuilder.CreateCylinder('tower_lip', { diameter: 6.1, height: 0.6, tessellation: 10 }, scene);
  lip.material = stone;
  place(lip, root, 0, 12.2, 0);
  const cap = MeshBuilder.CreateCylinder(
    'tower_roof',
    { diameterTop: 0.2, diameterBottom: 6.4, height: 2.6, tessellation: 10 },
    scene,
  );
  cap.material = roof;
  place(cap, root, 0, 13.7, 0);
  for (const y of [4.2, 8.2]) {
    place(box(scene, `win_${y}`, 0.7, 1.1, 0.2, glow), root, 0, y, 2.55);
  }
  return root;
}

function buildGate(scene) {
  const stone = pbr(scene, 'stone', new Color3(0.48, 0.46, 0.42), 0.84, 0.06);
  const wood = pbr(scene, 'wood', new Color3(0.28, 0.16, 0.08), 0.8, 0.05);
  const glow = pbr(scene, 'glow', new Color3(0.3, 0.75, 1), 0.25, 0.1, new Color3(0.2, 0.5, 1));
  const root = new TransformNode('gate', scene);
  place(box(scene, 'gate_body_l', 3.2, 6.5, 1.8, stone), root, -4.2, 3.25, 0);
  place(box(scene, 'gate_body_r', 3.2, 6.5, 1.8, stone), root, 4.2, 3.25, 0);
  place(box(scene, 'gate_arch', 5.6, 1.6, 1.9, stone), root, 0, 6.6, 0);
  const doorL = box(scene, 'gate_door_l', 0.16, 3.6, 1.5, wood);
  doorL.rotation.y = 0.9;
  place(doorL, root, -2.15, 1.85, 0.85);
  const doorR = box(scene, 'gate_door_r', 0.16, 3.6, 1.5, wood);
  doorR.rotation.y = -0.9;
  place(doorR, root, 2.15, 1.85, 0.85);
  place(box(scene, 'gate_light', 1.4, 0.12, 0.1, glow), root, 0, 5.5, 1);
  return root;
}

const builders = [
  ['tank.glb', buildTank],
  ['crate.glb', buildCrate],
  ['barrier.glb', buildBarrier],
  ['rock.glb', buildRock],
  ['tree.glb', buildTree],
  ['wall.glb', buildWall],
  ['tower.glb', buildTower],
  ['gate.glb', buildGate],
];

async function exportFile(fileName, builder) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  builder(scene);
  const base = fileName.replace(/\.glb$/, '');
  const data = await GLTF2Export.GLBAsync(scene, base, {
    exportWithoutWaitingForScene: true,
    removeNoopRootNodes: false,
  });
  const key = Object.keys(data.glTFFiles).find((name) => name.endsWith('.glb'));
  if (!key) throw new Error(`No GLB payload for ${fileName}`);
  const payload = data.glTFFiles[key];
  const buffer = Buffer.from(await payload.arrayBuffer());
  if (buffer.toString('utf8', 0, 4) !== 'glTF') {
    throw new Error(`${fileName} is not a GLB`);
  }
  const filePath = path.join(outDir, fileName);
  fs.writeFileSync(filePath, buffer);
  console.log(`${fileName}  ${buffer.length} bytes`);
  scene.dispose();
  engine.dispose();
  return { file: `public/assets/models/${fileName}`, bytes: buffer.length };
}

const manifest = {
  generatedAt: new Date().toISOString(),
  note: 'Original meshes built for this game to match the supplied sci-fi tank concepts. Low-poly CC0 kits (Kenney, Quaternius) were reviewed and not used because their cartoon style conflicts with that direction.',
  assets: [],
};

for (const [file, builder] of builders) {
  const written = await exportFile(file, builder);
  manifest.assets.push({
    name: file.replace('.glb', ''),
    file: written.file,
    license: 'Original — project asset, no third-party restriction',
    source: 'scripts/buildAssets.mjs',
    intendedUse: file.startsWith('tank')
      ? 'Player and enemy tanks. Turret, barrel, muzzle, wheels, and exhaust are separate nodes.'
      : 'Battlefield prop, instanced at runtime.',
    status: 'generated',
    bytes: written.bytes,
  });
}

const manifestPath = path.join(rootDir, 'public', 'assets', 'ASSET_MANIFEST.json');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log('manifest written');
