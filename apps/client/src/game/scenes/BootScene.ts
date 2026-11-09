import Phaser from 'phaser';
import { assetManifest } from '../../assets/manifest';
import { CITY_SCENE_KEY } from './CityScene';

export const BOOT_SCENE_KEY = 'Boot';

/** Loads every asset registered in the manifest, then hands off to the first real scene. */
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
    this.scene.start(CITY_SCENE_KEY);
  }
}
