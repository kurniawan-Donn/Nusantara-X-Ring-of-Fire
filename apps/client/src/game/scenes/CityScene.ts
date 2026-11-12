import Phaser from 'phaser';
import { CITY_LAYOUT, tileDiamond, type ScreenPoint } from '@nusantarax/shared';
import { assetManifest } from '../../assets/manifest';
import { hudInsets } from '../hudInsets';
import { cityBridge, type CityViewModel } from '../cityBridge';

export const CITY_SCENE_KEY = 'City';

const { isoTile, buildings: buildingColors, buildingBlock, emptySlot, lockedSlot, ruinSlot, highlight, label } =
  assetManifest.placeholders;
const GRID = CITY_LAYOUT.size;

type PlotView = CityViewModel['plots'][number];

type Quad = [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];

/** Footprint diamond (top, right, bottom, left) of a plot, shrunk toward its centre. */
function footprint(plot: PlotView): Quad {
  const { tileX: col, tileY: row, size } = plot;
  const { width, height } = isoTile;
  const quad: Quad = [
    tileDiamond(col, row, width, height)[0],
    tileDiamond(col + size - 1, row, width, height)[1],
    tileDiamond(col + size - 1, row + size - 1, width, height)[2],
    tileDiamond(col, row + size - 1, width, height)[3],
  ];
  const cx = (quad[1].x + quad[3].x) / 2;
  const cy = (quad[0].y + quad[2].y) / 2;
  const t = buildingBlock.inset;
  return quad.map((p) => ({ x: p.x + (cx - p.x) * t, y: p.y + (cy - p.y) * t })) as Quad;
}

