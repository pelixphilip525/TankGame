import {
  Color3,
  Color4,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  PointLight,
  Scene,
  StandardMaterial,
  Vector3,
  DynamicTexture,
} from '@babylonjs/core';
import explosionUrl from '../../assets/explosion.c4d?url';
import { getSoftParticleTexture } from './textures';

interface Boom {
  root: Mesh;
  flash: Mesh;
  fire: Mesh;
  smoke: Mesh;
  ring: Mesh;
  tongues: Mesh[];
  light: PointLight;
  sparks: ParticleSystem;
  smokePs: ParticleSystem;
  life: number;
  duration: number;
  scale: number;
  active: boolean;
}

interface Flash {
  mesh: Mesh;
  life: number;
  active: boolean;
}

export class CombatEffects {
  private scene: Scene;
  private floaters: { mesh: Mesh; life: number; vel: number }[] = [];
  private bursts: { system: ParticleSystem; life: number }[] = [];
  private debris: { mesh: Mesh; vel: Vector3; life: number }[] = [];
  private booms: Boom[] = [];
  private flashes: Flash[] = [];
  private soft: StandardMaterial;
  private fireMat: StandardMaterial;
  private smokeMat: StandardMaterial;
  private flashMat: StandardMaterial;

  constructor(scene: Scene) {
    this.scene = scene;
    const tex = getSoftParticleTexture(scene);

    this.soft = new StandardMaterial('boomFlash', scene);
    this.soft.emissiveColor = new Color3(1, 0.95, 0.75);
    this.soft.emissiveTexture = tex;
    this.soft.opacityTexture = tex;
    this.soft.disableLighting = true;
    this.soft.backFaceCulling = false;

    this.fireMat = new StandardMaterial('boomFire', scene);
    this.fireMat.emissiveColor = new Color3(1, 0.42, 0.08);
    this.fireMat.emissiveTexture = tex;
    this.fireMat.opacityTexture = tex;
    this.fireMat.disableLighting = true;
    this.fireMat.backFaceCulling = false;

    this.smokeMat = new StandardMaterial('boomSmoke', scene);
    this.smokeMat.emissiveColor = new Color3(0.22, 0.2, 0.18);
    this.smokeMat.emissiveTexture = tex;
    this.smokeMat.opacityTexture = tex;
    this.smokeMat.disableLighting = true;
    this.smokeMat.backFaceCulling = false;

    this.flashMat = new StandardMaterial('muzzleFlash', scene);
    this.flashMat.emissiveColor = new Color3(1, 0.86, 0.45);
    this.flashMat.emissiveTexture = tex;
    this.flashMat.opacityTexture = tex;
    this.flashMat.disableLighting = true;
    this.flashMat.backFaceCulling = false;

    const flame = this.paintFlame();
    this.fireMat.emissiveTexture = flame;
    this.fireMat.opacityTexture = flame;
    this.soft.emissiveTexture = flame;
    this.soft.opacityTexture = flame;

    for (let i = 0; i < 6; i++) this.booms.push(this.createBoom(i));
    for (let i = 0; i < 8; i++) this.flashes.push(this.createFlash(i));
  }

