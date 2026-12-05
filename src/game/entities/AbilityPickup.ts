import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { AbilityId } from '../../store/gameStore';
import type { Tank } from './Tank';
import { terrainHeight } from '../scenes/terrain';

const COLORS: Record<AbilityId, Color3> = {
  shield: new Color3(0.35, 0.85, 1),
  boost: new Color3(1, 0.86, 0.2),
  missile: new Color3(1, 0.45, 0.15),
  repair: new Color3(0.35, 1, 0.45),
};

/** A glowing crate. Driving the player's tank through it grants one ability charge. */
export class AbilityPickup {
  readonly ability: AbilityId;
  alive = true;
  private readonly root: Mesh;
  private readonly baseY: number;
  private spin = Math.random() * Math.PI;

  constructor(scene: Scene, position: Vector3, ability: AbilityId) {
    this.ability = ability;
    const color = COLORS[ability];
    const ground = terrainHeight(position.x, position.z);
    this.baseY = ground + 1.15;
    this.root = MeshBuilder.CreateBox(`reward-${ability}-${Date.now()}`, { size: 1.15 }, scene);
    this.root.position.set(position.x, this.baseY, position.z);
    this.root.isPickable = false;
    const mat = new StandardMaterial(`rewardMat-${this.root.name}`, scene);
    mat.diffuseColor = color;
    mat.emissiveColor = color.scale(0.85);
    mat.disableLighting = true;
    this.root.material = mat;

    const band = MeshBuilder.CreateTorus(`rewardRing-${this.root.name}`, { diameter: 1.7, thickness: 0.08, tessellation: 20 }, scene);
    band.parent = this.root;
    band.position.y = -0.15;
    band.material = mat;
    band.isPickable = false;
  }

  update(dt: number, player: Tank) {
    if (!this.alive) return false;
    this.spin += dt * 1.6;
    this.root.rotation.y = this.spin;
    this.root.position.y = this.baseY + Math.sin(this.spin * 2) * 0.18;
    if (!player.alive) return false;
    const dx = player.position.x - this.root.position.x;
    const dz = player.position.z - this.root.position.z;
    if (dx * dx + dz * dz < 2.6 * 2.6) {
      this.dispose();
      return true;
    }
    return false;
  }

  dispose() {
    if (!this.alive) return;
    this.alive = false;
    this.root.dispose(false, true);
  }
}
