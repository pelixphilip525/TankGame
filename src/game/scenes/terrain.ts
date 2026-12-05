/** Ground mesh width. Larger than the playable square so the edge stays out of view. */
export const GROUND_SIZE = 520;

/** Tanks cannot drive past this distance from the origin. */
export const PLAY_HALF = 230;

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

function hill(x: number, z: number, cx: number, cz: number, rx: number, rz: number, height: number) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.exp(-(dx * dx + dz * dz)) * height;
}

/**
 * Distinct landforms, not a single soft bowl:
 * a north escarpment, a west mesa, an east dune, a crater, a wadi, and a knoll.
 */
export function terrainHeight(x: number, z: number) {
  let h = 0;

  // North escarpment — a long drivable slope.
  h += smoothstep(28, 125, z) * (6.2 + 2.4 * Math.sin(x * 0.014));

  // West mesa: flat top, steep sides.
  const mesaMask = smoothstep(10, -70, x) * smoothstep(-90, 10, z) * smoothstep(155, 70, z);
  h += mesaMask * 7.4;

  // East dune wall.
  h += hill(x, z, 108, -8, 24, 78, 8.6);

  // South-east crater with a raised lip and a dug bowl.
  const crater = Math.hypot(x - 52, z + 98);
  if (crater < 36) {
    h += Math.exp(-(((crater - 22) / 6.2) ** 2)) * 3.6;
    h += smoothstep(20, 0, crater) * -5.4;
  }

  // Wadi cutting the middle of the field.
  h -= Math.exp(-(((x + 26) / 15) ** 2)) * (2.6 + Math.cos(z * 0.018)) * smoothstep(160, 30, Math.abs(z));

  // Rocky knoll northwest of center.
  h += hill(x, z, -58, 72, 20, 16, 5.8);

  // Low ripples so the flats are not a table.
  h += Math.sin(x * 0.02 + 0.4) * Math.cos(z * 0.017) * 0.55;
  h += Math.sin(x * 0.05 + z * 0.037) * 0.22;

  // Boundary berm. The rim is a real slope, not a wall.
  const dist = Math.hypot(x, z);
  const edge = Math.max(0, dist - 150) / 58;
  h += edge * edge * 16;
  return h;
}

/** Unit normal from the height field, for placing props flush with a slope. */
export function terrainNormal(x: number, z: number) {
  const e = 1.6;
  const nx = terrainHeight(x - e, z) - terrainHeight(x + e, z);
  const nz = terrainHeight(x, z - e) - terrainHeight(x, z + e);
  const ny = e * 2;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}
