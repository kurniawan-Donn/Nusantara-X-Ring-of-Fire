import Phaser from 'phaser';
import { CITY_LAYOUT, plotById, tileToScreen, type BuildingKey, type FutureBuildingKey } from '@nusantarax/shared';
import { buildingSprite, cityAssets, type IconAsset, type SpriteAsset } from '../../assets/manifest';
import { cityBridge, type CityPlotView, type CityViewModel } from '../cityBridge';
import { centerOnFree, clampView, defaultZoom, isDrag, panBy, viewRect, zoomAt, type CameraView, type Rect } from '../cityCamera';
import {
  backgroundRect,
  artHeight,
  CITY_TILE,
  isVisible,
  labelMode,
  plotCenter,
  plotDepth,
  plotDiamond,
  plotUnderPoint,
  spriteRect,
  type Point,
} from '../cityGeometry';
import { hudInsets } from '../hudInsets';

export const CITY_SCENE_KEY = 'City';

const ASSETS = cityAssets;
const CAM = ASSETS.camera;
const LABEL = ASSETS.label;
const BOUNDS = backgroundRect(ASSETS.background);
const DEPTH = { background: 0, grid: 1, plots: 10, label: 100, progress: 101 } as const;
/** Approximate line height of label text in screen px (icon alignment). */
const LINE_HEIGHT = LABEL.fontSize + 4;

/** Shows `asset` on an image: texture, anchor as origin, 2× file at half size. */
function place(img: Phaser.GameObjects.Image, asset: SpriteAsset | IconAsset): Phaser.GameObjects.Image {
  return img
    .setTexture(asset.key)
    .setOrigin(asset.anchor.x / asset.canvas.w, asset.anchor.y / asset.canvas.h)
    .setScale(1 / asset.resolution);
}

/** Camera kept while switching between the city and the map. */
let sessionView: CameraView | null = null;

interface PlotObjects {
  view: CityPlotView;
  center: Point;
  /** World rect for culling (the plot's sprite canvas). */
  bounds: Rect;
  footprint: readonly Point[];
  /** Building / ruin / scaffolding shown now: their visible pixels are the click area. */
  art: SpriteAsset[];
  container: Phaser.GameObjects.Container;
  marker: Phaser.GameObjects.Image;
  highlight: Phaser.GameObjects.Image;
  pulse: Phaser.GameObjects.Image;
  sprite: Phaser.GameObjects.Image;
  overlay: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  /** World px of the art above the plot centre (label position). */
  height: number;
  /** Fields that change what is drawn; equal signature = nothing to update. */
  signature: string;
  onScreen: boolean;
}

/**
 * City view (Phase 11A-2): 24×24 background (plot pads included), one container per plot (status marker,
 * hover/selected ring, building or ruin, scaffolding) sorted back to front by the anchor's y, and
 * labels on top. Labels are Phaser texts rendered at devicePixelRatio and scaled by 1 / zoom, so
 * they keep their screen size; they are re-rendered only when their text changes. Drag pans,
 * the wheel zooms towards the cursor, the camera stays inside the background (cityCamera.ts).
 * All art comes from `cityAssets` in the manifest.
 */
export class CityScene extends Phaser.Scene {
  private plots = new Map<string, PlotObjects>();
  private view: CameraView = { cx: 0, cy: 368, zoom: 1 };
  private grid!: Phaser.GameObjects.Graphics;
  private progress!: Phaser.GameObjects.Graphics;
  private selected: string | null = null;
  private hovered: string | null = null;
  private buildMode = false;
  private showNames = false;
  private buildTween: Phaser.Tweens.Tween | null = null;
  private cameraTween: Phaser.Tweens.Tween | null = null;
  private press: { x: number; y: number; lastX: number; lastY: number; dragging: boolean } | null = null;
  private lastHoverEmit = { plotId: '', x: 0, y: 0 };

  constructor() {
    super(CITY_SCENE_KEY);
  }

