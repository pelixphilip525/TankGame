import {
  Color3,
  Constants,
  DynamicTexture,
  Mesh,
  PBRMaterial,
  Scene,
  TransformNode,
  VertexData,
} from '@babylonjs/core';
import tankObjUrl from '../../assets/tank.obj?url';
import { appendSoup, bakeSoup, emptySoup, parseObjGroups, soupAabb, type ObjSoup } from '../assets/objParser';
import type { Team } from './Tank';

/** Longest ground-plane dimension after the model is sat on Y-up / +Z-forward. */
const TARGET_LENGTH = 4.8;

const HULL_GROUPS = new Set(['DrawCall_1245']);
const TURRET_GROUPS = new Set(['DrawCall_1244', 'DrawCall_1301']);
const CENTER_GROUPS = new Set([...HULL_GROUPS, ...TURRET_GROUPS]);
const RIGHT_TRACK = 'DrawCall_1251';
const LEFT_TRACK = 'DrawCall_1252';
const BARREL_SOURCE_Y = 12.72;

/** Factory olive of the T-90 mesh. Team identity is a marking, not a repaint. */
// const HULL_COLOR = new Color3(0.38, 0.4, 0.26);
// const BARREL_COLOR = new Color3(0.3, 0.32, 0.21);
// const TRACK_COLOR = new Color3(0.16, 0.15, 0.13);

// Muted military olive — kept dark under the bright sky lighting
const HULL_COLOR = new Color3(0.18, 0.24, 0.14);
const BARREL_COLOR = HULL_COLOR;
const TRACK_COLOR = new Color3(0.12, 0.11, 0.1);
// const TRACK_COLOR  = new Color3(0.48, 0.58, 0.75);

interface Box {
  min: number[];
  max: number[];
}

interface CachedModel {
  hullPos: Float32Array;
  hullNrm: Float32Array;
  turretPos: Float32Array;
  turretNrm: Float32Array;
  barrelPos: Float32Array;
  barrelNrm: Float32Array;
  trackPos: Float32Array;
  trackNrm: Float32Array;
  trackUv: Float32Array;
  trackSourceSize: { x: number; y: number; z: number };
  rightTrack: Box;
  leftTrack: Box;
  turretPivot: { x: number; y: number; z: number };
  turretTop: number;
  barrelMount: { x: number; y: number; z: number };
  muzzle: { x: number; y: number; z: number };
  exhaust: { x: number; y: number; z: number };
  height: number;
  halfLength: number;
  halfWidth: number;
  hullTop: number;
}

const cacheByScene = new WeakMap<Scene, { model: CachedModel; trackSource: Mesh; tread: DynamicTexture }>();
let geometryPromise: Promise<CachedModel> | null = null;

function recenter(mesh: { pos: Float32Array }, pivot: { x: number; y: number; z: number }) {
  for (let i = 0; i < mesh.pos.length; i += 3) {
    mesh.pos[i] -= pivot.x;
    mesh.pos[i + 1] -= pivot.y;
    mesh.pos[i + 2] -= pivot.z;
  }
}

function pushFan(
  soup: ObjSoup,
  tokens: string[],
  positions: number[][],
  normals: number[][],
) {
  const corners = tokens.map((token) => {
    const parts = token.split('/');
    const vi = Number(parts[0]);
    const ni = parts.length > 2 && parts[2] ? Number(parts[2]) : 0;
    const p = positions[vi < 0 ? positions.length + vi : vi - 1];
    const n = ni ? normals[ni < 0 ? normals.length + ni : ni - 1] : [0, 0, 1];
    return {
      x: p[0],
      y: p[2],
      z: -p[1],
      nx: n[0],
      ny: n[2],
      nz: -n[1],
    };
  });
  for (let i = 1; i < corners.length - 1; i++) {
    for (const c of [corners[0], corners[i], corners[i + 1]]) {
      soup.pos.push(c.x, c.y, c.z);
      soup.nrm.push(c.nx, c.ny, c.nz);
    }
  }
}

async function fetchText(url: string, label: string) {
  let res: Response;
  try {
    res = await fetch(url);
  } catch (error) {
    const why = error instanceof Error ? error.message : 'network error';
    throw new Error(`Failed to load ${label} from ${url} (${why})`);
  }
  if (!res.ok) throw new Error(`Failed to load ${label} (${res.status})`);
  return res.text();
}

