import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  TransformNode,
  Vector3,
  VertexData,
} from '@babylonjs/core';
import treeObjUrl from '../../assets/tree.obj?url';
import { bakeSoup, parseObjGroups, soupAabb } from '../assets/objParser';

export interface PlacedProp {
  root: TransformNode;
  colliders: Mesh[];
  groundOffset?: number;
}

let treeGeometry: Promise<{ name: string; pos: Float32Array; nrm: Float32Array }[]> | null = null;

function solid(scene: Scene, name: string, color: Color3, roughness: number, metallic: number) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = color;
  material.roughness = roughness;
  material.metallic = metallic;
  material.environmentIntensity = 0.4;
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  return material;
}

function decorate(mesh: Mesh, parent: TransformNode) {
  mesh.parent = parent;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
}

function applyGeometry(mesh: Mesh, positions: Float32Array, normals: Float32Array) {
  const vd = new VertexData();
  vd.positions = new Float32Array(positions);
  vd.normals = new Float32Array(normals);
  const indices = new Uint32Array(positions.length / 3);
  for (let i = 0; i < indices.length; i++) indices[i] = i;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  mesh.refreshBoundingInfo();
}

async function loadTrees() {
  if (!treeGeometry) {
    treeGeometry = fetch(treeObjUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load tree.obj (${res.status})`);
        return res.text();
      })
      .then((source) => {
        const groups = parseObjGroups(source, {
          include: (name) => /SM_FreeTree/i.test(name),
        });
        const baked: { name: string; pos: Float32Array; nrm: Float32Array }[] = [];
        for (const [name, soup] of groups) {
          if (!soup.pos.length) continue;
          const box = soupAabb(soup.pos);
          const height = box.max[1] - box.min[1];
          const scale = 7.2 / Math.max(1, height);
          const mesh = bakeSoup(
            soup,
            (box.min[0] + box.max[0]) / 2,
            box.min[1],
            (box.min[2] + box.max[2]) / 2,
            scale,
          );
          baked.push({ name, pos: mesh.pos, nrm: mesh.nrm });
        }
        return baked;
      });
  }
  return treeGeometry;
}

export async function createTimber(scene: Scene, id: string, variant: number) {
  const trees = await loadTrees();
  const geo = trees[Math.abs(variant) % trees.length];
  const root = new TransformNode(`timber-${id}`, scene);
  const bark = new PBRMaterial(`bark-${id}`, scene);
  bark.albedoColor = new Color3(0.28, 0.18, 0.1);
  bark.roughness = 0.92;
  bark.metallic = 0;
  const leaf = new PBRMaterial(`leaf-${id}`, scene);
  leaf.albedoColor = new Color3(0.18, 0.38, 0.16);
  leaf.roughness = 0.88;
  leaf.metallic = 0;
  const box = soupAabb(geo.pos);
  const trunkTop = box.min[1] + (box.max[1] - box.min[1]) * 0.22;
  const trunkPos: number[] = [];
  const trunkNrm: number[] = [];
  const leafPos: number[] = [];
  const leafNrm: number[] = [];
  for (let i = 0; i < geo.pos.length; i += 9) {
    const y = (geo.pos[i + 1] + geo.pos[i + 4] + geo.pos[i + 7]) / 3;
    const destPos = y < trunkTop ? trunkPos : leafPos;
    const destNrm = y < trunkTop ? trunkNrm : leafNrm;
    for (let k = 0; k < 9; k++) {
      destPos.push(geo.pos[i + k]);
      destNrm.push(geo.nrm[i + k]);
    }
  }
  const colliders: Mesh[] = [];
  if (trunkPos.length) {
    const trunk = new Mesh(`timber_trunk-${id}`, scene);
    applyGeometry(trunk, new Float32Array(trunkPos), new Float32Array(trunkNrm));
    trunk.material = bark;
    decorate(trunk, root);
  }
  if (leafPos.length) {
    const canopy = new Mesh(`timber_leaf-${id}`, scene);
    applyGeometry(canopy, new Float32Array(leafPos), new Float32Array(leafNrm));
    canopy.material = leaf;
    decorate(canopy, root);
  }
  return { root, colliders };
}

function extrude(scene: Scene, name: string, profile: number[][], length: number) {
  const half = length / 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const n = profile.length;
  const push = (x: number, y: number, z: number) => {
    positions.push(x, y, z);
    return positions.length / 3 - 1;
  };
  const cap = (z: number, flip: boolean) => {
    const ids = profile.map(([y, x]) => push(x, y, z));
    for (let i = 1; i < n - 1; i++) {
      indices.push(ids[0], flip ? ids[i + 1] : ids[i], flip ? ids[i] : ids[i + 1]);
    }
  };
  cap(-half, false);
  cap(half, true);
  for (let i = 0; i < n; i++) {
    const [y0, x0] = profile[i];
    const [y1, x1] = profile[(i + 1) % n];
    const a = push(x0, y0, -half);
    const b = push(x1, y1, -half);
    const c = push(x1, y1, half);
    const d = push(x0, y0, half);
    indices.push(a, b, c, a, c, d);
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.refreshBoundingInfo();
  return mesh;
}

export function createJerseyBarrier(scene: Scene, id: string): PlacedProp {
  const root = new TransformNode(`barrier-${id}`, scene);
  const mat = solid(scene, `concrete-${id}`, new Color3(0.62, 0.63, 0.6), 0.9, 0.02);
  const body = extrude(
    scene,
    `barrier_body-${id}`,
    [
      [0, -0.46],
      [0, 0.46],
      [0.22, 0.4],
      [1.05, 0.16],
      [1.05, -0.16],
      [0.22, -0.4],
    ],
    2.7,
  );
  body.material = mat;
  decorate(body, root);
  const steel = solid(scene, `barrierSteel-${id}`, new Color3(0.16, 0.17, 0.18), 0.45, 0.7);
  for (const x of [-0.7, 0.7]) {
    const handle = MeshBuilder.CreateTorus(
      `barrier_handle-${id}-${x}`,
      { diameter: 0.22, thickness: 0.028, tessellation: 12 },
      scene,
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 1.12, x);
    handle.scaling.y = 0.55;
    handle.material = steel;
    decorate(handle, root);
  }
  return { root, colliders: [body] };
}

export function createHedgehog(scene: Scene, id: string): PlacedProp {
  const root = new TransformNode(`hedgehog-${id}`, scene);
  const mat = solid(scene, `hedgehog-${id}`, new Color3(0.22, 0.24, 0.26), 0.42, 0.72);
  const dirs = [new Vector3(1, 1, 1), new Vector3(1, -1, -1), new Vector3(-1, 1, -1)].map((dir) => dir.normalize());
  let lowest = Infinity;
  for (const dir of dirs) lowest = Math.min(lowest, -Math.abs(dir.y) * 1.175);
  const lift = -lowest + 0.06;
  const beams: Mesh[] = [];
  for (const dir of dirs) {
    const beam = MeshBuilder.CreateBox(`hedgehog_beam-${id}-${beams.length}`, { width: 2.35, height: 0.12, depth: 0.12 }, scene);
    const axis = Vector3.Cross(Vector3.Right(), dir);
    const angle = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(Vector3.Right(), dir))));
    beam.rotationQuaternion = axis.lengthSquared() < 1e-6
      ? Quaternion.Identity()
      : Quaternion.RotationAxis(axis.normalize(), angle);
    beam.position.y = lift;
    beam.material = mat;
    decorate(beam, root);
    beams.push(beam);
  }
  return { root, colliders: beams };
}

export function createGabion(scene: Scene, id: string): PlacedProp {
  const root = new TransformNode(`gabion-${id}`, scene);
  const fillMat = solid(scene, `gabionFill-${id}`, new Color3(0.45, 0.4, 0.32), 0.95, 0);
  const wireMat = solid(scene, `gabionWire-${id}`, new Color3(0.12, 0.12, 0.13), 0.35, 0.85);
  const fill = MeshBuilder.CreateBox(`gabion_body-${id}`, { width: 1.35, height: 1.15, depth: 1.35 }, scene);
  fill.position.y = 0.62;
  fill.material = fillMat;
  decorate(fill, root);
  const w = 1.48;
  const h = 1.28;
  for (const face of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = 0.12 + i * 0.28;
      const bar = MeshBuilder.CreateBox(`gabion_h-${id}-${face}-${i}`, { width: w, height: 0.035, depth: 0.035 }, scene);
      bar.position.set(0, y, face * 0.72);
      bar.material = wireMat;
      decorate(bar, root);
      const barZ = MeshBuilder.CreateBox(`gabion_hz-${id}-${face}-${i}`, { width: 0.035, height: 0.035, depth: w }, scene);
      barZ.position.set(face * 0.72, y, 0);
      barZ.material = wireMat;
      decorate(barZ, root);
    }
    for (let i = 0; i < 5; i++) {
      const x = -0.6 + i * 0.3;
      const post = MeshBuilder.CreateBox(`gabion_v-${id}-${face}-${i}`, { width: 0.035, height: h, depth: 0.035 }, scene);
      post.position.set(x, 0.64, face * 0.72);
      post.material = wireMat;
      decorate(post, root);
      const postZ = MeshBuilder.CreateBox(`gabion_vz-${id}-${face}-${i}`, { width: 0.035, height: h, depth: 0.035 }, scene);
      postZ.position.set(face * 0.72, 0.64, x);
      postZ.material = wireMat;
      decorate(postZ, root);
    }
  }
  return { root, colliders: [fill] };
}

export function createBarbedWire(scene: Scene, id: string): PlacedProp {
  const root = new TransformNode(`wire-${id}`, scene);
  const mat = solid(scene, `wire-${id}`, new Color3(0.18, 0.18, 0.19), 0.32, 0.9);
  const path: Vector3[] = [];
  const turns = 7;
  const coils = 56;
  for (let i = 0; i <= coils; i++) {
    const t = i / coils;
    const a = t * Math.PI * 2 * turns;
    path.push(new Vector3((t - 0.5) * 3.6, 0.46 + Math.sin(a) * 0.4, Math.cos(a) * 0.4));
  }
  const coil = MeshBuilder.CreateTube(`wire_coil-${id}`, { path, radius: 0.045, tessellation: 6, cap: 0 }, scene);
  coil.material = mat;
  decorate(coil, root);
  for (let i = 0; i < turns * 2; i++) {
    const t = (i + 0.5) / (turns * 2);
    const a = t * Math.PI * 2 * turns;
    const barb = MeshBuilder.CreateBox(`wire_barb-${id}-${i}`, { width: 0.16, height: 0.035, depth: 0.035 }, scene);
    barb.position.set((t - 0.5) * 3.6, 0.46 + Math.sin(a) * 0.4, Math.cos(a) * 0.4);
    barb.rotation.y = a;
    barb.material = mat;
    decorate(barb, root);
  }
  for (const x of [-1.55, 1.55]) {
    const post = MeshBuilder.CreateCylinder(`wire_post-${id}-${x}`, { diameter: 0.06, height: 0.85, tessellation: 8 }, scene);
    post.position.set(x, 0.42, 0);
    post.material = mat;
    decorate(post, root);
  }
  const blocker = MeshBuilder.CreateBox(`wire_body-${id}`, { width: 3.4, height: 0.7, depth: 0.7 }, scene);
  blocker.position.y = 0.38;
  blocker.isVisible = false;
  blocker.parent = root;
  return { root, colliders: [blocker] };
}
