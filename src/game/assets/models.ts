import { LoadAssetContainerAsync, type AssetContainer, type Scene } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

const cache = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();

export function loadModel(scene: Scene, file: string) {
  let bucket = cache.get(scene);
  if (!bucket) {
    bucket = new Map();
    cache.set(scene, bucket);
  }
  let pending = bucket.get(file);
  if (!pending) {
    pending = LoadAssetContainerAsync(`/assets/models/${file}?v=4`, scene);
    bucket.set(file, pending);
  }
  return pending;
}
