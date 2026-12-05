export const ARENA_LIMIT = 72;
export const MAX_GEMS = 999_999;
export const MAX_FIREPOWER = 10;

export function clampHealth(health: number, max: number) {
  if (!Number.isFinite(health) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(max, Math.max(0, health));
}

export function creditGems(current: number, amount: number) {
  if (!Number.isFinite(current) || !Number.isFinite(amount) || amount <= 0) return current;
  return Math.min(MAX_GEMS, current + Math.floor(amount));
}

export function debitGems(current: number, amount: number) {
  if (!Number.isFinite(current) || !Number.isFinite(amount) || amount <= 0) return null;
  if (current < amount) return null;
  return current - amount;
}

export function upgradeFirepower(level: number, cost: number, gems: number) {
  if (level >= MAX_FIREPOWER) return null;
  const nextGems = debitGems(gems, cost);
  if (nextGems === null) return null;
  return {
    gems: nextGems,
    level: level + 1,
    cost: Math.floor(cost * 1.4),
  };
}

/** Reverse is slower than forward, the way a real gearbox is. Boost does not apply in reverse. */
export const REVERSE_SPEED_RATIO = 0.6;

export function driveSpeed(throttle: number, topSpeed: number, boosting: boolean) {
  if (!Number.isFinite(throttle) || !Number.isFinite(topSpeed) || topSpeed <= 0) return 0;
  const reverse = throttle < 0 ? REVERSE_SPEED_RATIO : 1;
  const boost = boosting && throttle > 0 ? 1.55 : 1;
  return throttle * topSpeed * reverse * boost;
}

export type ArmorFace = 'front' | 'side' | 'rear';
export type TankPart = 'hull' | 'turret' | 'track' | 'gun';

/**
 * Which armor face the shell approaches from (hull nose vs shell travel).
 * Hit location alone is unreliable — a side shot that clips the bow still lands with +Z local.
 * Front: shell comes at the nose. Rear: from behind. Otherwise flank.
 */
export function armorFace(forwardX: number, forwardZ: number, velocityX: number, velocityZ: number): ArmorFace {
  const fl = Math.hypot(forwardX, forwardZ) || 1;
  const vl = Math.hypot(velocityX, velocityZ) || 1;
  const dot = (forwardX / fl) * (velocityX / vl) + (forwardZ / fl) * (velocityZ / vl);
  if (dot < -0.45) return 'front';
  if (dot > 0.45) return 'rear';
  return 'side';
}

/** Hull, turret, track, or gun from a point in the tank's local space (Y up, +Z forward). */
export function tankPart(localX: number, localY: number, localZ: number): TankPart {
  const absX = Math.abs(localX);
  if (localY > 1.25 && localZ > 0.7 && absX < 0.42) return 'gun';
  if (localY < 0.62 && absX > 0.7) return 'track';
  if (localY > 1.12) return 'turret';
  return 'hull';
}

/**
 * Fraction of maximum health removed by one hit on that face.
 * Front holds (1/5), flanks are soft (1/2), the rear deck is exposed (4/5).
 */
export function faceHealthFraction(face: ArmorFace) {
  if (face === 'front') return 1 / 5;
  if (face === 'side') return 1 / 2;
  return 4 / 5;
}

export function resolveHitDamage(maxHealth: number, _armor: number, _part: TankPart, face: ArmorFace) {
  if (!Number.isFinite(maxHealth) || maxHealth <= 0) return 0;
  return Math.max(1, Math.round(maxHealth * faceHealthFraction(face)));
}

export function matchWinner(blue: number, red: number): 'blue' | 'red' | 'draw' {
  if (blue > red) return 'blue';
  if (red > blue) return 'red';
  return 'draw';
}

/** True when a world label would sit underneath a HUD panel. */
export function labelBlockedByHud(x: number, y: number, depth: number, width: number, height: number) {
  if (depth < 0 || depth > 1) return true;
  const narrow = width < 900;
  const short = height < 760;
  const top = short ? 150 : 108;
  const bottom = short ? 130 : 168;
  const left = narrow ? 0 : Math.min(260, width * 0.22);
  const right = narrow ? Math.min(150, width * 0.28) : Math.min(210, width * 0.18);
  return x < left || x > width - right || y < top || y > height - bottom;
}
