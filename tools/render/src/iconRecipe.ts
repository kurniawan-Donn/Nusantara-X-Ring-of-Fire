import { ICON, iconGroup } from './iconSpec';
import { validateRecipe } from './recipe';

/**
 * Icon recipes (recipes/icons, Fase Aset-3). An icon is a list of layers, back to front; each
 * layer has its own items or uses a shared recipe (`_name`). A shared recipe with a `frame` (the
 * hourglass) also fixes the camera, and may not be moved: it looks the same in every icon.
 */
export interface IconFrame {
  /** Blender units across the canvas. */
  width: number;
  /** Height (BU) shown at the canvas centre. */
  z: number;
  /** Camera elevation in degrees: 15 by default, up to 30 for contents seen from above. */
  elevation: number;
}
export interface LayerMove {
  /** Screen BU, right and up. */
  at?: [number, number];
  /** Degrees clockwise on screen. */
  roll?: number;
  scale?: number;
}
export interface SharedLayer {
  name: string;
  frame?: IconFrame;
  items: unknown[];
}
export interface IconRecipe {
  name: string;
  /** Icon key in the manifest (itemart. / hudart. / cityart.icon.). */
  key: string;
  frame?: IconFrame;
  layers: (LayerMove & ({ use: string } | { name: string; items: unknown[] }))[];
}
export interface ResolvedIcon {
  name: string;
  key: string;
  frame: IconFrame;
  layers: (LayerMove & { name: string; items: unknown[] })[];
}

/** Fills in shared layers; throws with every problem found. */
export function resolveIcon(recipe: IconRecipe, shared: (name: string) => SharedLayer | null, palette: Readonly<Record<string, string>>): ResolvedIcon {
  const errors: string[] = [];
  if (!iconGroup(recipe.key)) errors.push(`${recipe.key} is not an icon key`);
  let frame = recipe.frame;
  const layers: ResolvedIcon['layers'] = [];
  for (const layer of recipe.layers ?? []) {
    if ('use' in layer) {
      const { use, ...move } = layer;
      const s = shared(use);
      if (!s) {
        errors.push(`no shared layer ${use}`);
        continue;
      }
      if (s.frame) {
        if (recipe.frame || Object.keys(move).length) errors.push(`${use} fixes the frame: it can not move, scale or get another camera`);
        frame = s.frame;
      }
      layers.push({ ...move, name: s.name, items: s.items });
    } else layers.push(layer);
  }
  if (layers.length === 0) errors.push('no layers');
  if (!frame || !(frame.width > 0) || !Number.isFinite(frame.z)) errors.push('frame needs width and z');
  else if (!(frame.elevation >= ICON.elevation.min && frame.elevation <= ICON.elevation.max)) errors.push(`frame needs an elevation of ${ICON.elevation.min}–${ICON.elevation.max}°`);
  for (const l of layers) errors.push(...validateRecipe({ name: l.name, key: 'cityart.icon', items: l.items }, palette).map((e) => `${l.name}: ${e}`));
  if (errors.length || !frame) throw new Error(`${recipe.name}: ${errors.join('; ')}`);
  return { name: recipe.name, key: recipe.key, frame, layers };
}
