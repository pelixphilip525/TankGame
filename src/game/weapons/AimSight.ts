import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { Tank } from '../entities/Tank';
import { terrainHeight } from '../scenes/terrain';

/** Compass-style azimuth mark that sits on the point the barrel is actually pointing at. */
export class AimSight {
  range = 0;
  onTarget = false;
  readonly impact = Vector3.Zero();
  private root: Mesh;
  private beam: Mesh;
  private ringMat: StandardMaterial;
  private beamMat: StandardMaterial;

  constructor(scene: Scene) {
    this.root = MeshBuilder.CreateDisc('aimSight', { radius: 0.22, tessellation: 16 }, scene);
    this.root.isPickable = false;
    this.root.billboardMode = Mesh.BILLBOARDMODE_ALL;

    this.ringMat = new StandardMaterial('aimRing', scene);
    this.ringMat.emissiveColor = new Color3(1, 0.86, 0.15);
    this.ringMat.diffuseColor = this.ringMat.emissiveColor;
    this.ringMat.disableLighting = true;
    this.ringMat.alpha = 0.9;
    this.ringMat.backFaceCulling = false;

    const ring = MeshBuilder.CreateTorus('aimTorus', { diameter: 1.7, thickness: 0.11, tessellation: 28 }, scene);
    ring.parent = this.root;
    ring.rotation.x = Math.PI / 2;
    ring.material = this.ringMat;
    ring.isPickable = false;

    this.root.material = this.ringMat;

    for (let i = 0; i < 12; i++) {
      const tick = MeshBuilder.CreateBox(
        `aimTick-${i}`,
        { width: i % 3 === 0 ? 0.045 : 0.025, height: i % 3 === 0 ? 0.28 : 0.16, depth: 0.02 },
        scene,
      );
      const angle = (i / 12) * Math.PI * 2;
      tick.parent = this.root;
      tick.position.set(Math.sin(angle) * 0.78, Math.cos(angle) * 0.78, 0);
      tick.rotation.z = -angle;
      tick.material = this.ringMat;
      tick.isPickable = false;
    }

    this.beamMat = new StandardMaterial('aimBeam', scene);
    this.beamMat.emissiveColor = new Color3(1, 0.92, 0.55);
    this.beamMat.diffuseColor = this.beamMat.emissiveColor;
    this.beamMat.disableLighting = true;
    this.beamMat.alpha = 0.28;
    this.beam = MeshBuilder.CreateBox('aimBeam', { width: 0.035, height: 0.035, depth: 1 }, scene);
    this.beam.material = this.beamMat;
    this.beam.isPickable = false;
    this.beam.setEnabled(false);
    this.root.setEnabled(false);
  }

  update(tank: Tank, others: Tank[], showMarker = true) {
    if (!tank.alive) {
      this.range = 0;
      this.onTarget = false;
      this.root.setEnabled(false);
      this.beam.setEnabled(false);
      return;
    }
    const origin = tank.getMuzzleWorldPosition();
    const dir = tank.getAimDirection();
    const hit = this.march(origin, dir, others, tank.id, tank.team);
    this.range = Vector3.Distance(origin, hit.point);
    this.impact.copyFrom(hit.point);
    this.onTarget = hit.onEnemy;
    this.root.setEnabled(showMarker);
    this.beam.setEnabled(false);
    this.root.position.copyFrom(hit.point);
    const scale = Math.min(5.5, Math.max(1.6, this.range * 0.045));
    this.root.scaling.setAll(scale);

    const span = hit.point.subtract(origin);
    const length = Math.max(0.2, span.length());
    this.beam.position.copyFrom(origin.add(span.scale(0.5)));
    this.beam.lookAt(hit.point);
    this.beam.scaling.set(1, 1, length);

    const color = this.onTarget ? new Color3(1, 0.22, 0.16) : new Color3(1, 0.86, 0.15);
    this.ringMat.emissiveColor = color;
    this.ringMat.diffuseColor = color;
  }

  private march(origin: Vector3, dir: Vector3, tanks: Tank[], ownerId: string, team: Tank['team']) {
    const step = 1.25;
    const max = 110;
    let previous = origin.clone();
    for (let traveled = step; traveled <= max; traveled += step) {
      const point = origin.add(dir.scale(traveled));
      const ground = terrainHeight(point.x, point.z) + 0.15;
      if (point.y <= ground) {
        const prevH = previous.y - (terrainHeight(previous.x, previous.z) + 0.15);
        const nextH = point.y - ground;
        const t = prevH / (prevH - nextH || 1);
        const land = Vector3.Lerp(previous, point, Math.min(1, Math.max(0, t)));
        // Soft lock: enemy near the aim ray before the ground hit.
        for (const tank of tanks) {
          if (!tank.alive || tank.id === ownerId || tank.team === team) continue;
          const center = tank.position.add(new Vector3(0, 1.05, 0));
          const to = center.subtract(origin);
          const along = Vector3.Dot(to, dir);
          if (along < 1 || along > traveled + 2) continue;
          const closest = origin.add(dir.scale(along));
          if (Vector3.Distance(closest, center) < 3.4) {
            return { point: land, onEnemy: true };
          }
        }
        return { point: land, onEnemy: false };
      }
      for (const tank of tanks) {
        if (!tank.alive || tank.id === ownerId) continue;
        if (tank.containsWorld(point)) {
          return { point, onEnemy: tank.team !== team };
        }
      }
      previous = point;
    }
    return { point: origin.add(dir.scale(max)), onEnemy: false };
  }

  dispose() {
    this.root.dispose(false, true);
    this.beam.dispose();
  }
}