async function loadGeometry(): Promise<CachedModel> {
  const tankSource = await fetchText(tankObjUrl, 'tank.obj');
  // tank_chain.obj is ~29MB and stalls Vercel boots; hull side plates stay as the production track.
  let trackSource = '';
  if (import.meta.env.DEV) {
    try {
      const { default: trackObjUrl } = await import('../../assets/tank_chain.obj?url');
      trackSource = await fetchText(trackObjUrl, 'tank_chain.obj');
    } catch (error) {
      console.warn('tank_chain.obj unavailable, tracks will use hull geometry', error);
    }
  }

  const hull = emptySoup();
  const turret = emptySoup();
  const barrel = emptySoup();
  const rightTrack = emptySoup();
  const leftTrack = emptySoup();

  const positions: number[][] = [];
  const normals: number[][] = [];
  let group = '';
  for (const line of tankSource.split(/\r?\n/)) {
    if (line.startsWith('v ')) {
      positions.push(line.slice(2).trim().split(/\s+/).map(Number));
      continue;
    }
    if (line.startsWith('vn ')) {
      normals.push(line.slice(3).trim().split(/\s+/).map(Number));
      continue;
    }
    if (line.startsWith('g ')) {
      group = line.slice(2).trim();
      continue;
    }
    if (!line.startsWith('f ')) continue;
    const tokens = line.slice(2).trim().split(/\s+/);
    if (group === RIGHT_TRACK) {
      pushFan(rightTrack, tokens, positions, normals);
      continue;
    }
    if (group === LEFT_TRACK) {
      pushFan(leftTrack, tokens, positions, normals);
      continue;
    }
    if (!CENTER_GROUPS.has(group)) continue;

    const sourceY =
      tokens.reduce((sum, token) => {
        const raw = Number(token.split('/')[0]);
        const idx = raw < 0 ? positions.length + raw : raw - 1;
        return sum + positions[idx][1];
      }, 0) / tokens.length;

    let soup: ObjSoup = hull;
    if (group === 'DrawCall_1244' && sourceY < BARREL_SOURCE_Y) soup = barrel;
    else if (TURRET_GROUPS.has(group)) soup = turret;
    pushFan(soup, tokens, positions, normals);
  }

  const allPos = hull.pos.concat(turret.pos, barrel.pos);
  const bounds = soupAabb(allPos);
  const scale = TARGET_LENGTH / (bounds.max[2] - bounds.min[2]);
  const cx = (bounds.min[0] + bounds.max[0]) / 2;
  const cz = (bounds.min[2] + bounds.max[2]) / 2;
  const minY = bounds.min[1];

  const hullMesh = bakeSoup(hull, cx, minY, cz, scale);
  const turretMesh = bakeSoup(turret, cx, minY, cz, scale);
  const barrelMesh = bakeSoup(barrel, cx, minY, cz, scale);
  const rightBox = soupAabb(bakeSoup(rightTrack, cx, minY, cz, scale).pos);
  const leftBox = soupAabb(bakeSoup(leftTrack, cx, minY, cz, scale).pos);

  const turretBox = soupAabb(turretMesh.pos);
  const pivot = {
    x: (turretBox.min[0] + turretBox.max[0]) / 2,
    y: turretBox.min[1],
    z: (turretBox.min[2] + turretBox.max[2]) / 2,
  };
  recenter(turretMesh, pivot);
  recenter(barrelMesh, pivot);
  // The tube already meets the turret. Keep that joint: shift vertices so the
  // breech is the local origin, then put the node back on the same point.
  const barrelBox = soupAabb(barrelMesh.pos);
  const breechX = (barrelBox.min[0] + barrelBox.max[0]) / 2;
  const breechY = (barrelBox.min[1] + barrelBox.max[1]) / 2;
  const breechZ = barrelBox.min[2];
  for (let i = 0; i < barrelMesh.pos.length; i += 3) {
    barrelMesh.pos[i] -= breechX;
    barrelMesh.pos[i + 1] -= breechY;
    barrelMesh.pos[i + 2] -= breechZ;
  }
  const barrelMount = { x: breechX, y: breechY, z: breechZ };

  let muzzleX = 0;
  let muzzleY = 0;
  let muzzleZ = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < barrelMesh.pos.length; i += 3) {
    if (barrelMesh.pos[i + 2] > muzzleZ) {
      muzzleZ = barrelMesh.pos[i + 2];
      muzzleX = barrelMesh.pos[i];
      muzzleY = barrelMesh.pos[i + 1];
    }
  }

  let trackMesh = { pos: new Float32Array(0), nrm: new Float32Array(0) };
  let fitted = { min: [0, 0, 0], max: [0.01, 0.01, 0.01] };
  let trackUv = new Float32Array(0);
  if (trackSource) {
    const trackGroups = parseObjGroups(trackSource, {
      include: (name) => name !== 'default',
      faceStep: 2,
      mapVertex: (x, y, z) => ({ x: z, y, z: x }),
      mapNormal: (x, y, z) => ({ x: z, y, z: x }),
    });
    const trackSoup = emptySoup();
    for (const soup of trackGroups.values()) appendSoup(trackSoup, soup);
    if (trackSoup.pos.length) {
      const trackBounds = soupAabb(trackSoup.pos);
      trackMesh = bakeSoup(
        trackSoup,
        (trackBounds.min[0] + trackBounds.max[0]) / 2,
        (trackBounds.min[1] + trackBounds.max[1]) / 2,
        (trackBounds.min[2] + trackBounds.max[2]) / 2,
        1,
      );
      fitted = soupAabb(trackMesh.pos);
      trackUv = new Float32Array((trackMesh.pos.length / 3) * 2);
      const midY = (fitted.min[1] + fitted.max[1]) / 2;
      const spanZ = Math.max(0.001, fitted.max[2] - fitted.min[2]);
      const spanY = Math.max(0.001, fitted.max[1] - fitted.min[1]);
      for (let v = 0, i = 0; i < trackMesh.pos.length; i += 3, v += 2) {
        const along = (trackMesh.pos[i + 2] - fitted.min[2]) / spanZ;
        const up = (trackMesh.pos[i + 1] - fitted.min[1]) / spanY;
        // Bottom run is parameterized backward so one scroll orbits the loop.
        trackUv[v] = trackMesh.pos[i + 1] >= midY ? along : 1 - along;
        trackUv[v + 1] = up;
      }
    }
  }

  const hullBox = soupAabb(hullMesh.pos);
  const height = Math.max(
    soupAabb(turretMesh.pos).max[1] + pivot.y,
    soupAabb(barrelMesh.pos).max[1] + pivot.y,
    hullBox.max[1],
  );

  return {
    hullPos: hullMesh.pos,
    hullNrm: hullMesh.nrm,
    turretPos: turretMesh.pos,
    turretNrm: turretMesh.nrm,
    barrelPos: barrelMesh.pos,
    barrelNrm: barrelMesh.nrm,
    trackPos: trackMesh.pos,
    trackNrm: trackMesh.nrm,
    trackUv,
    trackSourceSize: {
      x: fitted.max[0] - fitted.min[0],
      y: fitted.max[1] - fitted.min[1],
      z: fitted.max[2] - fitted.min[2],
    },
    rightTrack: rightBox,
    leftTrack: leftBox,
    turretPivot: pivot,
    turretTop: soupAabb(turretMesh.pos).max[1],
    barrelMount,
    muzzle: { x: muzzleX, y: muzzleY, z: muzzleZ },
    exhaust: { x: 0, y: Math.max(0.35, hullBox.max[1] * 0.55), z: hullBox.min[2] + 0.12 },
    height,
    halfLength: (hullBox.max[2] - hullBox.min[2]) / 2,
    halfWidth: (hullBox.max[0] - hullBox.min[0]) / 2,
    hullTop: hullBox.max[1],
  };
}

