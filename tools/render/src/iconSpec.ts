import { BLENDER_VERSION, RENDER } from './spec';

/**
 * Numbers of the 2D icons (Fase Aset-3). Kept apart from spec.ts on purpose: nothing here reaches
 * the city sprites, the background or its layout hash. Palette and Cycles settings are shared.
 */
export const ICON = {
  /** Render size and file size (px): an exact 16× reduction. */
  renderSize: 1024,
  fileSize: 64,
  /**
   * Camera elevation per icon (recipe `frame.elevation`). 15° by default instead of the city's 30°:
   * at 30° the top plate of the hourglass hid its upper bulb. Up to 30° for contents seen from above.
   */
  elevation: { min: 15, max: 30 },
  outlineColor: [0x15, 0x13, 0x0f] as const,
  /** Outline width and largest circle around the art, as shares of the icon width. */
  groups: {
    item: { outline: 0.03, fill: 0.92 },
    hud: { outline: 0.05, fill: 0.94 },
    city: { outline: 0.07, fill: 0.94 },
  },
  /**
   * Key light from the front left (tile south, slightly west). The city sun stands behind the
   * object as seen by the camera, which would leave both visible sides of a small icon dark.
   */
  sun: { fromTile: [-0.3, 1] as const, elevation: 40, strength: 3, angle: 3 },
  fill: { fromTile: [1, 0] as const, elevation: 30, strength: 1 },
  world: { color: [1, 1, 1] as const, strength: 0.25 },
  samples: 32,
} as const;
export type IconGroup = keyof typeof ICON.groups;

/** Manifest key → outline and fill group (null = not an icon key). */
export function iconGroup(key: string): IconGroup | null {
  if (key.startsWith('itemart.')) return 'item';
  if (key.startsWith('hudart.')) return 'hud';
  if (key.startsWith('cityart.icon.')) return 'city';
  return null;
}

/** The spec JSON of the Blender job `icon` (same field names as buildRenderSpec, read by nx.py). */
export function buildIconSpec(preview = false) {
  return {
    blenderVersion: BLENDER_VERSION,
    camera: { icon: { size: preview ? 256 : ICON.renderSize } },
    sun: ICON.sun,
    fill: ICON.fill,
    world: ICON.world,
    cycles: { ...RENDER.cycles, samples: preview ? 8 : ICON.samples },
    palette: RENDER.palette,
  };
}
