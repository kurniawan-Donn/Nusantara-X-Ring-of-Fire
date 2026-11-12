import Phaser from 'phaser';
import { assetManifest, cityImageAssets } from '../../assets/manifest';
import { enableMipmaps } from '../textureMipmaps';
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
    for (const image of [...assetManifest.images, ...cityImageAssets()]) {
      this.load.image(image.key, image.url);
    }
  }

  create(): void {
    // City art is drawn from 0.3× to 0.75× of its file size: mipmaps keep it smooth (city only).
    const cityKeys = cityImageAssets().map((a) => a.key);
    const mipmapped = enableMipmaps(this.game, cityKeys);
    if (import.meta.env.DEV) console.info(`[assets] mipmaps on ${mipmapped}/${cityKeys.length} city textures (world map textures untouched)`);
    const start = this.registry.get(START_SCENE_REGISTRY_KEY) as string | undefined;
    this.scene.start(start ?? CITY_SCENE_KEY);
  }
}