function applyGeometry(mesh: Mesh, positions: Float32Array, normals: Float32Array, uvs?: Float32Array) {
  const vd = new VertexData();
  vd.positions = new Float32Array(positions);
  vd.normals = new Float32Array(normals);
  if (uvs) vd.uvs = new Float32Array(uvs);
  const indices = new Uint32Array(positions.length / 3);
  for (let i = 0; i < indices.length; i++) indices[i] = i;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.refreshBoundingInfo();
}

function paint(scene: Scene, name: string, color: Color3, roughness: number, metallic: number, doubleSide = false) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = color;
  material.roughness = roughness;
  material.metallic = metallic;
  material.environmentIntensity = 0.45;
  if (doubleSide) {
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
  }
  return material;
}

function decorate(mesh: Mesh, parent: TransformNode) {
  mesh.parent = parent;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
}

function treadTexture(scene: Scene) {
  const tex = new DynamicTexture('treadTex', { width: 256, height: 64 }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#2a2724';
  ctx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    ctx.fillStyle = i % 2 === 0 ? '#4a453e' : '#1a1816';
    ctx.fillRect(x + 2, 6, 26, 52);
    ctx.fillStyle = '#6a6258';
    ctx.fillRect(x + 6, 14, 18, 4);
    ctx.fillRect(x + 6, 30, 18, 4);
    ctx.fillRect(x + 6, 46, 18, 4);
  }
  tex.update();
  tex.wrapU = Constants.TEXTURE_WRAP_ADDRESSMODE;
  tex.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  tex.uScale = 9;
  return tex;
}

