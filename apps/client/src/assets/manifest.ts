/**
 * The ONLY place where visual assets are registered.
 * Phase 0 uses procedural placeholders; swapping in real art later means adding entries
 * to `images` (and pointing scenes at their keys) without touching game logic.
 */

export interface ImageAsset {
  /** Phaser texture key. */
  key: string;
  /** URL relative to the Vite public root or an imported asset URL. */
  url: string;
}

export const assetManifest = {
  images: [] as readonly ImageAsset[],

  placeholders: {
    /** Canvas background (volcanic ash night). */
    backgroundColor: '#15130f',
    /** Isometric diamond tile drawn with Graphics. 2:1 ratio. */
    isoTile: {
      width: 64,
      height: 32,
      fillColors: [0x4f4a3e, 0x5c5647] as const,
      strokeColor: 0x2a2620,
      strokeAlpha: 0.9,
    },
  },
} as const;
