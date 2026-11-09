import Phaser from 'phaser';
import { assetManifest } from '../../assets/manifest';
import { CITY_SCENE_KEY } from './CityScene';

export const BOOT_SCENE_KEY = 'Boot';
/** Registry key holding the scene to start after loading (set by PhaserGame). */
export const START_SCENE_REGISTRY_KEY = 'startScene';

/** Loads every asset registered in the manifest, then hands off to the requested scene. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(BOOT_SCENE_KEY);
  }

  preload(): void {
    for (const image of assetManifest.images) {
      this.load.image(image.key, image.url);
    }
  }

  create(): void {
    const start = this.registry.get(START_SCENE_REGISTRY_KEY) as string | undefined;
    this.scene.start(start ?? CITY_SCENE_KEY);
  }
}
