import Phaser from 'phaser';
import { assetManifest, cityImageAssets } from '../../assets/manifest';
import { loadStatus } from '../loadStatus';
import { enableMipmaps } from '../textureMipmaps';
import { CITY_SCENE_KEY } from './CityScene';

export const BOOT_SCENE_KEY = 'Boot';
/** Registry key holding the scene to start after loading (kept up to date by PhaserGame). */
export const START_SCENE_REGISTRY_KEY = 'startScene';
/** Registry key: true once every texture is loaded; only then may PhaserGame switch scenes. */
export const ASSETS_READY_REGISTRY_KEY = 'assetsReady';

/** Loads every asset registered in the manifest, then hands off to the requested scene. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(BOOT_SCENE_KEY);
  }

  preload(): void {
    loadStatus.set({ state: 'loading', progress: 0 });
    this.load.on(Phaser.Loader.Events.PROGRESS, (progress: number) => loadStatus.set({ state: 'loading', progress }));
    // On a retry only the missing files are requested again.
    for (const image of this.missing()) this.load.image(image.key, image.url);
  }

  create(): void {
    if (this.missing().length > 0) {
      loadStatus.onRetry(() => this.scene.restart());
      loadStatus.set({ state: 'failed', progress: 0 });
      return;
    }
    // City art is drawn from 0.3× to 0.75× of its file size: mipmaps keep it smooth (city only).
    const cityKeys = cityImageAssets().map((a) => a.key);
    const mipmapped = enableMipmaps(this.game, cityKeys);
    if (import.meta.env.DEV) console.info(`[assets] mipmaps on ${mipmapped}/${cityKeys.length} city textures (world map textures untouched)`);
    this.registry.set(ASSETS_READY_REGISTRY_KEY, true);
    loadStatus.onRetry(null);
    loadStatus.set({ state: 'ready', progress: 1 });
    const start = this.registry.get(START_SCENE_REGISTRY_KEY) as string | undefined;
    this.scene.start(start ?? CITY_SCENE_KEY);
  }

  private missing() {
    return [...assetManifest.images, ...cityImageAssets()].filter((image) => !this.textures.exists(image.key));
  }
}
