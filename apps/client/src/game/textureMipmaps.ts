import type Phaser from 'phaser';

/** The parts of Phaser's WebGL texture wrapper used here (Phaser 4.2). */
interface GlTexture {
  pixels: unknown;
  width: number;
  height: number;
  flipY: boolean;
  wrapS: number;
  wrapT: number;
  format: number;
  update(pixels: unknown, width: number, height: number, flipY: boolean, wrapS: number, wrapT: number, minFilter: number, magFilter: number, format: number): void;
}
interface TextureUnits {
  units: (GlTexture | null)[];
  bind(texture: GlTexture, unit: number): void;
}

/**
 * Turns on trilinear mipmaps for the given (already loaded) textures only (Phase 11A-2).
 * The game config leaves `mipmapFilter` empty on purpose, so world map textures (terrain and fog
 * chunks, redrawn often) never pay for mipmap regeneration. Phaser only builds mipmaps for
 * power-of-two textures, which is why every city file has a power-of-two size (ASSET_SPEC.md).
 * Mirrors WebGLRenderer.setTextureFilter, with LINEAR_MIPMAP_LINEAR as the min filter.
 *
 * Wrapping is forced to CLAMP_TO_EDGE: Phaser gives every power-of-two texture REPEAT, and with
 * linear filtering + mipmaps the edge texels of a background piece then blend with the opposite
 * edge, which drew thin lines along the seams between pieces (Phase 11A-2 fix).
 * Returns how many textures got mipmaps.
 */
export function enableMipmaps(game: Phaser.Game, keys: readonly string[]): number {
  const renderer = game.renderer as unknown as { gl?: WebGLRenderingContext; glTextureUnits?: TextureUnits };
  const gl = renderer.gl;
  const units = renderer.glTextureUnits;
  if (!gl || !units) return 0;
  let done = 0;
  const previous = units.units[0] ?? null;
  for (const key of keys) {
    if (!game.textures.exists(key)) continue;
    const source = game.textures.get(key).source[0] as unknown as { glTexture?: GlTexture; width: number; height: number } | undefined;
    const texture = source?.glTexture;
    if (!texture || !isPowerOfTwo(texture.width) || !isPowerOfTwo(texture.height)) continue;
    units.bind(texture, 0);
    texture.update(texture.pixels, texture.width, texture.height, texture.flipY, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, texture.format);
    done++;
  }
  if (previous) units.bind(previous, 0);
  return done;
}

const isPowerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0;