  /** Pull the embedded preview out of explosion.c4d and turn that round mask into the fireball core. */
  async prepare() {
    try {
      const bytes = new Uint8Array(await (await fetch(explosionUrl)).arrayBuffer());
      let start = -1;
      for (let i = 0; i < bytes.length - 3; i++) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
          start = i;
          break;
        }
      }
      if (start < 0) return;
      let end = bytes.length;
      for (let i = start + 2; i < bytes.length - 1; i++) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
          end = i + 2;
          break;
        }
      }
      const blob = new Blob([bytes.slice(start, end)], { type: 'image/jpeg' });
      const bitmap = await createImageBitmap(blob);
      const tex = new DynamicTexture('c4dFlame', { width: 256, height: 256 }, this.scene, false);
      const ctx = tex.getContext() as CanvasRenderingContext2D;
      ctx.drawImage(bitmap, 0, 0, 256, 256);
      const image = ctx.getImageData(0, 0, 256, 256);
      const px = image.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const blue = b > r + 18 && b > g + 8 && b > 70;
        if (!blue) {
          px[i + 3] = 0;
          continue;
        }
        const hot = Math.min(1, (b - 40) / 180);
        px[i] = 255;
        px[i + 1] = Math.floor(90 + 150 * hot);
        px[i + 2] = Math.floor(20 + 40 * hot);
        px[i + 3] = Math.floor(230 * Math.min(1, hot + 0.25));
      }
      ctx.putImageData(image, 0, 0);
      tex.update();
      tex.hasAlpha = true;
      this.soft.emissiveTexture = tex;
      this.soft.opacityTexture = tex;
      bitmap.close();
    } catch (error) {
      console.warn('explosion.c4d flame preview unavailable', error);
    }
  }

  private paintFlame() {
    const tex = new DynamicTexture('flameShape', { width: 256, height: 256 }, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 256);
    const glow = ctx.createRadialGradient(128, 150, 8, 128, 150, 118);
    glow.addColorStop(0, 'rgba(255,250,220,1)');
    glow.addColorStop(0.18, 'rgba(255,196,40,0.95)');
    glow.addColorStop(0.45, 'rgba(255,92,12,0.8)');
    glow.addColorStop(0.72, 'rgba(120,24,4,0.35)');
    glow.addColorStop(1, 'rgba(40,10,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(128, 150, 100, 118, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,20,0.85)';
    for (const [x, y, rx, ry, rot] of [
      [128, 70, 28, 70, 0],
      [86, 100, 22, 58, -0.5],
      [170, 96, 24, 62, 0.45],
      [128, 40, 16, 36, 0.1],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.update();
    tex.hasAlpha = true;
    return tex;
  }

  private sprite(name: string, material: StandardMaterial, size: number) {
    const mesh = MeshBuilder.CreatePlane(name, { size }, this.scene);
    mesh.material = material;
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }

  private createFlash(index: number): Flash {
    const mesh = this.sprite(`muzzle-${index}`, this.flashMat, 1.4);
    return { mesh, life: 0, active: false };
  }

  private createBoom(index: number): Boom {
    const root = new Mesh(`boom-${index}`, this.scene);
    root.isVisible = false;
    root.setEnabled(false);

    const flash = this.sprite(`boomFlash-${index}`, this.soft, 1);
    flash.parent = root;
    const fire = this.sprite(`boomFire-${index}`, this.fireMat, 1);
    fire.parent = root;
    const smoke = this.sprite(`boomSmoke-${index}`, this.smokeMat, 1);
    smoke.parent = root;
    smoke.position.y = 0.3;

    const tongues: Mesh[] = [];
    for (let t = 0; t < 3; t++) {
      const tongue = this.sprite(`boomTongue-${index}-${t}`, this.fireMat, 1.4);
      tongue.parent = root;
      tongue.billboardMode = Mesh.BILLBOARDMODE_NONE;
      tongue.rotation.y = (t / 3) * Math.PI;
      tongue.rotation.x = 0.15 * (t - 1);
      tongues.push(tongue);
    }

    const ring = MeshBuilder.CreateDisc(`boomRing-${index}`, { radius: 1, tessellation: 28 }, this.scene);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    ring.parent = root;
    ring.material = this.fireMat;
    ring.billboardMode = 0;
    ring.isPickable = false;

    const light = new PointLight(`boomLight-${index}`, Vector3.Zero(), this.scene);
    light.diffuse = new Color3(1, 0.55, 0.18);
    light.intensity = 0;
    light.range = 0;
    light.parent = root;
    light.setEnabled(false);

    const sparks = new ParticleSystem(`boomSparks-${index}`, 56, this.scene);
    sparks.particleTexture = getSoftParticleTexture(this.scene);
    sparks.emitter = root;
    sparks.createDirectedSphereEmitter(0.25, new Vector3(-1, 0.1, -1), new Vector3(1, 1, 1));
    sparks.color1 = new Color4(1, 0.9, 0.55, 1);
    sparks.color2 = new Color4(1, 0.35, 0.05, 1);
    sparks.colorDead = new Color4(0.25, 0.08, 0.02, 0);
    sparks.minSize = 0.15;
    sparks.maxSize = 0.55;
    sparks.minLifeTime = 0.25;
    sparks.maxLifeTime = 0.7;
    sparks.emitRate = 0;
    sparks.minEmitPower = 6;
    sparks.maxEmitPower = 14;
    sparks.gravity = new Vector3(0, -8, 0);
    sparks.updateSpeed = 0.016;

    const smokePs = new ParticleSystem(`boomSmokePs-${index}`, 24, this.scene);
    smokePs.particleTexture = getSoftParticleTexture(this.scene);
    smokePs.emitter = root;
    smokePs.color1 = new Color4(0.32, 0.28, 0.24, 0.45);
    smokePs.color2 = new Color4(0.12, 0.1, 0.09, 0.25);
    smokePs.colorDead = new Color4(0.08, 0.08, 0.08, 0);
    smokePs.minSize = 0.8;
    smokePs.maxSize = 2.4;
    smokePs.minLifeTime = 0.6;
    smokePs.maxLifeTime = 1.3;
    smokePs.emitRate = 0;
    smokePs.direction1 = new Vector3(-0.6, 1.2, -0.6);
    smokePs.direction2 = new Vector3(0.6, 3.2, 0.6);
    smokePs.minEmitPower = 0.8;
    smokePs.maxEmitPower = 2.2;
    smokePs.updateSpeed = 0.016;

    return {
      root,
      flash,
      fire,
      smoke,
      ring,
      tongues,
      light,
      sparks,
      smokePs,
      life: 0,
      duration: 1,
      scale: 1,
      active: false,
    };
  }

  muzzleFlash(position: Vector3, direction: Vector3) {
    const slot = this.flashes.find((flash) => !flash.active) ?? this.flashes[0];
    slot.active = true;
    slot.life = 0.09;
    slot.mesh.setEnabled(true);
    slot.mesh.position.copyFrom(position).addInPlace(direction.scale(0.35));
    slot.mesh.scaling.setAll(0.7);
    slot.mesh.visibility = 1;
  }

  explosion(position: Vector3, scale = 1) {
    const slot = this.booms.find((boom) => !boom.active) ?? this.booms.reduce((a, b) => (a.life < b.life ? a : b));
    slot.active = true;
    slot.life = 0.95;
    slot.duration = 0.95;
    slot.scale = scale;
    slot.root.position.copyFrom(position);
    slot.root.setEnabled(true);
    slot.flash.setEnabled(true);
    slot.fire.setEnabled(true);
    slot.smoke.setEnabled(true);
    slot.ring.setEnabled(true);
    for (const tongue of slot.tongues) tongue.setEnabled(true);
    slot.light.setEnabled(true);
    if (scale > 1.2) this.shards(position, scale);
    slot.sparks.reset();
    slot.sparks.minSize = 0.12 * scale;
    slot.sparks.maxSize = 0.5 * scale;
    slot.sparks.manualEmitCount = 48;
    slot.sparks.start();
    slot.smokePs.reset();
    slot.smokePs.minSize = 0.7 * scale;
    slot.smokePs.maxSize = 2.2 * scale;
    slot.smokePs.manualEmitCount = 16;
    slot.smokePs.start();
  }

  private shards(position: Vector3, scale: number) {
    for (let i = 0; i < 7; i++) {
      const mesh = MeshBuilder.CreateBox(
        `shard-${Date.now()}-${i}`,
        { width: 0.18 + Math.random() * 0.35, height: 0.08, depth: 0.28 },
        this.scene,
      );
      mesh.position.copyFrom(position);
      mesh.position.y += 0.8;
      const mat = new StandardMaterial(`shardMat-${Date.now()}-${i}`, this.scene);
      mat.diffuseColor = new Color3(0.25, 0.22, 0.16);
      mat.emissiveColor = new Color3(0.45, 0.12, 0.02);
      mesh.material = mat;
      mesh.isPickable = false;
      this.debris.push({
        mesh,
        vel: new Vector3((Math.random() - 0.5) * 9, 4 + Math.random() * 7, (Math.random() - 0.5) * 9).scale(scale),
        life: 1.1,
      });
    }
  }

  respawn(position: Vector3) {
    const ps = new ParticleSystem('respawn', 40, this.scene);
    ps.particleTexture = getSoftParticleTexture(this.scene);
    ps.emitter = position.add(new Vector3(0, 0.4, 0));
    ps.color1 = new Color4(0.5, 0.85, 1, 1);
    ps.color2 = new Color4(0.2, 0.45, 1, 0.6);
    ps.colorDead = new Color4(0.1, 0.3, 1, 0);
    ps.minSize = 0.2;
    ps.maxSize = 0.6;
    ps.minLifeTime = 0.25;
    ps.maxLifeTime = 0.6;
    ps.emitRate = 200;
    ps.createCylinderEmitter(1.6, 1, 0, 0);
    ps.minEmitPower = 1;
    ps.maxEmitPower = 3;
    ps.updateSpeed = 0.016;
    ps.start();
    this.bursts.push({ system: ps, life: 0.7 });
  }

  damageNumber(position: Vector3, amount: number, color = '#ff4444', tag = '') {
    const size = 512;
    const dt = new DynamicTexture(`dmg-${Date.now()}`, { width: size, height: 160 }, this.scene, false);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, 160);
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.fillStyle = color;
    ctx.lineWidth = 10;
    ctx.font = '800 42px Sora, Segoe UI, sans-serif';
    if (tag) {
      ctx.strokeText(tag, size / 2, 52);
      ctx.fillText(tag, size / 2, 52);
    }
    ctx.font = '800 78px Sora, Segoe UI, sans-serif';
    const text = `-${amount}`;
    ctx.strokeText(text, size / 2, 128);
    ctx.fillText(text, size / 2, 128);
    dt.update();

    const plane = MeshBuilder.CreatePlane(`dmgPlane-${Date.now()}`, { width: 3.6, height: 1.15 }, this.scene);
    plane.position = position.clone().add(new Vector3((Math.random() - 0.5) * 0.4, 2.8, 0));
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    plane.isPickable = false;
    const mat = new StandardMaterial(`dmgMat-${Date.now()}`, this.scene);
    mat.diffuseTexture = dt;
    mat.emissiveTexture = dt;
    mat.opacityTexture = dt;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    plane.material = mat;
    this.floaters.push({ mesh: plane, life: 1.25, vel: 1.6 });
  }

  update(dt: number) {
    for (const flash of this.flashes) {
      if (!flash.active) continue;
      flash.life -= dt;
      const k = Math.max(0, flash.life / 0.09);
      flash.mesh.visibility = k;
      flash.mesh.scaling.setAll(0.7 + (1 - k) * 1.6);
      if (flash.life <= 0) {
        flash.active = false;
        flash.mesh.setEnabled(false);
      }
    }

    for (const boom of this.booms) {
      if (!boom.active) continue;
      boom.life -= dt;
      const t = 1 - Math.max(0, boom.life) / boom.duration;
      const s = boom.scale;
      boom.flash.scaling.setAll(s * (0.6 + t * 2.4));
      boom.flash.visibility = Math.max(0, 1 - t * 4);
      boom.fire.scaling.setAll(s * (1.1 + t * 4.2));
      boom.fire.visibility = Math.max(0, 1 - t * 1.35);
      boom.tongues.forEach((tongue, index) => {
        const rise = 1 + t * (2.4 + index * 0.4);
        tongue.scaling.set(s * rise * 0.85, s * rise * 1.35, 1);
        tongue.position.y = t * (1.2 + index * 0.35);
        tongue.visibility = Math.max(0, 1 - t * 1.5);
        tongue.rotation.y += 0.01;
      });
      boom.smoke.scaling.setAll(s * (1.4 + t * 5.5));
      boom.smoke.position.y = 0.3 + t * 2.4;
      boom.smoke.visibility = Math.max(0, 0.7 * (1 - Math.max(0, t - 0.15) / 0.85));
      const ring = s * (0.8 + t * 7);
      boom.ring.scaling.set(ring, ring, 1);
      boom.ring.visibility = Math.max(0, 0.85 * (1 - t));
      boom.light.intensity = s * 36 * Math.max(0, 1 - t * 2.4);
      boom.light.range = 8 + s * 14;
      if (t > 0.08) {
        boom.sparks.stop();
        boom.smokePs.stop();
      }
      if (boom.life <= 0) {
        boom.active = false;
        boom.root.setEnabled(false);
        boom.light.setEnabled(false);
        boom.sparks.stop();
        boom.smokePs.stop();
      }
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const floater = this.floaters[i];
      floater.life -= dt;
      floater.mesh.position.y += floater.vel * dt;
      floater.mesh.visibility = Math.max(0, floater.life / 0.85);
      if (floater.life <= 0) {
        floater.mesh.material?.dispose(true, true);
        floater.mesh.dispose();
        this.floaters.splice(i, 1);
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      burst.life -= dt;
      if (burst.life <= 0) {
        burst.system.stop();
        burst.system.dispose(false);
        this.bursts.splice(i, 1);
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i];
      piece.life -= dt;
      piece.vel.y -= 9 * dt;
      piece.mesh.position.addInPlace(piece.vel.scale(dt));
      piece.mesh.rotation.x += dt * 4;
      piece.mesh.rotation.y += dt * 3;
      if (piece.life <= 0) {
        piece.mesh.material?.dispose();
        piece.mesh.dispose();
        this.debris.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const floater of this.floaters) floater.mesh.dispose();
    for (const burst of this.bursts) burst.system.dispose(false);
    for (const piece of this.debris) piece.mesh.dispose();
    for (const boom of this.booms) {
      boom.sparks.dispose(false);
      boom.smokePs.dispose(false);
      boom.root.dispose(false, true);
    }
    for (const flash of this.flashes) flash.mesh.dispose();
    this.floaters = [];
    this.bursts = [];
    this.debris = [];
    this.booms = [];
    this.flashes = [];
  }
}