function shade(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

function up(p: ScreenPoint, h: number): ScreenPoint {
  return { x: p.x, y: p.y - h };
}

function tracePath(g: Phaser.GameObjects.Graphics, points: readonly ScreenPoint[]): void {
  const [first, ...rest] = points;
  if (!first) return;
  g.beginPath();
  g.moveTo(first.x, first.y);
  for (const p of rest) g.lineTo(p.x, p.y);
  g.closePath();
}

/** Filled closed polygon using the current fill style. */
function fillPoly(g: Phaser.GameObjects.Graphics, points: readonly ScreenPoint[]): void {
  tracePath(g, points);
  g.fillPath();
}

/** Closed outline using the current line style. */
function strokePoly(g: Phaser.GameObjects.Graphics, points: readonly ScreenPoint[]): void {
  tracePath(g, points);
  g.strokePath();
}

/**
 * City view (Phase 11A-1): 24×24 ground grid, one placeholder per plot (block, empty, locked or
 * ruin), click to select a plot. The final city art comes in Phase 11A-2.
 */
export class CityScene extends Phaser.Scene {
  private ground!: Phaser.GameObjects.Graphics;
  private blocks!: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  /** Hit areas, back-to-front. */
  private hitAreas: Array<{ plotId: string; polygon: Phaser.Geom.Polygon }> = [];

  constructor() {
    super(CITY_SCENE_KEY);
  }

  create(): void {
    this.ground = this.add.graphics();
    this.blocks = this.add.graphics();
    this.drawGround();

    const unsubscribe = cityBridge.onView((view) => this.drawCity(view));

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      cityBridge.select(this.hitTest(p.x, p.y));
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.input.setDefaultCursor(this.hitTest(p.x, p.y) ? 'pointer' : 'default');
    });

    const fit = () => this.fitCamera();
    fit();
    this.scale.on(Phaser.Scale.Events.RESIZE, fit);
    // Re-centre when the HUD columns change width (folded, drawer opened, window resized).
    const offInsets = hudInsets.on(fit);
    // SHUTDOWN when switching scenes, DESTROY when the whole game is torn down (React unmount/HMR).
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      unsubscribe();
      offInsets();
      this.scale.off(Phaser.Scale.Events.RESIZE, fit);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private drawGround(): void {
    const { width, height, fillColors, strokeColor, strokeAlpha } = isoTile;
    const g = this.ground;
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        const [top, right, bottom, left] = tileDiamond(col, row, width, height);
        g.fillStyle(fillColors[(col + row) % fillColors.length] ?? fillColors[0], 1);
        g.lineStyle(1, strokeColor, strokeAlpha);
        fillPoly(g, [top, right, bottom, left]);
        strokePoly(g, [top, right, bottom, left]);
      }
    }
  }

  /**
   * Zoom so the whole grid (plus room for blocks and labels) fits the part of the canvas the HUD
   * columns leave free, and centre it there.
   */
  private fitCamera(): void {
    const camera = this.cameras.main;
    const gridWidth = GRID * isoTile.width;
    const gridHeight = GRID * isoTile.height;
    const insets = hudInsets.get();
    // Never squeeze the grid into less than half the canvas (narrow windows: HUD covers part of it).
    const freeWidth = Math.max(camera.width / 2, camera.width - insets.left - insets.right);
    const zoom = Phaser.Math.Clamp(Math.min(freeWidth / (gridWidth + 48), camera.height / (gridHeight + 160)), 0.25, 1.5);
    camera.setZoom(zoom);
    const shift = freeWidth < camera.width - insets.left - insets.right + 1 ? (insets.left - insets.right) / 2 : 0;
    camera.centerOn(-shift / zoom, gridHeight / 2 - 24);
  }

  private drawCity(view: CityViewModel): void {
    const g = this.blocks;
    g.clear();
    for (const text of this.texts) text.destroy();
    this.texts = [];
    this.hitAreas = [];

    // Painter's order: farther plots (smaller col+row) first.
    const ordered = [...view.plots].sort((a, b) => a.tileX + a.tileY - (b.tileX + b.tileY));

    for (const building of ordered) {
      const [top, right, bottom, left] = footprint(building);
      const size = building.size;
      const selected = view.selected === building.plotId;
      let blockHeight = 0;

      if (building.status === 'built') {
        const color = building.type && building.type in buildingColors ? buildingColors[building.type as keyof typeof buildingColors] : ruinSlot.fill;
        blockHeight = (buildingBlock.baseHeight + buildingBlock.heightPerLevel * (building.level - 1)) * size;
        const h = blockHeight;
        g.fillStyle(shade(color, 0.72), 1);
        fillPoly(g, [up(left, h), up(bottom, h), bottom, left]);
        g.fillStyle(shade(color, 0.52), 1);
        fillPoly(g, [up(bottom, h), up(right, h), right, bottom]);
        g.fillStyle(color, 1);
        fillPoly(g, [up(top, h), up(right, h), up(bottom, h), up(left, h)]);
        g.lineStyle(1, shade(color, 0.35), 1);
        strokePoly(g, [up(top, h), up(right, h), right, bottom, left, up(left, h)]);
      } else {
        const style = building.status === 'ruin' ? ruinSlot : building.status === 'locked' ? lockedSlot : emptySlot;
        g.fillStyle(style.fill, style.fillAlpha);
        fillPoly(g, [top, right, bottom, left]);
        g.lineStyle(1, style.stroke, style.strokeAlpha);
        strokePoly(g, [top, right, bottom, left]);
      }

      // Selection / in-progress outline around the whole silhouette.
      const silhouette = [up(top, blockHeight), up(right, blockHeight), right, bottom, left, up(left, blockHeight)];
      if (building.upgrading || selected) {
        g.lineStyle(selected ? 2.5 : 2, selected ? highlight.selected : highlight.upgrading, 1);
        strokePoly(g, silhouette);
      }
      this.hitAreas.push({ plotId: building.plotId, polygon: new Phaser.Geom.Polygon(silhouette) });

      const text = this.add
        .text(top.x, up(top, blockHeight).y - 4, building.label, {
          fontFamily: 'system-ui, "Segoe UI", sans-serif',
          fontSize: `${label.fontSize}px`,
          color: building.status === 'locked' || building.status === 'ruin' ? label.lockedColor : label.color,
          stroke: label.stroke,
          strokeThickness: 3,
          align: 'center',
        })
        .setOrigin(0.5, 1)
        .setDepth(10);
      this.texts.push(text);
    }
  }

  /** Front-most plot under a world point, or null. */
  private hitTest(x: number, y: number): string | null {
    for (let i = this.hitAreas.length - 1; i >= 0; i--) {
      const area = this.hitAreas[i];
      if (area && Phaser.Geom.Polygon.Contains(area.polygon, x, y)) return area.plotId;
    }
    return null;
  }
}
