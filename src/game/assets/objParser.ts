export interface ObjSoup {
  pos: number[];
  nrm: number[];
}

export function emptySoup(): ObjSoup {
  return { pos: [], nrm: [] };
}

/** Copy without spreading. Large meshes blow the stack if passed as push arguments. */
export function appendSoup(target: ObjSoup, source: ObjSoup) {
  const pos = source.pos;
  const nrm = source.nrm;
  for (let i = 0; i < pos.length; i++) target.pos.push(pos[i]);
  for (let i = 0; i < nrm.length; i++) target.nrm.push(nrm[i]);
}

function cornerIndex(raw: number, length: number) {
  return raw < 0 ? length + raw : raw - 1;
}

function parseCorner(token: string) {
  const parts = token.split('/');
  return {
    v: Number(parts[0]),
    n: parts.length > 2 && parts[2] ? Number(parts[2]) : 0,
  };
}

export function parseObjGroups(
  source: string,
  options?: {
    include?: (group: string) => boolean;
    mapVertex?: (x: number, y: number, z: number) => { x: number; y: number; z: number };
    mapNormal?: (x: number, y: number, z: number) => { x: number; y: number; z: number };
    faceStep?: number;
  },
) {
  const include = options?.include;
  const mapVertex = options?.mapVertex;
  const mapNormal = options?.mapNormal;
  const faceStep = Math.max(1, options?.faceStep ?? 1);

  const positions: number[][] = [];
  const normals: number[][] = [];
  const groups = new Map<string, ObjSoup>();
  let group = 'default';
  let faceIndex = 0;

  const lines = source.split(/\r?\n/);
  for (const line of lines) {
    if (line.startsWith('v ')) {
      const [x, y, z] = line.slice(2).trim().split(/\s+/).map(Number);
      positions.push([x, y, z]);
      continue;
    }
    if (line.startsWith('vn ')) {
      const [x, y, z] = line.slice(3).trim().split(/\s+/).map(Number);
      normals.push([x, y, z]);
      continue;
    }
    if (line.startsWith('g ')) {
      group = line.slice(2).trim() || 'default';
      continue;
    }
    if (!line.startsWith('f ')) continue;
    if (include && !include(group)) continue;
    faceIndex++;
    if (faceStep > 1 && faceIndex % faceStep !== 0) continue;

    let soup = groups.get(group);
    if (!soup) {
      soup = emptySoup();
      groups.set(group, soup);
    }

    const tokens = line.slice(2).trim().split(/\s+/);
    const corners = tokens.map((token) => {
      const ref = parseCorner(token);
      const p = positions[cornerIndex(ref.v, positions.length)];
      const n = ref.n ? normals[cornerIndex(ref.n, normals.length)] : [0, 1, 0];
      const vp = mapVertex ? mapVertex(p[0], p[1], p[2]) : { x: p[0], y: p[1], z: p[2] };
      const vn = mapNormal ? mapNormal(n[0], n[1], n[2]) : { x: n[0], y: n[1], z: n[2] };
      return { ...vp, nx: vn.x, ny: vn.y, nz: vn.z };
    });
    for (let i = 1; i < corners.length - 1; i++) {
      for (const c of [corners[0], corners[i], corners[i + 1]]) {
        soup.pos.push(c.x, c.y, c.z);
        soup.nrm.push(c.nx, c.ny, c.nz);
      }
    }
  }
  return groups;
}

export function soupAabb(pos: ArrayLike<number>) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = pos[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max };
}

export function bakeSoup(
  soup: ObjSoup,
  cx: number,
  cy: number,
  cz: number,
  scale: number,
) {
  const pos = new Float32Array(soup.pos.length);
  const nrm = new Float32Array(soup.nrm.length);
  for (let i = 0; i < soup.pos.length; i += 3) {
    pos[i] = (soup.pos[i] - cx) * scale;
    pos[i + 1] = (soup.pos[i + 1] - cy) * scale;
    pos[i + 2] = (soup.pos[i + 2] - cz) * scale;
    nrm[i] = soup.nrm[i];
    nrm[i + 1] = soup.nrm[i + 1];
    nrm[i + 2] = soup.nrm[i + 2];
  }
  return { pos, nrm };
}