  create(): void {
    this.plots = new Map();
    this.selected = null;
    this.hovered = null;
    this.buildTween = null;
    this.cameraTween = null;
    this.press = null;

    for (const piece of ASSETS.background.pieces) {
      this.add
        .image(BOUNDS.x + piece.x / ASSETS.background.resolution, BOUNDS.y + piece.y / ASSETS.background.resolution, piece.key)
        .setOrigin(0)
        .setScale(1 / ASSETS.background.resolution)
        .setDepth(DEPTH.background);
    }
    this.grid = this.add.graphics().setDepth(DEPTH.grid).setAlpha(0);
    this.drawGrid();
    this.progress = this.add.graphics().setDepth(DEPTH.progress);

    const offView = cityBridge.onView((view) => this.applyView(view));
    const offFocusPlot = cityBridge.focusPlot.on((plotId) => this.focusPlot(plotId));
    const offFocusHq = cityBridge.focusHq.on(() => this.animateTo(this.homeView()));
    this.bindInput();

    this.setCamera(sessionView ?? this.homeView());
    const onResize = () => this.setCamera(this.view);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    const progressTimer = this.time.addEvent({ delay: 250, loop: true, callback: () => this.drawProgress() });

    // SHUTDOWN when switching scenes, DESTROY when the whole game is torn down (React unmount/HMR).
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      offView();
      offFocusPlot();
      offFocusHq();
      progressTimer.remove();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      cityBridge.hover.emit(null);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  // ------------------------------------------------------------------ camera

  private viewport() {
    return { w: this.scale.width, h: this.scale.height };
  }

  /** HQ in the middle of the free part of the canvas, at the default zoom for its width. */
  private homeView(): CameraView {
    const insets = hudInsets.get();
    const viewport = this.viewport();
    const hq = plotById('hq');
    const target = hq ? plotCenter(hq) : { x: 0, y: 0 };
    const zoom = defaultZoom(viewport.w - insets.left - insets.right, CAM);
    return centerOnFree(target, zoom, viewport, insets, BOUNDS);
  }

  private setCamera(next: CameraView): void {
    const zoomChanged = next.zoom !== this.view.zoom;
    this.view = clampView(next, this.viewport(), BOUNDS);
    sessionView = this.view;
    const camera = this.cameras.main;
    camera.setZoom(this.view.zoom);
    camera.centerOn(this.view.cx, this.view.cy);
    if (zoomChanged) {
      for (const o of this.plots.values()) this.layoutLabel(o);
      this.drawProgress();
    }
    this.cull();
  }

  /** Smooth camera move (summary clicks, "Ke Markas"). */
  private animateTo(target: CameraView): void {
    this.cameraTween?.stop();
    const from = { ...this.view };
    const goal = clampView(target, this.viewport(), BOUNDS);
    const state = { t: 0 };
    this.cameraTween = this.tweens.add({
      targets: state,
      t: 1,
      duration: CAM.panMs,
      ease: 'Sine.easeInOut',
      onUpdate: () =>
        this.setCamera({
          cx: from.cx + (goal.cx - from.cx) * state.t,
          cy: from.cy + (goal.cy - from.cy) * state.t,
          zoom: from.zoom + (goal.zoom - from.zoom) * state.t,
        }),
    });
  }

  private focusPlot(plotId: string): void {
    const o = this.plots.get(plotId);
    if (!o) return;
    this.animateTo(centerOnFree(o.center, this.view.zoom, this.viewport(), hudInsets.get(), BOUNDS));
    o.pulse.setVisible(true).setAlpha(1);
    this.tweens.add({ targets: o.pulse, alpha: 0, duration: ASSETS.focusPulseMs, ease: 'Quad.easeIn', onComplete: () => o.pulse.setVisible(false) });
  }

  /** Hides the plots that are off screen (containers and labels). */
  private cull(): void {
    const rect = viewRect(this.view, this.viewport());
    const margin = CAM.cullMargin / this.view.zoom;
    for (const o of this.plots.values()) {
      const onScreen = isVisible(o.bounds, rect, margin);
      if (onScreen === o.onScreen) continue;
      o.onScreen = onScreen;
      o.container.setVisible(onScreen);
      this.layoutLabel(o);
    }
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      this.cameraTween?.stop();
      this.press = { x: p.x, y: p.y, lastX: p.x, lastY: p.y, dragging: false };
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      const press = this.press;
      if (press && p.isDown) {
        if (!press.dragging && isDrag(p.x - press.x, p.y - press.y, CAM.dragThreshold)) {
          press.dragging = true;
          this.setHovered(null, p);
          this.input.setDefaultCursor('grabbing');
        }
        if (press.dragging) this.setCamera(panBy(this.view, p.x - press.lastX, p.y - press.lastY, this.viewport(), BOUNDS));
        press.lastX = p.x;
        press.lastY = p.y;
        return;
      }
      this.setHovered(this.hitTest(p)?.view.plotId ?? null, p);
    });
    const release = (p: Phaser.Input.Pointer, click: boolean) => {
      const press = this.press;
      this.press = null;
      this.input.setDefaultCursor('default');
      if (!press || press.dragging || !click) return;
      // Clicking empty ground clears the selection.
      cityBridge.select(this.hitTest(p)?.view.plotId ?? null);
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => release(p, true));
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, (p: Phaser.Input.Pointer) => release(p, false));
    this.input.on(Phaser.Input.Events.GAME_OUT, () => this.setHovered(null, null));
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (p: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      this.cameraTween?.stop();
      // One wheel notch ≈ 100 deltaY; trackpads send many small deltas.
      const factor = CAM.wheelFactor ** (-dy / 100);
      this.setCamera(zoomAt(this.view, this.viewport(), { x: p.x, y: p.y }, factor, CAM, BOUNDS));
    });
  }

  private hitTest(p: Phaser.Input.Pointer): PlotObjects | null {
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    return plotUnderPoint(
      { x: world.x, y: world.y },
      [...this.plots.values()].filter((o) => o.onScreen),
      (key, x, y) => this.textures.getPixelAlpha(x, y, key) ?? 0,
    );
  }

  private setHovered(plotId: string | null, p: Phaser.Input.Pointer | null): void {
    if (plotId !== this.hovered) {
      const previous = this.hovered ? this.plots.get(this.hovered) : undefined;
      this.hovered = plotId;
      if (previous) this.refreshHighlight(previous);
      const current = plotId ? this.plots.get(plotId) : undefined;
      if (current) this.refreshHighlight(current);
      this.input.setDefaultCursor(plotId ? 'pointer' : 'default');
    }
    const event = p?.event as MouseEvent | undefined;
    if (!plotId || !event) {
      if (this.lastHoverEmit.plotId !== '') cityBridge.hover.emit(null);
      this.lastHoverEmit = { plotId: '', x: 0, y: 0 };
      return;
    }
    // The DOM tooltip follows the pointer; skip tiny moves.
    const last = this.lastHoverEmit;
    if (last.plotId === plotId && Math.abs(last.x - event.clientX) + Math.abs(last.y - event.clientY) < 4) return;
    this.lastHoverEmit = { plotId, x: event.clientX, y: event.clientY };
    cityBridge.hover.emit({ plotId, clientX: event.clientX, clientY: event.clientY });
  }

  // ------------------------------------------------------------------ view model

  private applyView(model: CityViewModel): void {
    const buildModeChanged = model.buildMode !== this.buildMode;
    const showNamesChanged = model.showNames !== this.showNames;
    this.showNames = model.showNames;
    const previousSelected = this.selected;
    this.buildMode = model.buildMode;
    this.selected = model.selected;
    for (const view of model.plots) {
      let o = this.plots.get(view.plotId);
      if (!o) {
        o = this.createPlot(view);
        this.plots.set(view.plotId, o);
      }
      const signature = JSON.stringify(view) + (this.buildMode ? 'B' : '');
      if (signature !== o.signature) {
        o.view = view;
        o.signature = signature;
        this.updatePlot(o);
      }
    }
    if (showNamesChanged) for (const o of this.plots.values()) this.layoutLabel(o);
    for (const id of [previousSelected, model.selected]) {
      const o = id ? this.plots.get(id) : undefined;
      if (o) {
        this.refreshHighlight(o);
        this.layoutLabel(o);
      }
    }
    this.grid.setAlpha(this.buildMode || this.selected ? ASSETS.grid.alpha : 0);
    if (buildModeChanged || this.buildTween === null) this.restartBuildTween();
    this.cull();
    this.drawProgress();
  }

  private createPlot(view: CityPlotView): PlotObjects {
    const center = plotCenter(view);
    // Every image is placed with its asset's anchor on the container origin (the plot centre).
    const image = (asset: SpriteAsset) => place(this.add.image(0, 0, asset.key), asset);
    const marker = image(ASSETS.markers.empty[view.size]).setVisible(false);
    const highlight = image(ASSETS.markers.hover[view.size]).setVisible(false);
    const pulse = image(ASSETS.markers.selected[view.size]).setVisible(false);
    const sprite = image(ASSETS.markers.empty[view.size]).setVisible(false);
    const overlay = image(ASSETS.markers.construction[view.size]).setVisible(false);
    const container = this.add.container(center.x, center.y, [marker, highlight, pulse, sprite, overlay]).setDepth(plotDepth(center, DEPTH.plots));
    const label = this.add
      .text(center.x, center.y, '', {
        fontFamily: LABEL.fontFamily,
        fontSize: `${LABEL.fontSize}px`,
        color: LABEL.color,
        stroke: LABEL.stroke,
        strokeThickness: LABEL.strokeThickness,
        align: 'center',
        resolution: window.devicePixelRatio || 1,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.label);
    const icon = place(this.add.image(0, 0, ASSETS.icons.buildable.key), ASSETS.icons.buildable).setVisible(false).setDepth(DEPTH.label);
    return {
      view,
      center,
      bounds: spriteRect(ASSETS.markers.empty[view.size], center),
      footprint: plotDiamond(view),
      art: [],
      height: (view.size * CITY_TILE.h) / 2,
      container,
      marker,
      highlight,
      pulse,
      sprite,
      overlay,
      label,
      icon,
      signature: '',
      onScreen: true,
    };
  }

  private updatePlot(o: PlotObjects): void {
    const v = o.view;
    const markers = ASSETS.markers;
    // Status marker on the ground.
    const markerKind = v.status === 'empty' ? (this.buildMode && v.buildable ? 'buildable' : 'empty') : v.status === 'locked' ? 'locked' : null;
    o.marker.setVisible(markerKind !== null).setAlpha(1);
    if (markerKind) place(o.marker, markers[markerKind][v.size]);
    // Building, ruin, or nothing (a new building under construction shows only its scaffolding).
    const hasBuilding = (v.status === 'built' || (v.status === 'constructing' && v.level > 0)) && v.type !== null;
    const art = hasBuilding
      ? buildingSprite(v.type as BuildingKey, Math.max(1, v.level))
      : v.status === 'ruin' && v.type
        ? ASSETS.ruins[v.type as FutureBuildingKey]
        : null;
    if (art) place(o.sprite, art);
    o.sprite.setVisible(art !== null);
    const scaffold = v.status === 'constructing' || v.upgrading;
    o.overlay.setVisible(scaffold);
    // The label sits above the tallest visible art (or the footprint).
    o.height = Math.max((v.size * CITY_TILE.h) / 2, art ? artHeight(art) : 0, scaffold ? artHeight(ASSETS.markers.construction[v.size]) : 0);
    o.art = [...(art ? [art] : []), ...(scaffold ? [markers.construction[v.size]] : [])];
    // Icon texture (shown by layoutLabel).
    if (v.icon) place(o.icon, ASSETS.icons[v.icon]);
    this.refreshHighlight(o);
    this.layoutLabel(o);
  }

  private refreshHighlight(o: PlotObjects): void {
    const kind = this.selected === o.view.plotId ? 'selected' : this.hovered === o.view.plotId ? 'hover' : null;
    o.highlight.setVisible(kind !== null);
    if (kind) place(o.highlight, ASSETS.markers[kind][o.view.size]);
    this.layoutLabel(o);
  }

  /**
   * Label text, scale and position for the current zoom. Text is only re-rendered when it
   * changes (setText compares); the scale keeps a constant screen size. Badges and names sit just
   * above the top of the plot's own art (measured `height`) on the label layer, so buildings in
   * front never cover them.
   */
  private layoutLabel(o: PlotObjects): void {
    const v = o.view;
    const zoom = this.view.zoom;
    const focused = this.selected === v.plotId || this.hovered === v.plotId;
    const mode = labelMode(focused, this.showNames);
    const text = mode === 'name' ? (v.detail ? `${v.name}\n${v.detail}` : v.name) : v.badge;
    if (o.label.text !== text) o.label.setText(text);
    o.label.setFontSize(`${mode === 'name' ? LABEL.fontSize : LABEL.badgeFontSize}px`);
    const scale = 1 / zoom;
    const top = o.center.y - o.height - LABEL.gap * scale;
    const showLabel = o.onScreen && text !== '';
    o.label.setScale(scale).setPosition(o.center.x, top).setVisible(showLabel);

    const showIcon = o.onScreen && v.icon !== null;
    o.icon.setVisible(showIcon);
    if (!showIcon) return;
    const iconScale = (LABEL.iconSize / ASSETS.icons.locked.canvas.w) * scale;
    const halfIcon = (LABEL.iconSize / 2 + 2) * scale;
    if (!showLabel) {
      o.icon.setScale(iconScale).setPosition(o.center.x, top - halfIcon);
      return;
    }
    // Next to the last line (status line, or the badge).
    o.icon.setScale(iconScale).setPosition(o.center.x - o.label.displayWidth / 2 - halfIcon, top - (LINE_HEIGHT / 2) * scale);
  }

  private restartBuildTween(): void {
    this.buildTween?.stop();
    this.buildTween = null;
    const targets = [...this.plots.values()].filter((o) => o.view.buildable).map((o) => o.marker);
    for (const marker of targets) marker.setAlpha(1);
    if (!this.buildMode || targets.length === 0) return;
    const pulse = ASSETS.buildablePulse;
    this.buildTween = this.tweens.add({ targets, alpha: { from: pulse.max, to: pulse.min }, duration: pulse.periodMs / 2, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ------------------------------------------------------------------ drawing

  /** Tile edges of the whole grid, drawn once; only its alpha changes. */
  private drawGrid(): void {
    const g = this.grid;
    const n = CITY_LAYOUT.size;
    g.lineStyle(1, ASSETS.grid.color, 1);
    for (let i = 0; i <= n; i++) {
      const a = tileToScreen(i, 0, CITY_TILE.w, CITY_TILE.h);
      const b = tileToScreen(i, n, CITY_TILE.w, CITY_TILE.h);
      const c = tileToScreen(0, i, CITY_TILE.w, CITY_TILE.h);
      const d = tileToScreen(n, i, CITY_TILE.w, CITY_TILE.h);
      g.lineBetween(a.x, a.y, b.x, b.y);
      g.lineBetween(c.x, c.y, d.x, d.y);
    }
  }

  /** Progress bars of plots under construction (at most one with the single build queue). */
  private drawProgress(): void {
    const g = this.progress;
    g.clear();
    const style = ASSETS.progress;
    const scale = 1 / this.view.zoom;
    const now = Date.now();
    for (const o of this.plots.values()) {
      const p = o.view.progress;
      if (!p || !o.onScreen) continue;
      const share = Math.min(1, Math.max(0, (now - p.startsAt) / Math.max(1, p.endsAt - p.startsAt)));
      const w = style.width * scale;
      const h = style.height * scale;
      const x = o.center.x - w / 2;
      const y = o.label.y + 3 * scale;
      g.fillStyle(style.back, 0.85).fillRect(x, y, w, h);
      g.fillStyle(style.fill, 1).fillRect(x, y, w * share, h);
      g.lineStyle(1 * scale, style.border, 0.8).strokeRect(x, y, w, h);
    }
  }
}
