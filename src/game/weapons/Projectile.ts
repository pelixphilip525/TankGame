import {
  Color3,
  InstancedMesh,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { createMissileInstance } from '../assets/loadBattleModels';

export interface ProjectileOptions {
  position: Vector3;
  direction: Vector3;
  speed: number;
  damage: number;
  ownerId: string;
  team: 'blue' | 'red';
  life?: number;
  radius?: number;
  guided?: boolean;
  color?: Color3;
}

interface ShellKit {
  body: Mesh;
}

const kits = new WeakMap<Scene, ShellKit>();

function kitFor(scene: Scene) {
  const existing = kits.get(scene);
  if (existing) return existing;

  const steel = new StandardMaterial('shellSteel', scene);
  steel.diffuseColor = new Color3(1, 0.62, 0.16);
  steel.emissiveColor = new Color3(1, 0.45, 0.05);
  steel.specularColor = new Color3(1, 0.85, 0.4);
  steel.disableLighting = true;

  const body = MeshBuilder.CreateCylinder('shellBody', { diameter: 0.22, height: 0.95, tessellation: 10 }, scene);
  body.rotation.x = Math.PI / 2;
  body.material = steel;
  body.isVisible = false;
  body.isPickable = false;

  const kit: ShellKit = { body };
  kits.set(scene, kit);
  return kit;
}

export class Projectile {
  mesh: TransformNode;
  velocity: Vector3;
  damage: number;
  ownerId: string;
  team: 'blue' | 'red';
  life: number;
  radius: number;
  guided: boolean;
  alive = true;
  previous: Vector3;

  private body: InstancedMesh;

  constructor(scene: Scene, opts: ProjectileOptions) {
    this.damage = opts.damage;
    this.ownerId = opts.ownerId;
    this.team = opts.team;
    this.life = opts.life ?? 5.2;
    this.radius = opts.radius ?? 0.22;
    this.guided = opts.guided ?? false;
    this.velocity = opts.direction.normalize().scale(opts.speed);
    this.previous = opts.position.clone();

    const kit = kitFor(scene);
    this.mesh = new TransformNode(`proj-${opts.ownerId}`, scene);
    this.mesh.position.copyFrom(opts.position);

    this.body = kit.body.createInstance(`shell-${opts.ownerId}`);
    this.body.parent = this.mesh;
    this.body.rotation.x = Math.PI / 2;
    this.body.isVisible = true;
    this.body.isPickable = false;

    if (this.guided) {
      const missile = createMissileInstance(`missile-${opts.ownerId}-${this.mesh.uniqueId}`);
      if (missile) {
        this.body.dispose();
        this.body = missile;
        missile.parent = this.mesh;
      }
    }
    this.aimShell();
  }

  update(dt: number, targetPos?: Vector3) {
    if (!this.alive) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.destroy();
      return;
    }

    this.previous.copyFrom(this.mesh.position);
    if (this.guided && targetPos) {
      const desired = targetPos.add(new Vector3(0, 1.1, 0)).subtract(this.mesh.position).normalize();
      const current = this.velocity.normalize();
      const steer = 1 - Math.exp(-5.5 * dt);
      const blended = Vector3.Lerp(current, desired, steer).normalize();
      const speed = this.velocity.length();
      this.velocity = blended.scale(speed);
    }

    this.mesh.position.addInPlace(this.velocity.scale(dt));
    this.aimShell();
  }

  private aimShell() {
    this.mesh.lookAt(this.mesh.position.add(this.velocity));
  }

  destroy() {
    if (!this.alive) return;
    this.alive = false;
    this.body.dispose();
    this.mesh.dispose();
  }
}
