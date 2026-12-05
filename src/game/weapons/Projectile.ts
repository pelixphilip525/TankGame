import {
  AbstractMesh,
  Color3,
  LoadAssetContainerAsync,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import shellUrl from '../../assets/TankShell.glb?url';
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
  ready: Promise<Mesh>;
  source: Mesh | null;
}

const kits = new WeakMap<Scene, ShellKit>();
/** Keep the projectile about barrel-sized — not a cannon, not a speck. */
const SHELL_LENGTH = 0.85;

function fallbackShell(scene: Scene) {
  const steel = new StandardMaterial('shellSteel', scene);
  steel.diffuseColor = new Color3(0.72, 0.7, 0.62);
  steel.emissiveColor = new Color3(0.18, 0.16, 0.1);
  steel.specularColor = new Color3(0.6, 0.55, 0.4);
  const body = MeshBuilder.CreateCylinder('shellBody', { diameter: 0.16, height: SHELL_LENGTH, tessellation: 10 }, scene);
  body.rotation.x = Math.PI / 2;
  body.material = steel;
  body.isVisible = false;
  body.isPickable = false;
  return body;
}

function kitFor(scene: Scene) {
  const existing = kits.get(scene);
  if (existing) return existing;

  const kit: ShellKit = {
    source: null,
    ready: LoadAssetContainerAsync(shellUrl, scene)
      .then((container) => {
        container.addAllToScene();
        const root = new Mesh('shellSource', scene);
        root.isVisible = false;
        root.isPickable = false;
        let min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
        let max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
        for (const mesh of container.meshes) {
          if (mesh === root || !(mesh instanceof Mesh) || !mesh.getTotalVertices()) continue;
          mesh.parent = root;
          mesh.isPickable = false;
          mesh.computeWorldMatrix(true);
          const bi = mesh.getHierarchyBoundingVectors(true);
          min = Vector3.Minimize(min, bi.min);
          max = Vector3.Maximize(max, bi.max);
        }
        const size = max.subtract(min);
        const longest = Math.max(size.x, size.y, size.z, 0.001);
        const scale = SHELL_LENGTH / longest;
        root.scaling.setAll(scale);
        // Center the shell on the projectile node.
        const center = min.add(max).scale(0.5);
        for (const mesh of root.getChildMeshes(false)) {
          mesh.position.subtractInPlace(center.scale(scale));
        }
        // Model forward is usually +Z or +Y; align long axis to local +Z for lookAt.
        if (size.y >= size.x && size.y >= size.z) root.rotation.x = Math.PI / 2;
        else if (size.x >= size.y && size.x >= size.z) root.rotation.z = -Math.PI / 2;
        root.setEnabled(false);
        kit.source = root;
        return root;
      })
      .catch((error) => {
        console.warn('TankShell.glb unavailable, using fallback', error);
        const body = fallbackShell(scene);
        kit.source = body;
        return body;
      }),
  };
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

  private body: AbstractMesh;

  constructor(scene: Scene, opts: ProjectileOptions) {
    this.damage = opts.damage;
    this.ownerId = opts.ownerId;
    this.team = opts.team;
    this.life = opts.life ?? 4.2;
    this.radius = opts.radius ?? 0.2;
    this.guided = opts.guided ?? false;
    this.velocity = opts.direction.normalize().scale(opts.speed);
    this.previous = opts.position.clone();

    this.mesh = new TransformNode(`proj-${opts.ownerId}`, scene);
    this.mesh.position.copyFrom(opts.position);

    const stub = fallbackShell(scene);
    stub.isVisible = true;
    stub.parent = this.mesh;
    this.body = stub;

    if (this.guided) {
      const missile = createMissileInstance(`missile-${opts.ownerId}-${this.mesh.uniqueId}`);
      if (missile) {
        this.body.dispose();
        this.body = missile;
        missile.parent = this.mesh;
      }
      this.aimShell();
      return;
    }

    const kit = kitFor(scene);
    void kit.ready.then((source) => {
      if (!this.alive) return;
      const clone = source.clone(`shell-${opts.ownerId}-${this.mesh.uniqueId}`, this.mesh);
      if (!clone) return;
      clone.setEnabled(true);
      clone.isVisible = true;
      clone.isPickable = false;
      this.body.dispose();
      this.body = clone;
    });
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
