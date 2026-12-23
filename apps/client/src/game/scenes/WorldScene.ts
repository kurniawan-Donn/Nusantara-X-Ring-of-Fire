import Phaser from 'phaser';
import {
  eruptionAreaTiles,
  worldEruptionStage,
  type EruptionTimes,
  inBounds,
  isRevealed,
  screenToTile,
  terrainAt,
  tileDiamond,
  positionAt,
  tileToScreen,
  zoneAt,
  type ScreenPoint,
  type TilePoint,
  type World,
} from '@nusantarax/shared';
import { assetManifest } from '../../assets/manifest';
import { hudInsets } from '../hudInsets';
import { worldBridge, type WorldViewModel } from '../worldBridge';
import { markerLabelScale, markerSignature } from '../mapMarkers';

export const WORLD_SCENE_KEY = 'World';

/**
 * Camera of the last map visit, kept for the browser session (City ⇄ Map switches). It belongs to one
 * city position: another account, or a city that migrated, starts at its own city again.
 */
let sessionCamera: { scrollX: number; scrollY: number; zoom: number } | null = null;
let sessionCity = '';
const cityKey = (view: WorldViewModel) => (view.myCity ? `${view.myCity.x},${view.myCity.y}` : '');

const style = assetManifest.placeholders.world;
/** New chunk terrain textures baked per frame while the camera moves (each takes ~10 ms). */
const CHUNK_BUILDS_PER_FRAME = 2;
/** While the camera rests, one unbuilt chunk is baked every this many frames. */
const PREWARM_EVERY_FRAMES = 6;
const TW = style.tile.width;
const TH = style.tile.height;

interface Chunk {
  cx: number;
  cy: number;
  /** World-pixel bounding box of the chunk's diamond. */
  left: number;
  top: number;
  width: number;
  height: number;
  terrain?: Phaser.GameObjects.Image;
  fog?: Phaser.GameObjects.Image;
  /** Fog texture must be redrawn before it is shown again. */
  fogDirty: boolean;
}

function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Cheap deterministic per-tile hash in [0, 1) for terrain shading. */
function tileNoise(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function diamondPath(ctx: CanvasRenderingContext2D, points: readonly ScreenPoint[], ox: number, oy: number, scale: number) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo((p.x - ox) * scale, (p.y - oy) * scale) : ctx.lineTo((p.x - ox) * scale, (p.y - oy) * scale)));
  ctx.closePath();
}

function tracePolygon(g: Phaser.GameObjects.Graphics, points: readonly ScreenPoint[]): void {
  const [first, ...rest] = points;
  if (!first) return;
  g.beginPath();
  g.moveTo(first.x, first.y);
  for (const p of rest) g.lineTo(p.x, p.y);
  g.closePath();
}

/**
 * Isometric world map. Terrain and fog are separate layers, both baked per chunk into canvas
 * textures: terrain is drawn once per chunk (lazily, when first visible) and never again; only the
 * fog texture of a chunk whose fog bits changed is redrawn. Each frame merely toggles visibility
 * of chunks against the camera, so panning does not redraw tiles.
 */
export class WorldScene extends Phaser.Scene {
  private world: World | null = null;
  private fog: Uint8Array | null = null;
  private chunks: Chunk[] = [];
  private objects!: Phaser.GameObjects.Graphics;
  /** Faint tint over zones whose fortress an alliance holds (redrawn only when ownership changes). */
  private territory!: Phaser.GameObjects.Graphics;
  private territoryKey = '';
  private selection!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private nodeLabels: Phaser.GameObjects.Text[] = [];
  private lastCamera = '';
  /** Visible chunks still waiting to be baked (culling runs again next frame). */
  private cullPending = false;
  private prewarmTick = 0;
  private pointerDown: { x: number; y: number; scrollX: number; scrollY: number } | null = null;
  private dragging = false;
  private hoverKey = '';
  /** Camera already placed for this visit (restored from the session or centred on the city). */
  private cameraPlaced = false;

  constructor() {
    super(WORLD_SCENE_KEY);
  }

