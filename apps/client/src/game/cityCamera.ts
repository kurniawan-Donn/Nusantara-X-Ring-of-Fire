/**
 * City camera maths (Phase 11A-2), pure and unit-tested (test/cityCamera.test.ts).
 * The camera is described by the world point at the centre of the canvas and a zoom; world units
 * are 1× px (a tile is 64×32). The scene applies it with `camera.setZoom(zoom)` +
 * `camera.centerOn(cx, cy)`.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface CameraView {
  /** World point at the centre of the canvas. */
  cx: number;
  cy: number;
  zoom: number;
}
export interface ZoomLimits {
  minZoom: number;
  maxZoom: number;
}

/** World rectangle the canvas shows. */
export function viewRect(view: CameraView, viewport: Size): Rect {
  const w = viewport.w / view.zoom;
  const h = viewport.h / view.zoom;
  return { x: view.cx - w / 2, y: view.cy - h / 2, w, h };
}

/**
 * Lowest zoom at which the view still fits inside `bounds` on both axes (Phase 11A-3): zooming
 * further out would show past the edge of the city background.
 */
export const coverZoom = (viewport: Size, bounds: Rect) => Math.max(viewport.w / bounds.w, viewport.h / bounds.h);

/**
 * Dynamic minimum zoom (Phase 11A-3): the configured minimum (0.6) on a small enough canvas,
 * otherwise the zoom at which the view exactly covers the background. Covering the background wins
 * over the maximum zoom on a canvas larger than the background at that zoom.
 */
export const minZoomFor = (viewport: Size, bounds: Rect, minZoom: number) => Math.max(minZoom, coverZoom(viewport, bounds));

/**
 * Keeps the view inside `bounds` (the city background): the zoom never drops below
 * `coverZoom` (so the view is never wider or taller than the background, e.g. after the window
 * grew), and the centre is clamped so no edge of the view leaves the background.
 */
export function clampView(view: CameraView, viewport: Size, bounds: Rect): CameraView {
  const zoom = Math.max(view.zoom, coverZoom(viewport, bounds));
  const halfW = viewport.w / zoom / 2;
  const halfH = viewport.h / zoom / 2;
  const axis = (c: number, half: number, start: number, length: number) =>
    half * 2 >= length ? start + length / 2 : Math.min(start + length - half, Math.max(start + half, c));
  return { zoom, cx: axis(view.cx, halfW, bounds.x, bounds.w), cy: axis(view.cy, halfH, bounds.y, bounds.h) };
}

/** Drag: the world follows the pointer (screen px moved since the last event). */
export function panBy(view: CameraView, dx: number, dy: number, viewport: Size, bounds: Rect): CameraView {
  return clampView({ ...view, cx: view.cx - dx / view.zoom, cy: view.cy - dy / view.zoom }, viewport, bounds);
}

/**
 * Zoom by `factor` keeping the world point under the cursor (screen px, canvas coordinates)
 * under the cursor, then clamp.
 */
export function zoomAt(view: CameraView, viewport: Size, cursor: { x: number; y: number }, factor: number, limits: ZoomLimits, bounds: Rect): CameraView {
  const zoom = Math.min(Math.max(limits.maxZoom, coverZoom(viewport, bounds)), Math.max(minZoomFor(viewport, bounds, limits.minZoom), view.zoom * factor));
  const dx = cursor.x - viewport.w / 2;
  const dy = cursor.y - viewport.h / 2;
  const wx = view.cx + dx / view.zoom;
  const wy = view.cy + dy / view.zoom;
  return clampView({ zoom, cx: wx - dx / zoom, cy: wy - dy / zoom }, viewport, bounds);
}

/** Opening zoom from the canvas width the HUD columns leave free. */
export function defaultZoom(freeWidth: number, config: { defaultZoomWidth: number; defaultMin: number; defaultMax: number }): number {
  return Math.min(config.defaultMax, Math.max(config.defaultMin, freeWidth / config.defaultZoomWidth));
}

/**
 * View that shows `target` in the middle of the free part of the canvas (between the HUD
 * columns), clamped to the bounds.
 */
export function centerOnFree(target: { x: number; y: number }, zoom: number, viewport: Size, insets: { left: number; right: number }, bounds: Rect): CameraView {
  const freeCenter = insets.left + (viewport.w - insets.left - insets.right) / 2;
  return clampView({ zoom, cx: target.x - (freeCenter - viewport.w / 2) / zoom, cy: target.y }, viewport, bounds);
}

/** Pointer travel decides drag vs click. */
export const isDrag = (dx: number, dy: number, threshold: number) => Math.hypot(dx, dy) > threshold;