function sharedTracks(scene: Scene, model: CachedModel) {
  let entry = cacheByScene.get(scene);
  if (entry) return entry;
  const trackSource = new Mesh('trackSource', scene);
  applyGeometry(trackSource, model.trackPos, model.trackNrm, model.trackUv);
  const material = paint(scene, 'trackShared', TRACK_COLOR, 0.72, 0.55);
  material.backFaceCulling = false;
  const tread = treadTexture(scene);
  material.albedoTexture = tread;
  trackSource.material = material;
  trackSource.isVisible = false;
  trackSource.isPickable = false;
  entry = { model, trackSource, tread };
  cacheByScene.set(scene, entry);
  return entry;
}

function boxSize(box: Box) {
  return {
    x: Math.max(0.05, box.max[0] - box.min[0]),
    y: Math.max(0.05, box.max[1] - box.min[1]),
    z: Math.max(0.05, box.max[2] - box.min[2]),
    cx: (box.min[0] + box.max[0]) / 2,
    cy: (box.min[1] + box.max[1]) / 2,
    cz: (box.min[2] + box.max[2]) / 2,
  };
}

function placeTrack(
  scene: Scene,
  id: string,
  side: number,
  hull: TransformNode,
  source: Mesh,
  material: PBRMaterial,
  model: CachedModel,
  box: Box,
) {
  const fit = boxSize(box);
  const pivot = new TransformNode(`trackPivot-${side}-${id}`, scene);
  pivot.parent = hull;
  pivot.position.set(fit.cx, fit.cy, fit.cz);
  pivot.scaling.set(
    fit.x / model.trackSourceSize.x,
    fit.y / model.trackSourceSize.y,
    fit.z / model.trackSourceSize.z,
  );
  const belt = source.createInstance(`track-${side}-${id}`);
  belt.parent = pivot;
  belt.material = material;
  belt.isPickable = false;
}

export async function createTankModel(scene: Scene, id: string, _team: Team) {
  if (!geometryPromise) geometryPromise = loadGeometry();
  const model = await geometryPromise;
  const shared = sharedTracks(scene, model);

  const hull = new TransformNode(`hull-${id}`, scene);
  const hullMesh = new Mesh(`hull_body-${id}`, scene);
  applyGeometry(hullMesh, model.hullPos, model.hullNrm);
  hullMesh.material = paint(scene, `hull-${id}`, HULL_COLOR, 0.58, 0.08, true);
  decorate(hullMesh, hull);

  const beltMat = paint(scene, `track-${id}`, TRACK_COLOR, 0.7, 0.5);
  beltMat.backFaceCulling = false;
  const tread = treadTexture(scene);
  beltMat.albedoTexture = tread;

  placeTrack(scene, id, 1, hull, shared.trackSource, beltMat, model, model.rightTrack);
  placeTrack(scene, id, -1, hull, shared.trackSource, beltMat, model, model.leftTrack);

  const turret = new TransformNode(`turret-${id}`, scene);
  turret.position.set(model.turretPivot.x, model.turretPivot.y, model.turretPivot.z);
  turret.rotationQuaternion = null;

  const turretMesh = new Mesh(`turret_body-${id}`, scene);
  applyGeometry(turretMesh, model.turretPos, model.turretNrm);
  turretMesh.material = paint(scene, `turret-${id}`, HULL_COLOR, 0.55, 0.1, true);
  decorate(turretMesh, turret);

  const barrel = new TransformNode(`barrel-${id}`, scene);
  barrel.parent = turret;
  barrel.position.set(model.barrelMount.x, model.barrelMount.y, model.barrelMount.z);
  barrel.rotationQuaternion = null;

  const barrelMesh = new Mesh(`barrel_body-${id}`, scene);
  applyGeometry(barrelMesh, model.barrelPos, model.barrelNrm);
  barrelMesh.material = paint(scene, `barrel-${id}`, BARREL_COLOR, 0.58, 0.08, true);
  decorate(barrelMesh, barrel);

  const muzzle = new TransformNode(`muzzle-${id}`, scene);
  muzzle.parent = barrel;
  muzzle.position.set(model.muzzle.x, model.muzzle.y, model.muzzle.z);

  const exhaust = new TransformNode(`exhaust-${id}`, scene);
  exhaust.parent = hull;
  exhaust.position.set(model.exhaust.x, model.exhaust.y, model.exhaust.z);

  return {
    hull,
    turret,
    barrel,
    muzzle,
    exhaust,
    height: model.height,
    tread,
    halfLength: model.halfLength,
    halfWidth: model.halfWidth,
    hullTop: model.hullTop,
  };
}