  create(): void {
    // Scene instances are reused when switching City ⇄ Map: reset per-visit state.
    this.cameraPlaced = false;
    this.lastCamera = '';
    this.cullPending = false;
    this.prewarmTick = 0;
    this.hoverKey = '';
    this.pointerDown = null;
    this.labels = [];
    this.nodeLabels = [];
    this.objects = this.add.graphics().setDepth(2);
    // Between terrain (0) and fog (1): fogged tiles stay dark.
    this.territory = this.add.graphics().setDepth(0.5);
    this.territoryKey = '';
    // Map markers of fogged tiles: above the fog (1) and the eruption area (1.4), below objects (2).
    this.markerLayer = this.add.graphics().setDepth(1.6);
    this.markerKey = '';
    this.markerLabels = [];
    this.scaledLabels = [];
    this.labelZoom = 0;
    this.marchPaths = this.add.graphics().setDepth(2.5);
    this.marchIcons = new Map();
    this.marches = [];
    this.selection = this.add.graphics().setDepth(4);
    // Ring of Fire area: above the fog (the danger zone is public knowledge), below objects.
    this.eruptionWarning = this.add.graphics().setDepth(1.4).setVisible(false);
    this.eruptionActive = this.add.graphics().setDepth(1.4).setVisible(false);
    this.eruptionDrawnFor = null;
    this.eruptionCycles = [];
    this.ashEmitter = null;
    this.cameras.main.setZoom(sessionCamera?.zoom ?? style.zoom.initial);

    const unsubscribe = [
      worldBridge.view.on((view) => this.applyView(view)),
      worldBridge.centerOnTile.on((tile) => {
        worldBridge.takePendingFocus(); // delivered live: do not apply it again on a later visit
        this.centerOnTile(tile);
      }),
      worldBridge.centerOnPoint.on((p) => this.cameras.main.centerOn(p.x, p.y)),
    ];
    this.setupInput();

    // SHUTDOWN when switching to the city, DESTROY when the whole game is torn down (React unmount/HMR).
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      for (const off of unsubscribe) off();
      for (const chunk of this.chunks) {
        for (const key of [this.terrainKey(chunk), this.fogKey(chunk)]) if (this.textures?.exists(key)) this.textures.remove(key);
      }
      this.chunks = [];
      this.world = null;
      this.fog = null;
      worldBridge.hover.emit(null);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  /**
   * World-pixel rectangle actually visible on screen. Computed from scroll/zoom directly
   * (the camera zooms around its centre), so it is exact at every zoom level and this frame.
   */
  private visibleRect(): { x: number; y: number; width: number; height: number; right: number; bottom: number } {
    const camera = this.cameras.main;
    const width = camera.width / camera.zoom;
    const height = camera.height / camera.zoom;
    const x = camera.scrollX + (camera.width - width) / 2;
    const y = camera.scrollY + (camera.height - height) / 2;
    return { x, y, width, height, right: x + width, bottom: y + height };
  }

  override update(): void {
    this.moveMarchIcons();
    this.animateEruption();
    const camera = this.cameras.main;
    const view = this.visibleRect();
    const signature = `${Math.round(view.x)}:${Math.round(view.y)}:${Math.round(view.width)}:${Math.round(view.height)}`;
    if (!this.world) return;
    if (signature === this.lastCamera && !this.cullPending) {
      this.prewarmChunk();
      return;
    }
    this.lastCamera = signature;
    if (this.cameraPlaced) sessionCamera = { scrollX: camera.scrollX, scrollY: camera.scrollY, zoom: camera.zoom };

    // Culling: only chunks overlapping the (slightly enlarged) view are active. Baking a chunk's
    // terrain costs ~10 ms, so at most CHUNK_BUILDS_PER_FRAME new chunks are baked per frame (the
    // rest follow in the next frames) instead of all at once on the first zoom-out.
    const margin = TW;
    let budget = CHUNK_BUILDS_PER_FRAME;
    let pending = false;
    for (const chunk of this.chunks) {
      const visible =
        chunk.left < view.right + margin &&
        chunk.left + chunk.width > view.x - margin &&
        chunk.top < view.bottom + margin &&
        chunk.top + chunk.height > view.y - margin;
      if (visible) {
        if (chunk.terrain) this.ensureChunk(chunk);
        else if (budget > 0) {
          this.ensureChunk(chunk);
          budget--;
        } else pending = true;
      }
      chunk.terrain?.setVisible(visible);
      chunk.fog?.setVisible(visible);
    }
    this.cullPending = pending;
    for (const label of this.nodeLabels) label.setVisible(camera.zoom >= style.zoom.nodeLabelsFrom);
    this.scaleMarkerLabels(camera.zoom);
    worldBridge.camera.emit({ x: view.x, y: view.y, width: view.width, height: view.height });
  }

  // ---------- Data ----------

  private applyView(view: WorldViewModel): void {
    if (this.world !== view.world) this.setupWorld(view.world);
    this.applyFog(view.fog);
    this.drawTerritory(view);
    this.drawMarkers(view);
    this.drawEruptionArea(view.world);
    this.eruptionCycles = view.eruptionCycles;
    this.drawObjects(view);
    this.drawMarches(view);
    this.drawSelection(view.selected);
    if (!this.cameraPlaced || cityKey(view) !== sessionCity) this.placeCamera(view);
    this.lastCamera = ''; // re-cull (new chunks may be needed)
  }

  // ---------- Ring of Fire's Wrath ----------

  private eruptionWarning!: Phaser.GameObjects.Graphics;
  private eruptionActive!: Phaser.GameObjects.Graphics;
  private eruptionDrawnFor: World | null = null;
  private eruptionCycles: EruptionTimes[] = [];
  private ashEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;

  /** Bakes the affected tiles once per world into two layers (warning / eruption colours). */
  private drawEruptionArea(world: World): void {
    if (this.eruptionDrawnFor === world) return;
    this.eruptionDrawnFor = world;
    const look = style.eruption;
    const tiles = eruptionAreaTiles(world);
    for (const [g, color] of [
      [this.eruptionWarning, look.warning.color],
      [this.eruptionActive, look.eruption.color],
    ] as const) {
      g.clear();
      g.fillStyle(color, 1);
      for (const t of tiles) {
        tracePolygon(g, tileDiamond(t.x, t.y, TW, TH));
        g.fillPath();
      }
    }
    // Ash particles fall over the area's screen bounding box while the eruption lasts.
    const corners = tiles.map((t) => tileToScreen(t.x, t.y, TW, TH));
    const minX = Math.min(...corners.map((p) => p.x));
    const maxX = Math.max(...corners.map((p) => p.x));
    const minY = Math.min(...corners.map((p) => p.y));
    const maxY = Math.max(...corners.map((p) => p.y));
    const key = 'eruption-ash';
    if (!this.textures.exists(key)) {
      const dot = this.make.graphics({ x: 0, y: 0 }, false);
      dot.fillStyle(0xffffff, 1);
      dot.fillCircle(look.ash.size / 2, look.ash.size / 2, look.ash.size / 2);
      dot.generateTexture(key, look.ash.size, look.ash.size);
      dot.destroy();
    }
    this.ashEmitter?.destroy();
    this.ashEmitter = this.add
      .particles(0, 0, key, {
        emitZone: {
          type: 'random',
          source: {
            getRandomPoint: (p: Phaser.Types.Math.Vector2Like) => {
              p.x = minX + Math.random() * (maxX - minX);
              p.y = minY - TH * 4 + Math.random() * (maxY - minY);
            },
          },
        },
        lifespan: look.ash.lifespanMs,
        frequency: look.ash.frequencyMs,
        speedY: { min: 18, max: 46 },
        speedX: { min: -12, max: 12 },
        alpha: { start: look.ash.alpha, end: 0 },
        scale: { min: 0.6, max: 1.4 },
        tint: look.ash.color,
        emitting: false,
      })
      .setDepth(4.5);
  }

  /** Per frame: stage from the cycles and the corrected clock → blinking warning, eruption overlay + ash. */
  private animateEruption(): void {
    if (!this.eruptionDrawnFor) return;
    const now = Date.now() + this.clockOffsetMs;
    const stage = worldEruptionStage(this.eruptionCycles, now).stage;
    const look = style.eruption;
    const warning = stage === 'warning';
    const erupting = stage === 'eruption';
    this.eruptionWarning.setVisible(warning);
    if (warning) {
      const wave = (Math.sin((now / look.warning.periodMs) * Math.PI * 2) + 1) / 2;
      this.eruptionWarning.setAlpha(look.warning.alphaMin + (look.warning.alphaMax - look.warning.alphaMin) * wave);
    }
    this.eruptionActive.setVisible(erupting).setAlpha(look.eruption.alpha);
    if (this.ashEmitter && this.ashEmitter.emitting !== erupting) {
      if (erupting) this.ashEmitter.start();
      else this.ashEmitter.stop();
    }
  }

  // ---------- Marches ----------

  private marches: WorldViewModel['marches'] = [];
  private clockOffsetMs = 0;
  private marchPaths!: Phaser.GameObjects.Graphics;
  private marchIcons = new Map<string, { icon: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }>();

  /** Tile (fractional) → world pixel at the tile's centre. */
  private tileCentre(p: { x: number; y: number }): { x: number; y: number } {
    const s = tileToScreen(p.x, p.y, TW, TH);
    return { x: s.x, y: s.y + TH / 2 };
  }

  private isTileRevealed(p: { x: number; y: number }): boolean {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    return !!this.world && !!this.fog && inBounds(this.world, x, y) && isRevealed(this.fog, this.world, x, y);
  }

  /** Dashed lines of every march leg, only between revealed points. */
  private drawMarches(view: WorldViewModel): void {
    this.marches = view.marches;
    this.clockOffsetMs = view.clockOffsetMs;
    const g = this.marchPaths;
    g.clear();
    const { dash, gap, width } = style.march.path;
    for (const march of view.marches) {
      g.lineStyle(width, march.isMine ? style.march.ownPath : march.isAlly ? style.march.allyPath : style.march.otherPath, 0.9);
      for (let i = 1; i < march.path.length; i++) {
        const a = march.path[i - 1] as { x: number; y: number };
        const b = march.path[i] as { x: number; y: number };
        if (!this.isTileRevealed(a) || !this.isTileRevealed(b)) continue;
        const pa = this.tileCentre(a);
        const pb = this.tileCentre(b);
        const length = Math.hypot(pb.x - pa.x, pb.y - pa.y);
        for (let d = 0; d < length; d += dash + gap) {
          const t0 = d / length;
          const t1 = Math.min(1, (d + dash) / length);
          g.lineBetween(pa.x + (pb.x - pa.x) * t0, pa.y + (pb.y - pa.y) * t0, pa.x + (pb.x - pa.x) * t1, pa.y + (pb.y - pa.y) * t1);
        }
      }
    }

    // Icons: keep one per march id (no flicker when data refreshes), drop the rest.
    const ids = new Set(view.marches.map((m) => m.id));
    for (const [id, item] of this.marchIcons) {
      if (ids.has(id)) continue;
      item.icon.destroy();
      item.label.destroy();
      this.marchIcons.delete(id);
    }
    for (const march of view.marches) {
      let item = this.marchIcons.get(march.id);
      if (!item) {
        item = {
          icon: this.add.graphics().setDepth(5),
          label: this.add
            .text(0, 0, '', {
              fontFamily: 'system-ui, "Segoe UI", sans-serif',
              fontSize: `${style.objectLabel.nodeFontSize}px`,
              color: style.objectLabel.color,
              stroke: style.objectLabel.stroke,
              strokeThickness: 3,
            })
            .setOrigin(0.5, 1)
            .setDepth(5),
        };
        this.marchIcons.set(march.id, item);
      }
      const r = style.march.iconRadius;
      item.icon.clear();
      item.icon.fillStyle(march.color, 1);
      item.icon.lineStyle(2, march.isMine ? style.march.ownOutline : march.isAlly ? style.march.allyPath : 0x000000, 1);
      item.icon.fillCircle(0, 0, r);
      item.icon.strokeCircle(0, 0, r);
      item.label.setText(march.label);
    }
    this.moveMarchIcons();
  }

  /** Every frame: position from path + times + corrected server clock; hidden in fog. */
  private moveMarchIcons(): void {
    const serverNow = Date.now() + this.clockOffsetMs;
    for (const march of this.marches) {
      const item = this.marchIcons.get(march.id);
      if (!item) continue;
      const pos = march.stationary ? march.target : positionAt(march.path, march.times, serverNow - march.startsAt);
      const visible = this.isTileRevealed(pos);
      const p = this.tileCentre(pos);
      item.icon.setPosition(p.x, p.y - style.march.lift).setVisible(visible);
      item.label.setPosition(p.x, p.y - style.march.lift - style.march.iconRadius - 2).setVisible(visible);
    }
  }

  /** First view of this visit: last camera of the session, else the player's city at the default zoom. */
  private placeCamera(view: WorldViewModel): void {
    const camera = this.cameras.main;
    if (sessionCamera && cityKey(view) === sessionCity) {
      camera.setZoom(sessionCamera.zoom);
      camera.setScroll(sessionCamera.scrollX, sessionCamera.scrollY);
    } else if (view.myCity) {
      camera.setZoom(style.zoom.initial);
      this.centerOnTile({ x: view.myCity.x + 0.5, y: view.myCity.y + 0.5 });
    } else {
      return;
    }
    this.cameraPlaced = true;
    sessionCity = cityKey(view);
    const focus = worldBridge.takePendingFocus();
    if (focus) this.centerOnTile(focus);
  }

  private setupWorld(world: World): void {
    this.world = world;
    this.fog = null;
    const size = style.chunkSize;
    this.chunks = [];
    for (let cy = 0; cy < Math.ceil(world.height / size); cy++) {
      for (let cx = 0; cx < Math.ceil(world.width / size); cx++) {
        const c0 = cx * size;
        const r0 = cy * size;
        const c1 = Math.min(world.width, c0 + size) - 1;
        const r1 = Math.min(world.height, r0 + size) - 1;
        const top = tileDiamond(c0, r0, TW, TH)[0];
        const right = tileDiamond(c1, r0, TW, TH)[1];
        const bottom = tileDiamond(c1, r1, TW, TH)[2];
        const left = tileDiamond(c0, r1, TW, TH)[3];
        this.chunks.push({ cx, cy, left: left.x, top: top.y, width: right.x - left.x, height: bottom.y - top.y, fogDirty: true });
      }
    }
    // Camera may roam a little beyond the map.
    const minX = Math.min(...this.chunks.map((c) => c.left));
    const maxX = Math.max(...this.chunks.map((c) => c.left + c.width));
    const maxY = Math.max(...this.chunks.map((c) => c.top + c.height));
    const pad = TW * 8;
    this.cameras.main.setBounds(minX - pad, -pad, maxX - minX + pad * 2, maxY + pad * 2);
  }

  /** Marks the chunks whose fog bits differ from what is drawn, and redraws the visible ones. */
  private applyFog(fog: Uint8Array): void {
    const world = this.world;
    if (!world) return;
    const previous = this.fog;
    const size = style.chunkSize;
    const chunksX = Math.ceil(world.width / size);
    if (!previous) {
      for (const chunk of this.chunks) chunk.fogDirty = true;
    } else {
      for (let byte = 0; byte < fog.length; byte++) {
        const changed = (fog[byte] ?? 0) ^ (previous[byte] ?? 0);
        if (changed === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
          if (!(changed & (1 << bit))) continue;
          const index = byte * 8 + bit;
          const x = index % world.width;
          const y = Math.floor(index / world.width);
          const chunk = this.chunks[Math.floor(y / size) * chunksX + Math.floor(x / size)];
          if (chunk) chunk.fogDirty = true;
        }
      }
    }
    this.fog = Uint8Array.from(fog);
    for (const chunk of this.chunks) if (chunk.fog && chunk.fogDirty) this.drawFog(chunk);
  }

  // ---------- Chunks ----------

  private terrainKey(chunk: Chunk) {
    return `world-terrain-${chunk.cx}-${chunk.cy}`;
  }

  private fogKey(chunk: Chunk) {
    return `world-fog-${chunk.cx}-${chunk.cy}`;
  }

  private chunkTiles(chunk: Chunk, visit: (x: number, y: number) => void) {
    const world = this.world as World;
    const size = style.chunkSize;
    for (let y = chunk.cy * size; y < Math.min(world.height, (chunk.cy + 1) * size); y++) {
      for (let x = chunk.cx * size; x < Math.min(world.width, (chunk.cx + 1) * size); x++) visit(x, y);
    }
  }

  /** Creates a chunk's terrain (drawn once) and fog images the first time it becomes visible. */
  /**
   * While the camera rests, bake one not-yet-built chunk every PREWARM_EVERY_FRAMES frames
   * (nearest to the view first), so later pans and zoom-outs find them ready.
   */
  private prewarmChunk(): void {
    if (++this.prewarmTick % PREWARM_EVERY_FRAMES !== 0) return;
    const view = this.visibleRect();
    const cx = view.x + view.width / 2;
    const cy = view.y + view.height / 2;
    let best: Chunk | null = null;
    let bestDistance = Infinity;
    for (const chunk of this.chunks) {
      if (chunk.terrain) continue;
      const d = Math.hypot(chunk.left + chunk.width / 2 - cx, chunk.top + chunk.height / 2 - cy);
      if (d < bestDistance) {
        best = chunk;
        bestDistance = d;
      }
    }
    if (!best) return;
    this.ensureChunk(best);
    best.terrain?.setVisible(false);
    best.fog?.setVisible(false);
  }

  private ensureChunk(chunk: Chunk): void {
    if (!chunk.terrain) {
      const texture = this.textures.createCanvas(this.terrainKey(chunk), Math.ceil(chunk.width), Math.ceil(chunk.height));
      if (!texture) return;
      const ctx = texture.context;
      const world = this.world as World;
      this.chunkTiles(chunk, (x, y) => {
        const base = style.terrain[terrainAt(world, x, y)];
        const color = shade(base, 1 - style.terrainShade + tileNoise(x, y) * style.terrainShade * 2);
        diamondPath(ctx, tileDiamond(x, y, TW, TH), chunk.left, chunk.top, 1);
        ctx.fillStyle = css(color);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      texture.refresh();
      chunk.terrain = this.add.image(chunk.left, chunk.top, this.terrainKey(chunk)).setOrigin(0, 0).setDepth(0);
    }
    if (!chunk.fog) {
      const scale = style.fogTextureScale;
      const texture = this.textures.createCanvas(this.fogKey(chunk), Math.ceil(chunk.width * scale), Math.ceil(chunk.height * scale));
      if (!texture) return;
      chunk.fog = this.add
        .image(chunk.left, chunk.top, this.fogKey(chunk))
        .setOrigin(0, 0)
        .setScale(1 / scale)
        .setDepth(1);
      chunk.fogDirty = true;
    }
    if (chunk.fogDirty) this.drawFog(chunk);
  }

  /** Redraws only this chunk's fog layer (terrain untouched). */
  private drawFog(chunk: Chunk): void {
    const texture = this.textures.get(this.fogKey(chunk)) as Phaser.Textures.CanvasTexture;
    const world = this.world;
    const fog = this.fog;
    if (!texture || !world || !fog || !('context' in texture)) return;
    const scale = style.fogTextureScale;
    const ctx = texture.context;
    ctx.clearRect(0, 0, texture.width, texture.height);
    ctx.fillStyle = css(style.fog.color);
    ctx.globalAlpha = style.fog.alpha;
    this.chunkTiles(chunk, (x, y) => {
      if (isRevealed(fog, world, x, y)) return;
      // Slightly enlarged diamonds avoid hairline seams between fogged tiles.
      const [t, r, b, l] = tileDiamond(x, y, TW, TH);
      diamondPath(ctx, [{ x: t.x, y: t.y - 1 }, { x: r.x + 2, y: r.y }, { x: b.x, y: b.y + 1 }, { x: l.x - 2, y: l.y }], chunk.left, chunk.top, scale);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    texture.refresh();
    chunk.fogDirty = false;
  }

  // ---------- Objects ----------

  // ---------- Map markers (fortresses through the fog) ----------

  private markerLayer!: Phaser.GameObjects.Graphics;
  private markerKey = '';
  private markerLabels: Phaser.GameObjects.Text[] = [];
  /** Labels that keep their on-screen size: veiled markers and revealed fortresses. */
  private scaledLabels: Phaser.GameObjects.Text[] = [];
  private labelZoom = 0;

  /** Veiled markers only; a revealed fortress is drawn by drawObjects with its live data. */
  private drawMarkers(view: WorldViewModel): void {
    const key = markerSignature(view.markers);
    if (key === this.markerKey) return;
    this.markerKey = key;
    const g = this.markerLayer;
    g.clear();
    for (const text of this.markerLabels) text.destroy();
    this.markerLabels = [];
    const m = style.marker;
    for (const marker of view.markers) {
      if (!marker.veiled) continue;
      const v = m[marker.kind].veiled;
      const color = marker.owner === 'mine' ? v.ally : marker.owner === 'other' ? v.enemy : v.neutral;
      const [top, right, bottom, left] = tileDiamond(marker.x, marker.y, TW, TH) as [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
      const up = (p: ScreenPoint) => ({ x: p.x, y: p.y - v.height });
      // Ghost of the fortress block: faint fill, bright outline, and a pennant on top.
      g.fillStyle(color, v.fillAlpha);
      tracePolygon(g, [up(top), up(right), right, bottom, left, up(left)]);
      g.fillPath();
      g.lineStyle(v.outlineWidth, color, v.outlineAlpha);
      tracePolygon(g, [up(top), up(right), right, bottom, left, up(left)]);
      g.strokePath();
      tracePolygon(g, [up(left), up(bottom), up(right)]);
      g.strokePath();
      const mast = { x: (left.x + right.x) / 2, y: top.y - v.height };
      g.lineBetween(mast.x, mast.y + TH / 2, mast.x, mast.y - 10);
      g.fillStyle(color, v.outlineAlpha);
      g.fillTriangle(mast.x, mast.y - 10, mast.x + 9, mast.y - 6, mast.x, mast.y - 2);
      const label = this.add
        .text(mast.x, mast.y - 12, marker.label, {
          fontFamily: 'system-ui, "Segoe UI", sans-serif',
          fontSize: `${m.label.fontSize}px`,
          color: m.label.veiledColor,
          stroke: style.objectLabel.stroke,
          strokeThickness: 3,
          align: 'center',
        })
        .setOrigin(0.5, 1)
        .setDepth(3.2);
      this.markerLabels.push(label);
    }
    this.labelZoom = 0; // rescale with the new labels
  }

  /** Marker and fortress labels keep their on-screen size; recomputed only when the zoom changes. */
  private scaleMarkerLabels(zoom: number): void {
    if (zoom === this.labelZoom) return;
    this.labelZoom = zoom;
    const scale = markerLabelScale(zoom, style.marker.label.scale);
    for (const label of [...this.markerLabels, ...this.scaledLabels]) label.setScale(scale);
  }

  private drawTerritory(view: WorldViewModel): void {
    const key = view.territories.map((t) => '' + t.zone + ':' + t.isMine).sort().join('|');
    if (key === this.territoryKey) return;
    this.territoryKey = key;
    const g = this.territory;
    g.clear();
    const world = view.world;
    for (const territory of view.territories) {
      g.fillStyle(territory.isMine ? style.territory.ally : style.territory.enemy, style.territory.alpha);
      for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
          if (zoneAt(world, x, y) !== territory.zone || terrainAt(world, x, y) === 'sea') continue;
          tracePolygon(g, tileDiamond(x, y, TW, TH));
          g.fillPath();
        }
      }
    }
  }

  private drawObjects(view: WorldViewModel): void {
    const g = this.objects;
    g.clear();
    for (const text of [...this.labels, ...this.nodeLabels]) text.destroy();
    this.labels = [];
    this.nodeLabels = [];
    this.scaledLabels = [];
    this.labelZoom = 0;
    const labelStyle = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'system-ui, "Segoe UI", sans-serif',
      fontSize: `${size}px`,
      color: style.objectLabel.color,
      stroke: style.objectLabel.stroke,
      strokeThickness: 3,
      align: 'center',
    });

    // Resource points: a small diamond in the resource colour.
    for (const node of view.nodes) {
      const center = tileToScreen(node.x, node.y, TW, TH);
      const cy = center.y + TH / 2;
      if (node.material) {
        // Eruption Material: a glowing star in the event colours (placeholder icon from the manifest).
        const m = style.eruption.material;
        const r = (TH / 2) * m.size;
        const star: ScreenPoint[] = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 === 0 ? r * 1.6 : r * 0.7;
          star.push({ x: center.x + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.8 });
        }
        g.fillStyle(m.glow, 0.35);
        g.fillCircle(center.x, cy, r * 2);
        g.fillStyle(m.color, 1);
        g.lineStyle(1.5, m.outline, 1);
        tracePolygon(g, star);
        g.fillPath();
        g.strokePath();
        this.nodeLabels.push(this.add.text(center.x, cy - TH * 0.6, node.label, labelStyle(style.objectLabel.nodeFontSize)).setOrigin(0.5, 1).setDepth(3));
        continue;
      }
      const s = style.node.size;
      g.fillStyle(style.resources[node.resource], 1);
      g.lineStyle(1, 0x000000, 0.8);
      tracePolygon(g, [
        { x: center.x, y: cy - (TH / 2) * s },
        { x: center.x + (TW / 2) * s, y: cy },
        { x: center.x, y: cy + (TH / 2) * s },
        { x: center.x - (TW / 2) * s, y: cy },
      ]);
      g.fillPath();
      g.strokePath();
      this.nodeLabels.push(this.add.text(center.x, cy - TH * 0.42, node.label, labelStyle(style.objectLabel.nodeFontSize)).setOrigin(0.5, 1).setDepth(3));
    }

    // Blocks (cities 2×2 visually, fortresses 1×1).
    const block = (x: number, y: number, size: number, color: number, height: number, outline: number, outlineWidth = 1.5) => {
      const top = tileDiamond(x, y, TW, TH)[0];
      const right = tileDiamond(x + size - 1, y, TW, TH)[1];
      const bottom = tileDiamond(x + size - 1, y + size - 1, TW, TH)[2];
      const left = tileDiamond(x, y + size - 1, TW, TH)[3];
      const inset = 0.15;
      const cx = (left.x + right.x) / 2;
      const cy = (top.y + bottom.y) / 2;
      const [t, r, b, l] = [top, right, bottom, left].map((p) => ({ x: p.x + (cx - p.x) * inset, y: p.y + (cy - p.y) * inset })) as [
        ScreenPoint,
        ScreenPoint,
        ScreenPoint,
        ScreenPoint,
      ];
      const up = (p: ScreenPoint) => ({ x: p.x, y: p.y - height });
      g.fillStyle(shade(color, 0.7), 1);
      tracePolygon(g, [up(l), up(b), b, l]);
      g.fillPath();
      g.fillStyle(shade(color, 0.5), 1);
      tracePolygon(g, [up(b), up(r), r, b]);
      g.fillPath();
      g.fillStyle(color, 1);
      tracePolygon(g, [up(t), up(r), up(b), up(l)]);
      g.fillPath();
      g.lineStyle(outlineWidth, outline, 1);
      tracePolygon(g, [up(t), up(r), r, b, l, up(l)]);
      g.strokePath();
      return { x: t.x, y: t.y - height };
    };

    for (const camp of [...view.camps].sort((p, q) => p.x + p.y - (q.x + q.y))) {
      const topPoint = block(camp.x, camp.y, 1, style.camp.color, style.camp.height, style.camp.outline);
      this.labels.push(this.add.text(topPoint.x, topPoint.y - 4, camp.label, labelStyle(style.objectLabel.nodeFontSize)).setOrigin(0.5, 1).setDepth(3));
    }
    for (const fort of view.fortresses) {
      const color = fort.owner === 'mine' ? style.fortressOwned.ally : fort.owner === 'other' ? style.fortressOwned.enemy : style.fortress;
      const topPoint = block(fort.x, fort.y, 1, color, style.fortressBlock.height, 0x15130f);
      const fortLabel = this.add.text(topPoint.x, topPoint.y - 4, fort.label, labelStyle(style.objectLabel.fontSize)).setOrigin(0.5, 1).setDepth(3);
      if (fort.owner === 'mine') fortLabel.setColor(style.objectLabel.allyColor);
      this.labels.push(fortLabel);
      this.scaledLabels.push(fortLabel);
    }
    // Draw farther cities first (painter's order).
    for (const city of [...view.cities].sort((a, b) => a.x + a.y - (b.x + b.y))) {
      const outline = city.isMine ? style.city.ownOutline : city.isAlly ? style.city.allyOutline : style.city.outline;
      const topPoint = block(city.x, city.y, 2, city.color, style.city.height, outline, city.isAlly ? style.city.allyOutlineWidth : 1.5);
      if (city.shielded) {
        // Shield: an outline diamond around the 2×2 footprint.
        const top = tileDiamond(city.x, city.y, TW, TH)[0];
        const right = tileDiamond(city.x + 1, city.y, TW, TH)[1];
        const bottom = tileDiamond(city.x + 1, city.y + 1, TW, TH)[2];
        const left = tileDiamond(city.x, city.y + 1, TW, TH)[3];
        g.lineStyle(style.shield.width, style.shield.color, style.shield.alpha);
        tracePolygon(g, [top, right, bottom, left]);
        g.strokePath();
      }
      const cityLabel = this.add.text(topPoint.x, topPoint.y - 4, city.label, labelStyle(style.objectLabel.fontSize)).setOrigin(0.5, 1).setDepth(3);
      if (city.isAlly) cityLabel.setColor(style.objectLabel.allyColor);
      this.labels.push(cityLabel);
    }
  }

  private drawSelection(tile: TilePoint | null): void {
    this.selection.clear();
    if (!tile) return;
    this.selection.lineStyle(style.selection.width, style.selection.color, 1);
    tracePolygon(this.selection, tileDiamond(tile.x, tile.y, TW, TH));
    this.selection.strokePath();
  }

  /** Puts a tile in the middle of the part of the screen the HUD columns leave free. */
  private centerOnTile(tile: TilePoint): void {
    const p = tileToScreen(tile.x, tile.y, TW, TH);
    const camera = this.cameras.main;
    const insets = hudInsets.get();
    const shift = camera.width - insets.left - insets.right > camera.width / 2 ? (insets.left - insets.right) / 2 : 0;
    camera.centerOn(p.x - shift / camera.zoom, p.y + TH / 2);
  }

  // ---------- Input ----------

  private tileAt(pointer: Phaser.Input.Pointer): TilePoint | null {
    if (!this.world) return null;
    // pointer.worldX/Y are only refreshed on movement; a click without a prior move would be stale.
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const { col, row } = screenToTile(point.x, point.y, TW, TH);
    return inBounds(this.world, col, row) ? { x: col, y: row } : null;
  }

  private setupInput(): void {
    const camera = this.cameras.main;

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      this.pointerDown = { x: pointer.x, y: pointer.y, scrollX: camera.scrollX, scrollY: camera.scrollY };
      this.dragging = false;
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (this.pointerDown && pointer.isDown) {
        const dx = pointer.x - this.pointerDown.x;
        const dy = pointer.y - this.pointerDown.y;
        if (!this.dragging && Math.hypot(dx, dy) > style.dragThreshold) this.dragging = true;
        if (this.dragging) {
          camera.setScroll(this.pointerDown.scrollX - dx / camera.zoom, this.pointerDown.scrollY - dy / camera.zoom);
          this.input.setDefaultCursor('grabbing');
        }
      }
      const tile = this.tileAt(pointer);
      const key = tile ? `${tile.x},${tile.y}` : '';
      if (key !== this.hoverKey) {
        this.hoverKey = key;
        worldBridge.hover.emit(tile);
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      if (this.pointerDown && !this.dragging) worldBridge.select.emit(this.tileAt(pointer));
      this.pointerDown = null;
      this.dragging = false;
      this.input.setDefaultCursor('default');
    });

    this.input.on(Phaser.Input.Events.GAME_OUT, () => {
      this.hoverKey = '';
      worldBridge.hover.emit(null);
    });

    // Zoom toward the cursor: the world point under the pointer stays put.
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      const before = camera.getWorldPoint(pointer.x, pointer.y);
      // One mouse-wheel notch ≈ 100 deltaY; trackpads send many small deltas, coalesced events large ones.
      const steps = Phaser.Math.Clamp(dy / 100, -5, 5);
      const factor = style.zoom.wheelFactor ** -steps;
      camera.setZoom(Phaser.Math.Clamp(camera.zoom * factor, style.zoom.min, style.zoom.max));
      camera.preRender();
      const after = camera.getWorldPoint(pointer.x, pointer.y);
      camera.setScroll(camera.scrollX + (before.x - after.x), camera.scrollY + (before.y - after.y));
    });
  }
}
