import { Vector3, type Mesh } from '@babylonjs/core';
import type { AbilityId } from '../../store/gameStore';
import type { Tank } from '../entities/Tank';

type AiMode = 'patrol' | 'chase' | 'attack' | 'flee';

export class SimpleTankAI {
  tank: Tank;
  private mapHalf: number;
  private mode: AiMode = 'patrol';
  private waypoint: Vector3;
  private rethinkTimer = 0;
  private fireCooldownJitter = Math.random() * 0.5;
  private skillCd: Record<AbilityId, number> = {
    shield: 2 + Math.random() * 3,
    boost: 1 + Math.random() * 2,
    missile: 3 + Math.random() * 3,
    repair: 4 + Math.random(),
  };
  private detour: Vector3 | null = null;
  private detourTimer = 0;
  private preferSide = 1;

  constructor(tank: Tank, mapHalf = 60) {
    this.tank = tank;
    this.mapHalf = mapHalf;
    this.waypoint = this.randomPoint();
  }

  update(dt: number, enemies: Tank[], allies: Tank[], obstacles: Mesh[] = []) {
    if (!this.tank.alive) return { fire: false, skill: null as AbilityId | null };
    (Object.keys(this.skillCd) as AbilityId[]).forEach((id) => {
      this.skillCd[id] = Math.max(0, this.skillCd[id] - dt);
    });

    this.rethinkTimer -= dt;
    const target = this.nearest(enemies);
    const dist = target ? Vector3.Distance(this.tank.position, target.position) : Infinity;

    if (this.rethinkTimer <= 0) {
      this.rethinkTimer = 0.6 + Math.random() * 0.8;
      if (this.tank.health < this.tank.stats.maxHealth * 0.3 && dist < 70) this.mode = 'flee';
      else if (dist < 36) this.mode = 'attack';
      else if (dist < 120) this.mode = 'chase';
      else this.mode = 'patrol';
    }

    let forward = 0;
    let turn = 0;
    let fire = false;
    let aimYaw = this.tank.yaw + this.tank.turretYaw;

    if (this.mode === 'patrol') {
      if (Vector3.Distance(this.tank.position, this.waypoint) < 4) this.waypoint = this.randomPoint();
      const desired = Math.atan2(
        this.waypoint.x - this.tank.position.x,
        this.waypoint.z - this.tank.position.z,
      );
      turn = this.steer(desired);
      forward = 0.7;
      aimYaw = desired;
    } else if (target) {
      const toTarget = target.position.subtract(this.tank.position);
      const desired = Math.atan2(toTarget.x, toTarget.z);
      aimYaw = desired;

      if (this.mode === 'flee') {
        const away = Math.atan2(-toTarget.x, -toTarget.z);
        turn = this.steer(away);
        forward = 1;
      } else if (this.mode === 'chase') {
        turn = this.steer(desired);
        forward = 0.95;
        const horiz = Math.max(4, Math.hypot(toTarget.x, toTarget.z));
        this.tank.aimGun(Math.atan2(target.position.y + 1.15 - (this.tank.position.y + 1.25), horiz), dt);
      } else {
        turn = this.steer(desired);
        forward = dist > 12 ? 0.6 : dist < 8 ? -0.3 : 0.15;
        const horiz = Math.max(4, Math.hypot(toTarget.x, toTarget.z));
        const pitch = Math.atan2(target.position.y + 1.15 - (this.tank.position.y + 1.25), horiz);
        this.tank.aimGun(pitch, dt);
        const aimErr = Math.abs(this.angleDiff(this.tank.yaw + this.tank.turretYaw, desired));
        if (aimErr < 0.2 && Math.abs(this.tank.gunPitch - pitch) < 0.14) fire = true;
      }

      // Avoid stacking on allies
      for (const a of allies) {
        if (a.id === this.tank.id || !a.alive) continue;
        const d = Vector3.Distance(this.tank.position, a.position);
        if (d < 5) {
          const push = Math.atan2(
            this.tank.position.x - a.position.x,
            this.tank.position.z - a.position.z,
          );
          turn += this.steer(push) * 0.5;
        }
      }
    }

    const pushing = forward > 0.15;
    if (this.detour && this.detourTimer > 0) {
      this.detourTimer -= dt;
      const toDetour = this.detour.subtract(this.tank.position);
      const dist = Math.hypot(toDetour.x, toDetour.z);
      if (dist < 3.5 || this.detourTimer <= 0) {
        this.detour = null;
        this.detourTimer = 0;
      } else {
        const desired = Math.atan2(toDetour.x, toDetour.z);
        turn = this.steer(desired);
        // Still buried in cover: back out. Clear path: drive the long way around.
        forward = this.tank.obstructed ? -0.75 : 0.85;
      }
    } else if (pushing && (this.tank.obstructed || this.pathBlocked(obstacles))) {
      this.preferSide = this.clearestSide(obstacles);
      this.detour = this.sidePoint(this.preferSide, obstacles);
      this.waypoint = this.detour.clone();
      this.detourTimer = 5;
      turn = this.preferSide;
      forward = this.tank.obstructed ? -0.8 : 0.25;
    }

    turn = Math.max(-1, Math.min(1, turn));
    this.tank.applyMovement(dt, forward, turn, this.tank.boostTimer > 0);
    this.tank.aimTurret(aimYaw, dt);

    this.fireCooldownJitter -= dt;
    const skill = this.chooseSkill(target, dist);
    if (fire && this.fireCooldownJitter <= 0) {
      this.fireCooldownJitter = 0.15 + Math.random() * 0.4;
      return { fire: true, skill };
    }
    return { fire: false, skill };
  }

