import { Color3, DirectionalLight, Engine, Matrix, Mesh, Scene, Vector3 } from '@babylonjs/core';
import { FollowCameraController } from '../cameras/FollowCamera';
import { buildBattlefield } from '../scenes/BattlefieldScene';
import { Tank } from '../entities/Tank';
import { AbilityPickup } from '../entities/AbilityPickup';
import { preloadMissile, preloadShield, resetBattleModels } from '../assets/loadBattleModels';
import { Projectile } from '../weapons/Projectile';
import { AimSight } from '../weapons/AimSight';
import { CombatEffects } from '../effects/CombatEffects';
import { InputManager } from '../controls/InputManager';
import { SimpleTankAI } from '../ai/SimpleTankAI';
import { useGameStore, type AbilityId, type OpticTarget } from '../../store/gameStore';
import { matchWinner } from '../rules';
import { PLAY_HALF, terrainHeight } from '../scenes/terrain';

export class GameEngine {
  private engine: Engine;
  private scene: Scene;
  private camera: FollowCameraController;
  private input: InputManager;
  private effects: CombatEffects;
  private player!: Tank;
  private tanks: Tank[] = [];
  private ais: SimpleTankAI[] = [];
  private projectiles: Projectile[] = [];
  private pickups: AbilityPickup[] = [];
  private obstacles: Mesh[] = [];
  private running = false;
  private lastHudSync = 0;
  private matchTimer = 155;
  private disposed = false;
  private screenShake = 0;
  private matchEnded = false;
  private sun!: DirectionalLight;
  private aimSight: AimSight | null = null;
  private optic = 0;
  private opticMemory = 4;
  private bootPromise: Promise<void> | null = null;
  private readonly onReady?: () => void;
  private readonly onError?: (error: unknown) => void;

