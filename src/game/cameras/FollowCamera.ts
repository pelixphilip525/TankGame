import { FreeCamera, Ray, Scene, Vector3, type Mesh } from '@babylonjs/core';
import type { Tank } from '../entities/Tank';
import { terrainHeight } from '../scenes/terrain';

/** Chase camera that stays behind the aim direction and slides out of cover. */
export class FollowCameraController {
  camera: FreeCamera;
  private distance = 12.2;
  optic = 0;
  private currentPos = new Vector3(0, 8, -18);
  private currentTarget = new Vector3(0, 1.6, 4);
  private initialized = false;

  constructor(scene: Scene, _canvas: HTMLCanvasElement) {
    this.camera = new FreeCamera('chaseCam', this.currentPos.clone(), scene);
    this.camera.fov = 0.9;
    this.camera.minZ = 0.15;
    this.camera.maxZ = 600;
    this.camera.inertia = 0;
    scene.activeCamera = this.camera;
  }

  /** 0 is the chase view. Any other value is the gunsight magnification. */
  setOptic(magnification: number) {
    this.optic = magnification;
    if (magnification <= 0) {
      this.distance = 12.2;
      this.camera.fov = 0.9;
    }
  }

  update(_dt: number, tank: Tank, blockers: Mesh[] = []) {
    if (!tank.alive) return;

    if (this.optic > 0) {
      const aim = tank.getAimDirection();
      const eye = tank.getMuzzleWorldPosition().add(aim.scale(0.55));
      const look = eye.add(aim.scale(120));
      this.camera.fov = Math.max(0.08, 1.05 / this.optic);
      this.camera.upVector.copyFromFloats(0, 1, 0);
      this.currentPos.copyFrom(eye);
      this.currentTarget.copyFrom(look);
      this.camera.position.copyFrom(eye);
      this.camera.setTarget(look);
      this.initialized = true;
      return;
    }

    const aim = tank.getAimDirection();
    const muzzle = tank.getMuzzleWorldPosition();
    const origin = tank.position.add(new Vector3(0, 1.7, 0));
    let desiredPos = muzzle.add(aim.scale(-this.distance)).add(new Vector3(0, 2.4, 0));
    const desiredTarget = muzzle.add(aim.scale(80));

    const offset = desiredPos.subtract(origin);
    const dist = offset.length();
    if (dist > 0.2 && blockers.length) {
      const dir = offset.scale(1 / dist);
      const ray = new Ray(origin, dir, dist);
      let closest = dist;
      for (const mesh of blockers) {
        if (!mesh.isEnabled()) continue;
        const hit = ray.intersectsMesh(mesh, true);
        if (hit.hit && hit.distance < closest) closest = hit.distance;
      }
      if (closest < dist - 0.3) {
        desiredPos = origin.add(dir.scale(Math.max(3.4, closest - 0.55)));
      }
    }

    const ground = terrainHeight(desiredPos.x, desiredPos.z) + 1.4;
    if (desiredPos.y < ground) desiredPos.y = ground;

    if (!this.initialized) {
      this.currentPos.copyFrom(desiredPos);
      this.currentTarget.copyFrom(desiredTarget);
      this.initialized = true;
    }

    this.currentPos.copyFrom(desiredPos);
    this.currentTarget.copyFrom(desiredTarget);

    this.camera.position.copyFrom(this.currentPos);
    this.camera.setTarget(this.currentTarget);
  }
}
