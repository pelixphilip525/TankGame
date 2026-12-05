import {
  Color3,
  Color4,
  DynamicTexture,
  Mesh,
  Matrix,
  MeshBuilder,
  ParticleSystem,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { createShieldInstance } from '../assets/loadBattleModels';
import { getSoftParticleTexture } from '../effects/textures';
import { armorFace, driveSpeed, labelBlockedByHud, resolveHitDamage, tankPart, type ArmorFace, type TankPart } from '../rules';
import { PLAY_HALF, terrainHeight } from '../scenes/terrain';
import { createTankModel } from './tankModel';

export type Team = 'blue' | 'red';

export interface TankStats {
  maxHealth: number;
  speed: number;
  turnSpeed: number;
  turretSpeed: number;
  damage: number;
  reload: number;
  armor: number;
}

export class Tank {
  readonly id: string;
  readonly name: string;
  readonly team: Team;
  readonly isPlayer: boolean;
  readonly isAi: boolean;
  root: Mesh;
  turret: TransformNode;
  barrel: TransformNode;
  muzzle: TransformNode;
  healthBarFill: Mesh;
  stats: TankStats;
  health: number;
  yaw = 0;
  turretYaw = 0;
  speed = 0;
  reloadTimer = 0;
  alive = true;
  respawnTimer = 0;
  shieldTimer = 0;
  boostTimer = 0;
  kills = 0;
  spawnPosition: Vector3;

  private scene: Scene;
  private labelRoot: TransformNode;
  private namePlane: Mesh;
  private barrelRestZ = 0.22;
  private bodyHeight = 2.2;
  private halfLength = 2.2;
  private halfWidth = 1.15;
  private hullTop = 1.25;
  private shieldMesh: Mesh | null = null;
  private tread: { uOffset: number } | null = null;
  private travel = 0;
  /** Set when a solid obstacle stops the hull. AI uses this to turn around. */
  obstructed = false;
  private smoothPitch = 0;
  private smoothRoll = 0;
  gunPitch = 0;
  private pose = Matrix.Identity();
  private deathAnim = 0;
  private turretLoose = false;
  private turretVel = new Vector3();
  private turretSpin = new Vector3();
  private turretHome = Vector3.Zero();
  private turretQuat = new Quaternion();
  private exhaustPs: ParticleSystem | null = null;
  private dustPs: ParticleSystem | null = null;
  private respawnBlend = 1;
  private spawnGuard = 0;
  private onRespawn?: (position: Vector3) => void;

  private constructor(
    scene: Scene,
    opts: {
      id: string;
      name: string;
      team: Team;
      position: Vector3;
      isPlayer?: boolean;
      isAi?: boolean;
      stats?: Partial<TankStats>;
      onRespawn?: (position: Vector3) => void;
    },
  ) {
    this.scene = scene;
    this.id = opts.id;
    this.name = opts.name;
    this.team = opts.team;
    this.isPlayer = !!opts.isPlayer;
    this.isAi = !!opts.isAi;
    this.onRespawn = opts.onRespawn;
    this.stats = {
      maxHealth: 100,
      speed: 5.8,
      turnSpeed: 0.68,
      turretSpeed: 0.42,
      damage: 28,
      reload: 1.2,
      armor: 0,
      ...opts.stats,
    };
    this.health = this.stats.maxHealth;
    this.root = new Mesh(`tank-${opts.id}`, scene);
    this.root.position.copyFrom(opts.position);
    this.root.position.y = terrainHeight(opts.position.x, opts.position.z);
    this.spawnPosition = this.root.position.clone();
    this.turret = new TransformNode(`turret-fallback-${opts.id}`, scene);
    this.barrel = new TransformNode(`barrel-fallback-${opts.id}`, scene);
    this.muzzle = new TransformNode(`muzzle-fallback-${opts.id}`, scene);
    this.healthBarFill = new Mesh(`hp-pending-${opts.id}`, scene);
    this.namePlane = new Mesh(`name-pending-${opts.id}`, scene);
    this.labelRoot = new TransformNode(`labels-pending-${opts.id}`, scene);
  }

  static async create(
    scene: Scene,
    opts: {
      id: string;
      name: string;
      team: Team;
      position: Vector3;
      isPlayer?: boolean;
      isAi?: boolean;
      stats?: Partial<TankStats>;
      onRespawn?: (position: Vector3) => void;
    },
  ) {
    const tank = new Tank(scene, opts);
    await tank.mountModel();
    return tank;
  }

  private async mountModel() {
    this.turret.dispose();
    this.barrel.dispose();
    this.muzzle.dispose();
    this.labelRoot.dispose();
    this.healthBarFill.dispose();
    this.namePlane.dispose();

    const model = await createTankModel(this.scene, this.id, this.team);
    model.hull.parent = this.root;
    model.turret.parent = this.root;
    this.turret = model.turret;
    this.barrel = model.barrel;
    this.muzzle = model.muzzle;
    this.barrelRestZ = model.barrel.position.z;
    this.halfLength = model.halfLength;
    this.halfWidth = model.halfWidth;
    this.hullTop = model.hullTop;
    this.tread = model.tread;
    this.turretHome.copyFrom(model.turret.position);
    this.useEuler(this.turret);
    this.useEuler(this.barrel);

    this.buildOverlays();
    this.buildContactShadow();
    this.buildParticles(model.exhaust);

    this.root.computeWorldMatrix(true);
    this.bodyHeight = model.height;
    this.labelRoot.position.y = this.bodyHeight + 0.7;
  }

  registerShadows(shadowGen: { addShadowCaster: (mesh: Mesh, includeDescendants?: boolean) => void }) {
    for (const mesh of this.root.getChildMeshes(false)) {
      const name = mesh.name;
      if (name.startsWith('hp') || name.startsWith('name-') || name.startsWith('contact') || name.startsWith('shield')) continue;
      shadowGen.addShadowCaster(mesh as Mesh);
    }
  }

  private buildOverlays() {
    this.labelRoot = new TransformNode(`labels-${this.id}`, this.scene);
    this.labelRoot.parent = this.root;
    this.labelRoot.billboardMode = Mesh.BILLBOARDMODE_ALL;

    const barBg = MeshBuilder.CreatePlane(`hpBg-${this.id}`, { width: 1.85, height: 0.18 }, this.scene);
    barBg.parent = this.labelRoot;
    barBg.isPickable = false;
    barBg.material = this.flatMat(`hpBgMat-${this.id}`, new Color3(0.05, 0.06, 0.08), true);

    this.healthBarFill = MeshBuilder.CreatePlane(`hpFill-${this.id}`, { width: 1.7, height: 0.11 }, this.scene);
    this.healthBarFill.parent = barBg;
    // Plane faces -Z, and the billboard turns that side toward the camera.
    this.healthBarFill.position.z = -0.03;
    this.healthBarFill.isPickable = false;
    this.healthBarFill.material = this.flatMat(
      `hpFillMat-${this.id}`,
      this.team === 'blue' ? new Color3(0.25, 0.9, 0.55) : new Color3(1, 0.32, 0.22),
      true,
    );

    // Names stay off the world view so they never eat the center of the screen.
    this.namePlane = MeshBuilder.CreatePlane(`name-${this.id}`, { width: 0.01, height: 0.01 }, this.scene);
    this.namePlane.parent = this.labelRoot;
    this.namePlane.isPickable = false;
    this.namePlane.setEnabled(false);

    // Player HP lives on the HUD; only other tanks keep a compact world bar.
    if (this.isPlayer) {
      barBg.setEnabled(false);
      this.healthBarFill.setEnabled(false);
    } else {
      barBg.scaling.setAll(0.85);
    }
  }

  private buildContactShadow() {
    const disc = MeshBuilder.CreateDisc(`contact-${this.id}`, { radius: 2.15, tessellation: 28 }, this.scene);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.04;
    disc.parent = this.root;
    disc.isPickable = false;
    const tex = new DynamicTexture(`contactTex-${this.id}`, { width: 128, height: 128 }, this.scene, false);
    const ctx = tex.getContext();
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    tex.update();
    const mat = new StandardMaterial(`contactMat-${this.id}`, this.scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.opacityTexture = tex;
    mat.backFaceCulling = false;
    mat.zOffset = -2;
    mat.disableDepthWrite = true;
    disc.material = mat;
  }

  private buildParticles(exhaust: TransformNode | null) {
    const tex = getSoftParticleTexture(this.scene);
    if (exhaust) {
      const anchor = new Mesh(`exhaustAnchor-${this.id}`, this.scene);
      anchor.parent = exhaust;
      anchor.isVisible = false;
      anchor.isPickable = false;
      const ps = new ParticleSystem(`exhaust-${this.id}`, 48, this.scene);
      ps.particleTexture = tex;
      ps.emitter = anchor;
      ps.isLocal = true;
      ps.minEmitBox = new Vector3(-0.25, -0.05, -0.05);
      ps.maxEmitBox = new Vector3(0.25, 0.08, 0.05);
      ps.color1 = new Color4(0.75, 0.88, 1, 0.45);
      ps.color2 = new Color4(0.45, 0.7, 1, 0.2);
      ps.colorDead = new Color4(0.6, 0.75, 1, 0);
      ps.minSize = 0.15;
      ps.maxSize = 0.45;
      ps.minLifeTime = 0.12;
      ps.maxLifeTime = 0.32;
      ps.emitRate = 0;
      ps.direction1 = new Vector3(-0.3, 0.15, -1.2);
      ps.direction2 = new Vector3(0.3, 0.45, -2.4);
      ps.minEmitPower = 1.2;
      ps.maxEmitPower = 2.8;
      ps.updateSpeed = 0.016;
      ps.start();
      this.exhaustPs = ps;
    }

    const dust = new ParticleSystem(`dust-${this.id}`, 36, this.scene);
    dust.particleTexture = tex;
    dust.emitter = this.root;
    dust.isLocal = true;
    dust.minEmitBox = new Vector3(-1.25, 0.05, -1.4);
    dust.maxEmitBox = new Vector3(1.25, 0.25, 1.3);
    dust.color1 = new Color4(0.62, 0.48, 0.32, 0.28);
    dust.color2 = new Color4(0.4, 0.3, 0.2, 0.12);
    dust.colorDead = new Color4(0.35, 0.28, 0.18, 0);
    dust.minSize = 0.35;
    dust.maxSize = 0.9;
    dust.minLifeTime = 0.25;
    dust.maxLifeTime = 0.6;
    dust.emitRate = 0;
    dust.direction1 = new Vector3(-0.6, 0.2, -0.4);
    dust.direction2 = new Vector3(0.6, 0.8, 0.4);
    dust.minEmitPower = 0.3;
    dust.maxEmitPower = 1.1;
    dust.gravity = new Vector3(0, -0.4, 0);
    dust.updateSpeed = 0.016;
    dust.start();
    this.dustPs = dust;
  }

  private useEuler(node: TransformNode) {
    node.rotationQuaternion = null;
  }

  get position() {
    return this.root.position;
  }

  getMuzzleWorldPosition(): Vector3 {
    return this.muzzle.getAbsolutePosition();
  }

  getAimDirection(): Vector3 {
    this.barrel.computeWorldMatrix(true);
    this.muzzle.computeWorldMatrix(true);
    const origin = this.barrel.getAbsolutePosition();
    const dir = this.muzzle.getAbsolutePosition().subtract(origin);
    if (dir.lengthSquared() < 1e-6) {
      const angle = this.yaw + this.turretYaw;
      return new Vector3(Math.sin(angle), Math.sin(this.gunPitch), Math.cos(angle)).normalize();
    }
    return dir.normalize();
  }

  /** Flat facing used by the chase camera when the gun is elevated. */
  getFacingDirection(): Vector3 {
    return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  setYaw(yaw: number) {
    this.yaw = yaw;
  }

  nudgeGunPitch(delta: number) {
    this.setGunPitch(this.gunPitch + delta);
  }

  setGunPitch(pitch: number) {
    this.gunPitch = Math.max(-0.05, Math.min(0.12, pitch));
    this.applyGunPose();
  }

  /** Yaw and a small elevation move the turret and barrel as one rigid gun. */
  private applyGunPose() {
    if (this.turretLoose) return;
    this.turret.rotationQuaternion = null;
    this.turret.rotation.x = -this.gunPitch;
    this.turret.rotation.y = this.turretYaw;
    this.turret.rotation.z = 0;
    this.barrel.rotationQuaternion = null;
    this.barrel.rotation.set(0, 0, 0);
    this.barrel.position.z = this.barrelRestZ;
  }

  aimGun(desiredPitch: number, dt: number) {
    if (!this.alive) return;
    const delta = Math.max(-0.05, Math.min(0.12, desiredPitch)) - this.gunPitch;
    const maxStep = this.stats.turretSpeed * dt;
    if (Math.abs(delta) <= maxStep) this.setGunPitch(desiredPitch);
    else this.setGunPitch(this.gunPitch + Math.sign(delta) * maxStep);
  }

  occupies(local: Vector3) {
    const x = Math.abs(local.x);
    const y = local.y;
    const z = Math.abs(local.z);
    const hull = x < this.halfWidth * 0.98 && y > -0.2 && y < this.hullTop && z < this.halfLength * 1.05;
    const turret = x < this.halfWidth * 0.72 && y > this.hullTop * 0.45 && y < this.bodyHeight + 0.35 && z < this.halfLength * 0.55;
    const gun = x < 0.4 && y > 0.65 && y < this.bodyHeight + 0.2 && local.z > 0.15 && local.z < this.halfLength + 1.7;
    return hull || turret || gun;
  }

  containsWorld(point: Vector3) {
    return this.occupies(this.worldToLocal(point));
  }

  worldToLocal(point: Vector3) {
    this.root.computeWorldMatrix(true);
    const inverse = Matrix.Invert(this.root.getWorldMatrix());
    return Vector3.TransformCoordinates(point, inverse);
  }

  setTurretYaw(localYaw: number) {
    this.turretYaw = localYaw;
    this.applyGunPose();
  }

  applyMovement(dt: number, forwardInput: number, turnInput: number, boosting: boolean) {
    if (!this.alive) return;
    const targetSpeed = driveSpeed(forwardInput, this.stats.speed, boosting || this.boostTimer > 0);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6);
    this.setYaw(this.yaw + turnInput * this.stats.turnSpeed * dt);

    const dir = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.root.position.addInPlace(dir.scale(this.speed * dt));

    const limit = PLAY_HALF;
    this.root.position.x = Math.max(-limit, Math.min(limit, this.root.position.x));
    this.root.position.z = Math.max(-limit, Math.min(limit, this.root.position.z));
    this.alignToGround(dt);
  }

  aimTurret(targetWorldYaw: number, dt: number) {
    if (!this.alive) return;
    let desiredLocal = targetWorldYaw - this.yaw;
    while (desiredLocal > Math.PI) desiredLocal -= Math.PI * 2;
    while (desiredLocal < -Math.PI) desiredLocal += Math.PI * 2;

    let delta = desiredLocal - this.turretYaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    const maxStep = this.stats.turretSpeed * dt;
    if (Math.abs(delta) <= maxStep) this.setTurretYaw(desiredLocal);
    else this.setTurretYaw(this.turretYaw + Math.sign(delta) * maxStep);
  }

  canFire() {
    return this.alive && this.reloadTimer <= 0;
  }

  onFired() {
    this.reloadTimer = this.stats.reload;
  }

  takeDamage(_amount: number, hit?: { part: TankPart; face: ArmorFace }): number {
    if (!this.alive || this.spawnGuard > 0) return 0;
    let dmg = resolveHitDamage(this.stats.maxHealth, this.stats.armor, hit?.part ?? 'hull', hit?.face ?? 'front');
    if (this.shieldTimer > 0) dmg = Math.max(1, Math.floor(dmg * 0.35));
    this.health = Math.max(0, this.health - dmg);
    this.updateHealthBar();
    if (this.health <= 0) this.die();
    return dmg;
  }

  heal(amount: number) {
    if (!this.alive) return;
    this.health = Math.min(this.stats.maxHealth, this.health + amount);
    this.updateHealthBar();
  }

  activateShield(duration = 4) {
    this.shieldTimer = duration;
    if (!this.shieldMesh) {
      this.shieldMesh = createShieldInstance(`shield-${this.id}`);
      if (this.shieldMesh) {
        this.shieldMesh.parent = this.root;
        this.shieldMesh.position.y = 0.04;
        this.shieldMesh.isPickable = false;
      }
    }
    this.shieldMesh?.setEnabled(true);
  }

  activateBoost(duration = 2.5) {
    this.boostTimer = duration;
  }

  private die() {
    this.alive = false;
    this.speed = 0;
    this.respawnTimer = 4.6;
    this.deathAnim = 2.15;
    this.shieldMesh?.setEnabled(false);
    this.releaseTurret();
    if (this.dustPs) this.dustPs.emitRate = 0;
    if (this.exhaustPs) this.exhaustPs.emitRate = 0;
  }

  private releaseTurret() {
    if (this.turretLoose) return;
    this.turret.computeWorldMatrix(true);
    const world = this.turret.getWorldMatrix();
    const pos = world.getTranslation();
    this.turretQuat.copyFrom(Quaternion.FromRotationMatrix(world));
    this.turret.setParent(null);
    this.turret.position.copyFrom(pos);
    this.turret.rotationQuaternion = this.turretQuat.clone();
    const side = Math.cos(this.yaw);
    const nose = Math.sin(this.yaw);
    this.turretVel.set(side * 4.4 + nose * 1.6, 9.4, -side * 0.2 + nose * 1.2);
    this.turretSpin.set(2.2 + Math.random() * 2, 1.4 + Math.random(), 3 + Math.random() * 2);
    this.turretLoose = true;
  }

  private stepTurret(dt: number) {
    if (!this.turretLoose || !this.turret.rotationQuaternion) return;
    this.turretVel.y -= 14 * dt;
    this.turret.position.addInPlace(this.turretVel.scale(dt));
    const spin = Quaternion.RotationYawPitchRoll(this.turretSpin.y * dt, this.turretSpin.x * dt, this.turretSpin.z * dt);
    this.turret.rotationQuaternion = spin.multiply(this.turret.rotationQuaternion);
    const ground = terrainHeight(this.turret.position.x, this.turret.position.z) + 0.25;
    if (this.turret.position.y < ground) {
      this.turret.position.y = ground;
      this.turretVel.y *= -0.28;
      this.turretVel.x *= 0.62;
      this.turretVel.z *= 0.62;
      this.turretSpin.scaleInPlace(0.7);
    }
  }

  private reseatTurret() {
    this.turret.setParent(this.root);
    this.turret.position.copyFrom(this.turretHome);
    this.turret.setEnabled(true);
    this.barrel.position.z = this.barrelRestZ;
    this.applyGunPose();
    this.turretLoose = false;
    this.turretVel.setAll(0);
  }

  tryRespawn() {
    if (this.alive) return;
    this.health = this.stats.maxHealth;
    this.alive = true;
    this.speed = 0;
    this.deathAnim = 0;
    this.spawnGuard = 1.6;
    this.reseatTurret();
    this.root.position.copyFrom(this.spawnPosition);
    this.root.setEnabled(true);
    this.respawnBlend = 0.01;
    this.root.scaling.setAll(0.72);
    this.updateHealthBar();
    this.onRespawn?.(this.position.clone());
  }

  update(dt: number) {
    if (this.reloadTimer > 0) this.reloadTimer -= dt;
    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      if (this.shieldMesh) this.shieldMesh.rotation.y += dt * 0.45;
      if (this.shieldTimer <= 0) this.shieldMesh?.setEnabled(false);
    }
    if (this.boostTimer > 0) this.boostTimer -= dt;
    if (this.spawnGuard > 0) this.spawnGuard -= dt;

    if (this.alive) {
      this.alignToGround(dt);
      this.travel += this.speed * dt;
      if (this.tread) this.tread.uOffset = this.travel * 0.16;
      if (this.dustPs) this.dustPs.emitRate = Math.min(28, Math.abs(this.speed) * 1.8);
      if (this.exhaustPs) this.exhaustPs.emitRate = this.boostTimer > 0 ? 55 : 0;
      if (this.respawnBlend < 1) {
        this.respawnBlend = Math.min(1, this.respawnBlend + dt * 2.2);
        const scale = 0.72 + 0.28 * this.respawnBlend;
        this.root.scaling.setAll(scale);
      }
      this.syncLabelVisibility();
    }

    if (!this.alive) {
      if (this.deathAnim > 0) {
        this.deathAnim -= dt;
        this.stepTurret(dt);
        if (this.deathAnim <= 0) {
          this.root.setEnabled(false);
          this.turret.setEnabled(false);
        }
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.tryRespawn();
    }
  }

  private alignToGround(dt: number) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const halfL = Math.max(1.2, this.halfLength * 0.82);
    const halfW = Math.max(0.7, this.halfWidth * 0.78);
    const sample = (along: number, side: number) =>
      terrainHeight(this.root.position.x + fx * along + rx * side, this.root.position.z + fz * along + rz * side);
    const fl = sample(halfL, -halfW);
    const fr = sample(halfL, halfW);
    const rl = sample(-halfL, -halfW);
    const rr = sample(-halfL, halfW);
    const front = (fl + fr) * 0.5;
    const rear = (rl + rr) * 0.5;
    const left = (fl + rl) * 0.5;
    const right = (fr + rr) * 0.5;
    const pitch = Math.max(-0.48, Math.min(0.48, Math.atan2(front - rear, halfL * 2)));
    const roll = Math.max(-0.42, Math.min(0.42, Math.atan2(right - left, halfW * 2)));
    const k = 1 - Math.exp(-8 * dt);
    this.smoothPitch += (pitch - this.smoothPitch) * k;
    this.smoothRoll += (roll - this.smoothRoll) * k;
    const targetY = (fl + fr + rl + rr) * 0.25;
    this.root.position.y += (targetY - this.root.position.y) * Math.min(1, k * 1.6);

    const forward = new Vector3(fx, Math.sin(this.smoothPitch), fz).normalize();
    const rightVec = new Vector3(rx, Math.sin(this.smoothRoll), rz);
    const up = Vector3.Cross(forward, rightVec).normalize();
    const orthoRight = Vector3.Cross(up, forward).normalize();
    const orthoForward = Vector3.Cross(orthoRight, up).normalize();
    Matrix.FromXYZAxesToRef(orthoRight, up, orthoForward, this.pose);
    if (!this.root.rotationQuaternion) this.root.rotationQuaternion = new Quaternion();
    Quaternion.FromRotationMatrixToRef(this.pose, this.root.rotationQuaternion);
  }

  classifyHit(point: Vector3, velocity: Vector3): { part: TankPart; face: ArmorFace } {
    const local = this.worldToLocal(point);
    return {
      part: tankPart(local.x, local.y, local.z),
      // Face comes from approach direction so side/rear shots stop reading as FRONT HULL.
      face: armorFace(Math.sin(this.yaw), Math.cos(this.yaw), velocity.x, velocity.z),
    };
  }

  private syncLabelVisibility() {
    this.namePlane.setEnabled(false);
    if (this.isPlayer) {
      this.healthBarFill.setEnabled(false);
      this.scene.getMeshByName(`hpBg-${this.id}`)?.setEnabled(false);
      return;
    }
    const camera = this.scene.activeCamera;
    const engine = this.scene.getEngine();
    if (!camera) return;
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const projected = Vector3.Project(
      this.position.add(new Vector3(0, this.bodyHeight, 0)),
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      camera.viewport.toGlobal(width, height),
    );
    const hide = labelBlockedByHud(projected.x, projected.y, projected.z, width, height);
    this.healthBarFill.setEnabled(!hide);
    this.scene.getMeshByName(`hpBg-${this.id}`)?.setEnabled(!hide);
  }

  private updateHealthBar() {
    const ratio = Math.max(0, this.health / this.stats.maxHealth);
    const half = 0.85;
    this.healthBarFill.scaling.x = Math.max(0.05, ratio);
    this.healthBarFill.position.x = -half * (1 - ratio);
  }

  private flatMat(name: string, color: Color3, emissive = false) {
    const material = new StandardMaterial(name, this.scene);
    material.diffuseColor = color;
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    if (emissive) {
      material.emissiveColor = color;
      material.disableLighting = true;
    }
    return material;
  }

  dispose() {
    this.exhaustPs?.dispose(false);
    this.dustPs?.dispose(false);
    this.shieldMesh?.dispose();
    this.root.dispose();
  }
}
