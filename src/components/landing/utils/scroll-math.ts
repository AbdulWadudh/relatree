/**
 * Pure geometry for scroll-linked animation.
 *
 * Kept free of the DOM so the arithmetic can be tested without a browser. The root viewport
 * never scrolls in this app, so every measurement here is relative to a named scroll
 * container, never to `window`.
 */

export interface SpanGeometry {
  readonly scrollTop: number;
  /** Visible height of the scroll container, not the window. */
  readonly viewportHeight: number;
  /** Distance from the top of the scrollable content to the element's leading edge. */
  readonly elementTop: number;
  readonly elementHeight: number;
}

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * How far an element has travelled across the viewport. 0 the instant its leading edge
 * touches the trailing edge of the viewport, 1 the instant its trailing edge clears the
 * leading edge.
 */
export function spanProgress(geometry: SpanGeometry): number {
  const travel = geometry.elementHeight + geometry.viewportHeight;
  if (travel <= 0) return 1;
  const travelled = geometry.scrollTop + geometry.viewportHeight - geometry.elementTop;
  return clamp01(travelled / travel);
}

/**
 * Progress through an element taller than the viewport, as used by a pinned act: 0 when its
 * leading edge reaches the top of the viewport, 1 when its trailing edge reaches the bottom.
 * An element no taller than the viewport has no pinned travel, so it reports 0 until passed.
 */
export function pinProgress(geometry: SpanGeometry): number {
  const travel = geometry.elementHeight - geometry.viewportHeight;
  if (travel <= 0) return geometry.scrollTop >= geometry.elementTop ? 1 : 0;
  return clamp01((geometry.scrollTop - geometry.elementTop) / travel);
}

/** Re-maps a sub-window of a 0..1 progress onto its own 0..1. */
export function window01(progress: number, start: number, end: number): number {
  if (end <= start) return progress >= end ? 1 : 0;
  return clamp01((progress - start) / (end - start));
}

/**
 * The sub-progress of one item in a staggered group. Items start in order and each one
 * takes `windowSize` of the parent progress, so the last item finishes exactly at 1.
 */
export function staggerWindow(
  progress: number,
  index: number,
  count: number,
  windowSize = 0.5,
): number {
  if (count <= 1) return window01(progress, 0, windowSize);
  const size = Math.min(Math.max(windowSize, 0.01), 1);
  const lastStart = 1 - size;
  const start = (index / (count - 1)) * lastStart;
  return window01(progress, start, start + size);
}

/**
 * Which growth stage the page is showing, given overall progress and a stage count.
 * Clamped at both ends so the graph is never empty and never over-runs its last stage.
 */
export function stageAt(progress: number, stageCount: number): number {
  if (stageCount <= 1) return 0;
  const raw = Math.floor(clamp01(progress) * stageCount);
  return Math.min(raw, stageCount - 1);
}