  private chooseSkill(target: Tank | null, dist: number): AbilityId | null {
    const hp = this.tank.health / Math.max(1, this.tank.stats.maxHealth);
    if (hp < 0.62 && this.skillCd.repair <= 0 && this.tank.health < this.tank.stats.maxHealth) {
      this.skillCd.repair = 12;
      return 'repair';
    }
    if (target && dist < 48 && hp < 0.8 && this.skillCd.shield <= 0) {
      this.skillCd.shield = 8;
      return 'shield';
    }
    if (target && dist > 26 && dist < 100 && this.mode === 'attack' && this.skillCd.missile <= 0) {
      this.skillCd.missile = 10;
      return 'missile';
    }
    if ((this.mode === 'chase' || this.mode === 'flee') && this.skillCd.boost <= 0) {
      this.skillCd.boost = 5;
      return 'boost';
    }
    return null;
  }

  private nearest(enemies: Tank[]): Tank | null {
    let best: Tank | null = null;
    let bestD = Infinity;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Vector3.Distance(this.tank.position, e.position);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private randomPoint() {
    return new Vector3(
      (Math.random() - 0.5) * Math.min(70, this.mapHalf),
      0,
      -8 + (Math.random() - 0.5) * Math.min(64, this.mapHalf),
    );
  }

  private sidePoint(side: number, obstacles: Mesh[]) {
    const yaw = this.tank.yaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw) * side;
    const rz = -Math.sin(yaw) * side;
    const x0 = this.tank.position.x;
    const z0 = this.tank.position.z;
    for (let step = 1; step <= 5; step++) {
      const x = x0 + fx * (4 + step * 3) + rx * (10 + step * 3);
      const z = z0 + fz * (4 + step * 3) + rz * (10 + step * 3);
      if (!this.hits(x, z, obstacles)) return new Vector3(x, 0, z);
    }
    return new Vector3(x0 + rx * 16 - fx * 8, 0, z0 + rz * 16 - fz * 8);
  }

  private pathBlocked(obstacles: Mesh[]) {
    const fx = Math.sin(this.tank.yaw);
    const fz = Math.cos(this.tank.yaw);
    const x = this.tank.position.x;
    const z = this.tank.position.z;
    return this.hits(x + fx * 2.4, z + fz * 2.4, obstacles) || this.hits(x + fx * 4.6, z + fz * 4.6, obstacles);
  }

  private clearestSide(obstacles: Mesh[]) {
    const yaw = this.tank.yaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const x = this.tank.position.x;
    const z = this.tank.position.z;
    const free = (side: number) => {
      let score = 0;
      for (let step = 1; step <= 4; step++) {
        const px = x + fx * step * 1.8 + rx * side * 2.4;
        const pz = z + fz * step * 1.8 + rz * side * 2.4;
        if (!this.hits(px, pz, obstacles)) score += 1;
      }
      return score;
    };
    const right = free(1);
    const left = free(-1);
    if (right === left) return -this.preferSide;
    return right > left ? 1 : -1;
  }

  private hits(x: number, z: number, obstacles: Mesh[]) {
    const reach = 1.7;
    for (const obstacle of obstacles) {
      if (!obstacle.isEnabled()) continue;
      obstacle.computeWorldMatrix(true);
      const box = obstacle.getBoundingInfo().boundingBox;
      const min = box.minimumWorld;
      const max = box.maximumWorld;
      if (x < min.x - reach || x > max.x + reach) continue;
      if (z < min.z - reach || z > max.z + reach) continue;
      return true;
    }
    return false;
  }

  private steer(desiredYaw: number) {
    const diff = this.angleDiff(this.tank.yaw, desiredYaw);
    return Math.max(-1, Math.min(1, diff * 2));
  }

  private angleDiff(a: number, b: number) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
}