  constructor(canvas: HTMLCanvasElement, hooks?: { onReady?: () => void; onError?: (error: unknown) => void }) {
    this.onReady = hooks?.onReady;
    this.onError = hooks?.onError;
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
      adaptToDeviceRatio: true,
    });
    this.scene = new Scene(this.engine);
    this.camera = new FollowCameraController(this.scene, canvas);
    this.input = new InputManager(canvas);
    this.effects = new CombatEffects(this.scene);
    this.bindResize();
    useGameStore.getState().beginMatch();
  }

  private async spawnTanks(shadowGen: { addShadowCaster: (m: Mesh, includeDescendants?: boolean) => void }) {
    this.player = await Tank.create(this.scene, {
      id: 'p1',
      name: 'TankMaster77',
      team: 'blue',
      position: new Vector3(0, 0, -90),
      isPlayer: true,
      stats: { maxHealth: 120, speed: 5.8, damage: 32, reload: 1.15 },
      onRespawn: (position) => this.effects.respawn(position),
    });
    this.tanks.push(this.player);
    shadowGen.addShadowCaster(this.player.root, true);

    const aiDefs = [
      { id: 'ai1', name: 'RogueAce', team: 'red' as const, pos: new Vector3(55, 0, 110) },
      { id: 'ai2', name: 'DarkKnight', team: 'red' as const, pos: new Vector3(-70, 0, 130) },
      { id: 'ai5', name: 'NightWolf', team: 'red' as const, pos: new Vector3(12, 0, 155) },
      { id: 'ai3', name: 'BlazeRider', team: 'blue' as const, pos: new Vector3(-48, 0, -130) },
      { id: 'ai4', name: 'IronFist', team: 'blue' as const, pos: new Vector3(60, 0, -145) },
    ];

    for (const def of aiDefs) {
      const tank = await Tank.create(this.scene, {
        id: def.id,
        name: def.name,
        team: def.team,
        position: def.pos,
        isAi: true,
        stats:
          def.team === 'red'
            ? { maxHealth: 100, speed: 5.2, damage: 24, reload: 1.45 }
            : { maxHealth: 100, speed: 5.4, damage: 22, reload: 1.5 },
        onRespawn: (position) => this.effects.respawn(position),
      });
      this.tanks.push(tank);
      shadowGen.addShadowCaster(tank.root, true);
      this.ais.push(new SimpleTankAI(tank, PLAY_HALF - 20));
    }

  }

  start() {
    if (this.running || this.bootPromise) return;
    this.bootPromise = this.bootstrap();
  }

  private async bootstrap() {
    const bootWatch = window.setTimeout(() => {
      if (this.running || this.disposed) return;
      this.onError?.(new Error('Battlefield boot timed out. Reload and try again.'));
    }, 45000);
    try {
      const built = await buildBattlefield(this.scene, this.camera.camera);
      if (this.disposed) return;
      this.obstacles = built.obstacles;
      this.sun = built.sun;
      // Large OBJ assets often fail/hang on Vercel; loaders use light fallbacks in production.
      await Promise.all([
        preloadMissile(this.scene).catch((error) => console.warn('missile preload failed', error)),
        preloadShield(this.scene).catch((error) => console.warn('shield preload failed', error)),
        this.effects.prepare(),
      ]);
      if (this.disposed) return;
      await this.spawnTanks(built.shadowGen);
      this.aimSight = new AimSight(this.scene);
      if (this.disposed) return;
      this.running = true;
      window.clearTimeout(bootWatch);
      this.onReady?.();
      this.engine.runRenderLoop(() => {
        if (this.disposed) return;
        const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
        this.update(dt);
        this.scene.render();
      });
    } catch (error) {
      window.clearTimeout(bootWatch);
      console.error(error);
      this.onError?.(error);
    }
  }

  private update(dt: number) {
    if (!this.matchEnded) {
      this.matchTimer = Math.max(0, this.matchTimer - dt);
      if (this.matchTimer <= 0) this.finishMatch();
    }
    if (this.matchEnded) {
      this.effects.update(dt);
      this.camera.update(dt, this.player, this.obstacles);
      return;
    }
    this.handlePlayerInput(dt);
    this.handleAbilities(dt);
    this.updateAI(dt);
    this.updatePickups(dt);
    this.updateProjectiles(dt);
    this.resolveCollisions();
    this.effects.update(dt);

    for (const t of this.tanks) t.update(dt);

    // Firepower upgrade applies to player damage
    const store = useGameStore.getState();
    this.player.stats.damage = 28 + (store.firepowerLevel - 1) * 8;

    const focus = this.player.position;
    const lightDir = this.sun.direction;
    this.sun.position.set(
      focus.x - lightDir.x * 55,
      focus.y - lightDir.y * 55,
      focus.z - lightDir.z * 55,
    );
    this.aimSight?.update(this.player, this.tanks, false);
    this.camera.update(dt, this.player, this.obstacles);
    this.publishOptic();

    if (this.screenShake > 0 && this.optic <= 0) {
      this.screenShake -= dt;
      const cam = this.camera.camera;
      cam.position.x += (Math.random() - 0.5) * 0.12;
      cam.position.y += (Math.random() - 0.5) * 0.08;
    }

    this.lastHudSync += dt;
    if (this.lastHudSync >= 0.1) {
      this.lastHudSync = 0;
      this.syncHud();
    }
  }

  private handlePlayerInput(dt: number) {
    const store = useGameStore.getState();
    const joy = store.joystick;

    let forward = 0;
    let turn = 0;
    if (this.input.state.forward) forward += 1;
    if (this.input.state.back) forward -= 1;
    if (this.input.state.left) turn -= 1;
    if (this.input.state.right) turn += 1;

    // Virtual joystick: y = forward, x = turn
    if (Math.abs(joy.y) > 0.1 || Math.abs(joy.x) > 0.1) {
      forward = joy.y;
      turn = joy.x;
    }

    const boosting = this.input.state.boost || this.player.boostTimer > 0;
    // While reversing, the right key must curve the path right, so the hull yaws the other way.
    const backing = forward < 0 || (Math.abs(forward) < 0.05 && this.player.speed < -0.25);
    this.player.applyMovement(dt, forward, backing ? -turn : turn, boosting);

    if (this.input.consumeOptic()) {
      if (this.optic > 0) {
        this.opticMemory = this.optic;
        this.optic = 0;
      } else {
        this.optic = this.opticMemory;
      }
      this.camera.setOptic(this.optic);
      useGameStore.getState().setOpticZoom(this.optic);
    }
    const wheel = this.input.consumeWheel();
    if (wheel !== 0 && this.optic > 0) {
      const notches = Math.max(-4, Math.min(4, Math.round(wheel / 100)));
      this.optic = Math.round((this.optic - notches) * 2) / 2;
      this.optic = Math.max(2, Math.min(24, this.optic));
      this.opticMemory = this.optic;
      this.camera.setOptic(this.optic);
      useGameStore.getState().setOpticZoom(this.optic);
    }

    const mouse = this.input.consumeMouseDelta();
    const sens = this.optic > 0 ? 0.0009 * (4 / this.optic) : 0.001;
    let turretYaw = this.player.turretYaw + mouse.x * sens;
    let gunPitch = this.player.gunPitch + mouse.y * sens;
    if (this.input.state.turretLeft) turretYaw -= 0.62 * dt;
    if (this.input.state.turretRight) turretYaw += 0.62 * dt;
    while (turretYaw > Math.PI) turretYaw -= Math.PI * 2;
    while (turretYaw < -Math.PI) turretYaw += Math.PI * 2;
    this.player.setTurretYaw(turretYaw);
    this.player.setGunPitch(gunPitch);

    const wantFire = this.input.state.fire || store.fireRequest;
    if (store.fireRequest) store.clearFireRequest();
    if (wantFire) this.tryFire(this.player);
  }

  private handleAbilities(dt: number) {
    const store = useGameStore.getState();
    // Tick cooldowns
    (Object.keys(store.abilities) as AbilityId[]).forEach((id) => {
      const a = store.abilities[id];
      if (a.cooldown > 0) {
        store.setAbilityState(id, { cooldown: Math.max(0, a.cooldown - dt) });
      }
    });

    const keyed = this.input.consumeAbility();
    if (keyed) store.requestAbility(keyed);
    const req = useGameStore.getState().abilityRequest;
    if (!req) return;
    store.clearAbilityRequest();
    this.activateAbility(req);
  }

  private activateAbility(id: AbilityId) {
    const store = useGameStore.getState();
    const a = store.abilities[id];
    if (a.charges <= 0 || a.cooldown > 0 || !this.player.alive || this.matchEnded) {
      store.showToast('Ability not ready');
      return;
    }
    if (id === 'repair' && this.player.health >= this.player.stats.maxHealth) {
      store.showToast('Already at full health');
      return;
    }

    store.setAbilityState(id, {
      charges: a.charges - 1,
      cooldown: a.maxCooldown,
    });

    switch (id) {
      case 'shield':
        this.player.activateShield(4.5);
        store.showToast('Shield activated');
        break;
      case 'boost':
        this.player.activateBoost(2.8);
        store.showToast('Boost engaged');
        break;
      case 'missile':
        this.fireMissile(this.player);
        store.showToast('Missile launched');
        break;
      case 'repair':
        this.player.heal(40);
        store.showToast('Repaired +40 HP');
        break;
    }
  }

  private updateAI(dt: number) {
    for (const ai of this.ais) {
      const enemies = this.tanks.filter((t) => t.team !== ai.tank.team);
      const allies = this.tanks.filter((t) => t.team === ai.tank.team);
      const result = ai.update(dt, enemies, allies, this.obstacles);
      if (result.skill) this.castEnemySkill(ai.tank, result.skill);
      if (result.fire) this.tryFire(ai.tank);
    }
  }

  private castEnemySkill(tank: Tank, id: AbilityId) {
    if (!tank.alive || this.matchEnded) return;
    switch (id) {
      case 'shield':
        tank.activateShield(4.5);
        break;
      case 'boost':
        tank.activateBoost(2.8);
        break;
      case 'missile':
        this.fireMissile(tank);
        break;
      case 'repair':
        tank.heal(40);
        break;
    }
  }

  private tryFire(tank: Tank) {
    if (this.matchEnded || !tank.canFire()) return;
    tank.onFired();
    const dir = tank.getAimDirection();
    const pos = tank.getMuzzleWorldPosition();
    this.effects.muzzleFlash(pos, dir);

    const proj = new Projectile(this.scene, {
      position: pos,
      direction: dir,
      speed: tank.isPlayer ? 68 : 58,
      damage: tank.stats.damage,
      ownerId: tank.id,
      team: tank.team,
      color: tank.team === 'blue' ? new Color3(0.5, 0.8, 1) : new Color3(1, 0.45, 0.2),
    });
    this.projectiles.push(proj);
  }

  private fireMissile(tank: Tank) {
    const enemies = this.tanks.filter((t) => t.team !== tank.team && t.alive);
    let nearest: Tank | null = null;
    let best = Infinity;
    for (const e of enemies) {
      const d = Vector3.Distance(tank.position, e.position);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    const dir = tank.getAimDirection();
    const pos = tank.getMuzzleWorldPosition();
    this.effects.muzzleFlash(pos, dir);
    const proj = new Projectile(this.scene, {
      position: pos,
      direction: dir,
      speed: 112,
      damage: tank.stats.damage * 2.2,
      ownerId: tank.id,
      team: tank.team,
      life: 4,
      radius: 0.5,
      guided: true,
      color: new Color3(0.9, 0.3, 1),
    });
    (proj as Projectile & { seekTarget?: Tank | null }).seekTarget = nearest;
    this.projectiles.push(proj);
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i] as Projectile & { seekTarget?: Tank | null };
      if (!p.alive) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const targetPos = p.seekTarget?.alive ? p.seekTarget.position : undefined;
      p.update(dt, targetPos);

      const struck = this.sampleProjectile(p);
      if (struck === 'ground') {
        this.effects.explosion(p.mesh.position.clone(), p.guided ? 1.15 : 0.6);
        p.destroy();
        this.projectiles.splice(i, 1);
        continue;
      }
      if (struck) {
        const t = struck;
        const hit = t.classifyHit(p.mesh.position, p.velocity);
        const dmg = t.takeDamage(p.damage, hit);
          if (dmg <= 0) {
            p.destroy();
            this.projectiles.splice(i, 1);
            break;
          }
          this.effects.explosion(p.mesh.position.clone(), 1);
          const faceColor = hit.face === 'front' ? '#7ec8ff' : hit.face === 'side' ? '#ffe14a' : '#ff4b3a';
          this.effects.damageNumber(
            t.position.clone(),
            dmg,
            faceColor,
            `${hit.face.toUpperCase()} ${hit.part.toUpperCase()}`,
          );
          if (t.id === this.player.id) this.screenShake = 0.25;

          if (!t.alive) {
            this.effects.explosion(t.position.clone().add(new Vector3(0, 1.1, 0)), 2.4);
            this.effects.explosion(t.position.clone().add(new Vector3(0.4, 2.4, 0.2)), 1.3);
            this.onKill(p.ownerId, t);
          }
          p.destroy();
          this.projectiles.splice(i, 1);
          break;
      }
    }
  }

  private onKill(killerId: string, victim: Tank) {
    const killer = this.tanks.find((t) => t.id === killerId);
    if (killer) killer.kills += 1;

    const store = useGameStore.getState();
    if (killerId === this.player.id) {
      store.addXp(85);
      store.addChat('System', `You eliminated ${victim.name}!`, 'blue');
      store.showToast(`+85 XP — ${victim.name} down`);
      if (victim.team !== this.player.team) this.spawnReward(victim.position.clone());
    } else if (victim.id === this.player.id) {
      store.addChat('System', `${killer?.name ?? 'Enemy'} destroyed you`, 'red');
    } else {
      store.addChat('System', `${killer?.name ?? 'Tank'} eliminated ${victim.name}`);
    }
  }

  private spawnReward(position: Vector3) {
    const skills: AbilityId[] = ['shield', 'boost', 'missile', 'repair'];
    const ability = skills[Math.floor(Math.random() * skills.length)];
    this.pickups.push(new AbilityPickup(this.scene, position, ability));
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const box = this.pickups[i];
      if (!box.update(dt, this.player)) continue;
      const store = useGameStore.getState();
      const current = store.abilities[box.ability];
      store.setAbilityState(box.ability, { charges: current.charges + 1 });
      store.showToast(`${box.ability[0].toUpperCase()}${box.ability.slice(1)} +1`);
      this.pickups.splice(i, 1);
    }
  }

  private finishMatch() {
    if (this.matchEnded) return;
    this.matchEnded = true;
    this.matchTimer = 0;
    let blue = 0;
    let red = 0;
    for (const tank of this.tanks) {
      if (tank.team === 'blue') blue += tank.kills;
      else red += tank.kills;
    }
    const store = useGameStore.getState();
    store.setScores(blue, red);
    store.setMatchTimeLeft(0);
    store.endMatch(matchWinner(blue, red));
    store.addChat('System', 'Match ended');
    for (const tank of this.tanks) tank.speed = 0;
  }

  private sampleProjectile(p: Projectile): Tank | 'ground' | null {
    const from = p.previous;
    const to = p.mesh.position;
    for (let s = 1; s <= 8; s++) {
      const point = Vector3.Lerp(from, to, s / 8);
      if (this.projectileHits(point)) {
        p.mesh.position.copyFrom(point);
        return 'ground';
      }
      for (const tank of this.tanks) {
        if (!tank.alive || tank.id === p.ownerId || tank.team === p.team) continue;
        if (!tank.containsWorld(point)) continue;
        // Walk back to the first contact on the armor so part labels stay honest.
        let entry = point.clone();
        let prev = from;
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          const sample = Vector3.Lerp(from, point, t);
          if (tank.containsWorld(sample)) {
            entry = sample;
            // Nudge slightly toward the outside along the inbound path.
            entry = Vector3.Lerp(prev, sample, 0.35);
            break;
          }
          prev = sample;
        }
        p.mesh.position.copyFrom(entry);
        return tank;
      }
    }
    return null;
  }

  private projectileHits(pos: Vector3) {
    if (pos.y <= terrainHeight(pos.x, pos.z) + 0.25) return true;
    const pad = 0.4;
    for (const obstacle of this.obstacles) {
      if (!obstacle.isEnabled()) continue;
      obstacle.computeWorldMatrix(true);
      const box = obstacle.getBoundingInfo().boundingBox;
      const min = box.minimumWorld;
      const max = box.maximumWorld;
      if (pos.x < min.x - pad || pos.x > max.x + pad) continue;
      if (pos.y < min.y - pad || pos.y > max.y + pad) continue;
      if (pos.z < min.z - pad || pos.z > max.z + pad) continue;
      return true;
    }
    return false;
  }

  private pushOut(tank: Tank, obstacle: Mesh, radius: number) {
    if (!obstacle.isEnabled()) return false;
    obstacle.computeWorldMatrix(true);
    const bounds = obstacle.getBoundingInfo().boundingBox;
    const min = bounds.minimumWorld;
    const max = bounds.maximumWorld;
    const pos = tank.position;
    if (pos.y > max.y + 1.5 || pos.y + 2.2 < min.y) return false;
    const closestX = Math.max(min.x, Math.min(pos.x, max.x));
    const closestZ = Math.max(min.z, Math.min(pos.z, max.z));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const dist = Math.hypot(dx, dz);
    if (dist >= radius) return false;
    if (dist > 0.001) {
      const push = (radius - dist) / dist;
      tank.root.position.x += dx * push;
      tank.root.position.z += dz * push;
    } else {
      const left = pos.x - min.x;
      const right = max.x - pos.x;
      const down = pos.z - min.z;
      const up = max.z - pos.z;
      const m = Math.min(left, right, down, up);
      if (m === left) tank.root.position.x = min.x - radius;
      else if (m === right) tank.root.position.x = max.x + radius;
      else if (m === down) tank.root.position.z = min.z - radius;
      else tank.root.position.z = max.z + radius;
    }
    return true;
  }

  private resolveCollisions() {
    const radius = 1.9;
    const limit = PLAY_HALF;
    for (const tank of this.tanks) tank.obstructed = false;
    for (let pass = 0; pass < 3; pass++) {
      for (const tank of this.tanks) {
        if (!tank.alive) continue;
        let blocked = false;
        for (const obstacle of this.obstacles) {
          if (this.pushOut(tank, obstacle, radius)) blocked = true;
        }
        if (blocked) {
          tank.speed *= 0.35;
          tank.obstructed = true;
        }
        tank.root.position.x = Math.max(-limit, Math.min(limit, tank.root.position.x));
        tank.root.position.z = Math.max(-limit, Math.min(limit, tank.root.position.z));
      }
    }

    // Tank-tank separation
    for (let i = 0; i < this.tanks.length; i++) {
      for (let j = i + 1; j < this.tanks.length; j++) {
        const a = this.tanks[i];
        const b = this.tanks[j];
        if (!a.alive || !b.alive) continue;
        const dx = a.position.x - b.position.x;
        const dz = a.position.z - b.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4 && dist > 0.01) {
          const push = (4 - dist) / dist / 2;
          a.root.position.x += dx * push;
          a.root.position.z += dz * push;
          b.root.position.x -= dx * push;
          b.root.position.z -= dz * push;
        }
      }
    }
  }

  private publishOptic() {
    if (!this.player) return;
    const aim = this.player.getAimDirection();
    let heading = (Math.atan2(aim.x, aim.z) * 180) / Math.PI;
    if (heading < 0) heading += 360;

    let target: OpticTarget | null = null;
    if (this.optic > 0) {
      const origin = this.player.getMuzzleWorldPosition();
      let best: Tank | null = null;
      let bestAngle = 0.1;
      let bestDist = 0;
      for (const tank of this.tanks) {
        if (!tank.alive || tank.team === this.player.team) continue;
        const to = tank.position.add(new Vector3(0, 1.1, 0)).subtract(origin);
        const dist = to.length();
        if (dist < 1) continue;
        const angle = Math.acos(Math.min(1, Vector3.Dot(aim, to.scale(1 / dist))));
        if (angle < bestAngle) {
          best = tank;
          bestAngle = angle;
          bestDist = dist;
        }
      }
      if (best) {
        const width = this.engine.getRenderWidth();
        const height = this.engine.getRenderHeight();
        const viewport = this.camera.camera.viewport.toGlobal(width, height);
        const projected = Vector3.Project(
          best.position.add(new Vector3(0, 1.15, 0)),
          Matrix.Identity(),
          this.scene.getTransformMatrix(),
          viewport,
        );
        target = { name: best.name, range: bestDist, x: projected.x / width, y: projected.y / height };
      }
    }

    let aimPoint: { x: number; y: number } | null = null;
    if (this.aimSight && this.player.alive) {
      const width = this.engine.getRenderWidth();
      const height = this.engine.getRenderHeight();
      const viewport = this.camera.camera.viewport.toGlobal(width, height);
      const projected = Vector3.Project(
        this.aimSight.impact,
        Matrix.Identity(),
        this.scene.getTransformMatrix(),
        viewport,
      );
      if (projected.z > 0 && projected.z < 1) {
        aimPoint = {
          x: Math.min(0.96, Math.max(0.04, projected.x / width)),
          y: Math.min(0.94, Math.max(0.06, projected.y / height)),
        };
      }
    }

    useGameStore.getState().setOpticSight({
      heading,
      range: this.aimSight?.range ?? 0,
      reload: this.player.reloadTimer,
      reloadMax: this.player.stats.reload,
      speed: this.player.speed * 3.6,
      kills: this.player.kills,
      target,
      aimPoint,
      onTarget: this.aimSight?.onTarget ?? false,
    });
  }

  private syncHud() {
    const store = useGameStore.getState();
    store.setMatchTimeLeft(Math.floor(this.matchTimer));

    let blue = 0;
    let red = 0;
    for (const t of this.tanks) {
      if (t.team === 'blue') blue += t.kills;
      else red += t.kills;
    }
    store.setScores(blue, red);

    const board = [...this.tanks]
      .map((t) => ({
        id: t.id,
        name: t.name,
        kills: t.kills,
        team: t.team,
        isPlayer: t.isPlayer,
        isAi: t.isAi,
      }))
      .sort((a, b) => b.kills - a.kills);
    store.setLeaderboard(board);

    store.setMinimapTanks(
      this.tanks
        .filter((t) => t.alive)
        .map((t) => ({
          id: t.id,
          x: t.position.x,
          z: t.position.z,
          yaw: t.yaw,
          team: t.team,
          isPlayer: t.isPlayer,
        })),
    );

    store.setPlayerHealth(this.player.health, this.player.stats.maxHealth);
  }

  private bindResize() {
    window.addEventListener('resize', this.onResize);
  }

  private onResize = () => {
    this.engine.resize();
  };

  dispose() {
    this.disposed = true;
    this.running = false;
    window.removeEventListener('resize', this.onResize);
    this.aimSight?.dispose();
    resetBattleModels();
    this.input.dispose();
    this.effects.dispose();
    for (const p of this.projectiles) p.destroy();
    for (const box of this.pickups) box.dispose();
    for (const t of this.tanks) t.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
