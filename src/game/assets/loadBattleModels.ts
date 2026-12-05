import { Mesh, MeshBuilder, PBRMaterial, Scene, Color3, VertexData } from '@babylonjs/core';
import { appendSoup, bakeSoup, emptySoup, parseObjGroups, soupAabb } from './objParser';

let missileSource: Mesh | null = null;
let shieldSource: Mesh | null = null;

/** Huge OBJs freeze or fail on Vercel. Keep them for local `vite` only. */
const LOAD_HEAVY_OBJS = import.meta.env.DEV;

function meshFromSoup(scene: Scene, name: string, positions: Float32Array, normals: Float32Array, material: PBRMaterial) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  const indices = new Uint32Array(positions.length / 3);
  for (let i = 0; i < indices.length; i++) indices[i] = i;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  return mesh;
}

async function readObj(url: string, label: string) {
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

function makeMissileFallback(scene: Scene) {
  const material = new PBRMaterial('missileMetal', scene);
  material.albedoColor = new Color3(0.62, 0.64, 0.58);
  material.metallic = 0.72;
  material.roughness = 0.32;
  material.emissiveColor = new Color3(0.18, 0.08, 0.02);
  const mesh = MeshBuilder.CreateCylinder(
    'missileSource',
    { height: 1.9, diameterTop: 0.18, diameterBottom: 0.22, tessellation: 8 },
    scene,
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  return mesh;
}

function makeShieldFallback(scene: Scene) {
  const material = new PBRMaterial('shieldPlate', scene);
  material.albedoColor = new Color3(0.62, 0.84, 1);
  material.emissiveColor = new Color3(0.18, 0.45, 0.85);
  material.metallic = 0.35;
  material.roughness = 0.28;
  material.alpha = 0.62;
  material.backFaceCulling = false;
  material.transparencyMode = 2;
  const mesh = MeshBuilder.CreateDisc('shieldSource', { radius: 3.4, tessellation: 28 }, scene);
  mesh.rotation.x = Math.PI / 2;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.isVisible = false;
  return mesh;
}

/** missile.obj, scaled to a real round instead of a stretched stick. Long axis stays +Z. */
export async function preloadMissile(scene: Scene) {
  if (missileSource) return missileSource;
  if (!LOAD_HEAVY_OBJS) {
    missileSource = makeMissileFallback(scene);
    return missileSource;
  }
  try {
    const { default: missileUrl } = await import('../../assets/missile.obj?url');
    const source = await readObj(missileUrl, 'missile.obj');
    const groups = parseObjGroups(source, { faceStep: 2 });
    const soup = emptySoup();
    for (const part of groups.values()) appendSoup(soup, part);
    const bounds = soupAabb(soup.pos);
    const length = Math.max(0.001, bounds.max[2] - bounds.min[2]);
    const scale = 1.9 / length;
    const baked = bakeSoup(
      soup,
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      (bounds.min[2] + bounds.max[2]) / 2,
      scale,
    );
    const material = new PBRMaterial('missileMetal', scene);
    material.albedoColor = new Color3(0.62, 0.64, 0.58);
    material.metallic = 0.72;
    material.roughness = 0.32;
    material.emissiveColor = new Color3(0.18, 0.08, 0.02);
    missileSource = meshFromSoup(scene, 'missileSource', baked.pos, baked.nrm, material);
  } catch (error) {
    console.warn('missile.obj unavailable, using fallback mesh', error);
    missileSource = makeMissileFallback(scene);
  }
  return missileSource;
}

export function createMissileInstance(name: string) {
  if (!missileSource) return null;
  const mesh = missileSource.createInstance(name);
  mesh.isPickable = false;
  mesh.isVisible = true;
  return mesh;
}

/**
 * shield.obj laid on the ground. The sculpt is thin along Z, so that axis becomes up
 * and the broad face sits on the dirt instead of a sphere around the tank.
 */
export async function preloadShield(scene: Scene) {
  if (shieldSource) return shieldSource;
  if (!LOAD_HEAVY_OBJS) {
    shieldSource = makeShieldFallback(scene);
    return shieldSource;
  }
  try {
    const { default: shieldUrl } = await import('../../assets/shield.obj?url');
    const source = await readObj(shieldUrl, 'shield.obj');
    const groups = parseObjGroups(source, {
      faceStep: 48,
      mapVertex: (x, y, z) => ({ x, y: z, z: -y }),
      mapNormal: (x, y, z) => ({ x, y: z, z: -y }),
    });
    const soup = emptySoup();
    for (const part of groups.values()) appendSoup(soup, part);
    const bounds = soupAabb(soup.pos);
    const span = Math.max(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
    const scale = 7.1 / Math.max(0.001, span);
    const baked = bakeSoup(
      soup,
      (bounds.min[0] + bounds.max[0]) / 2,
      bounds.min[1],
      (bounds.min[2] + bounds.max[2]) / 2,
      scale,
    );
    const material = new PBRMaterial('shieldPlate', scene);
    material.albedoColor = new Color3(0.62, 0.84, 1);
    material.emissiveColor = new Color3(0.18, 0.45, 0.85);
    material.metallic = 0.35;
    material.roughness = 0.28;
    material.alpha = 0.62;
    material.backFaceCulling = false;
    material.transparencyMode = 2;
    shieldSource = meshFromSoup(scene, 'shieldSource', baked.pos, baked.nrm, material);
  } catch (error) {
    console.warn('shield.obj unavailable, using fallback mesh', error);
    shieldSource = makeShieldFallback(scene);
  }
  return shieldSource;
}

export function resetBattleModels() {
  missileSource = null;
  shieldSource = null;
}

export function createShieldInstance(name: string) {
  if (!shieldSource) return null;
  const mesh = shieldSource.clone(name);
  if (!mesh) return null;
  mesh.isVisible = true;
  mesh.isPickable = false;
  mesh.setEnabled(false);
  return mesh;
}
