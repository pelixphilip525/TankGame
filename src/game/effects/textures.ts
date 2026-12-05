import { DynamicTexture, type Scene, type Texture } from '@babylonjs/core';

export function getSoftParticleTexture(scene: Scene): Texture {
  const store = (scene.metadata ??= {}) as { softParticle?: DynamicTexture };
  if (store.softParticle) return store.softParticle;

  const size = 64;
  const texture = new DynamicTexture('softParticle', { width: size, height: size }, scene, false);
  const ctx = texture.getContext();
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  texture.update();
  store.softParticle = texture;
  return texture;
}
