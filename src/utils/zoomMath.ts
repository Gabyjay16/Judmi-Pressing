export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const MIN_ZOOM_SCALE = 1;
export const MAX_ZOOM_SCALE = 4;

export function clampScale(scale: number, min = MIN_ZOOM_SCALE, max = MAX_ZOOM_SCALE): number {
  if (!Number.isFinite(scale)) return min;
  return Math.min(max, Math.max(min, Number(scale.toFixed(3))));
}

export function getTouchDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function getTouchMidpoint(a: Point, b: Point): Point {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

export function clampTranslate(
  translate: Point,
  scale: number,
  containerSize: Size
): Point {
  if (scale <= 1 || containerSize.width <= 0 || containerSize.height <= 0) {
    return { x: 0, y: 0 };
  }

  const maxOffsetX = ((scale - 1) * containerSize.width) / 2;
  const maxOffsetY = ((scale - 1) * containerSize.height) / 2;

  return {
    x: Math.min(maxOffsetX, Math.max(-maxOffsetX, translate.x)),
    y: Math.min(maxOffsetY, Math.max(-maxOffsetY, translate.y)),
  };
}

/**
 * Computes the next translation when zooming around a focal point relative
 * to the center of the zoom container, keeping the focal point anchored.
 */
export function zoomAroundPoint(
  currentTranslate: Point,
  currentScale: number,
  nextScale: number,
  focalOffsetFromCenter: Point,
  containerSize: Size
): Point {
  const clampedNext = clampScale(nextScale);
  if (clampedNext <= 1 || currentScale <= 0) {
    return { x: 0, y: 0 };
  }

  const ratio = clampedNext / currentScale;
  const rawX = focalOffsetFromCenter.x - (focalOffsetFromCenter.x - currentTranslate.x) * ratio;
  const rawY = focalOffsetFromCenter.y - (focalOffsetFromCenter.y - currentTranslate.y) * ratio;

  return clampTranslate({ x: rawX, y: rawY }, clampedNext, containerSize);
}
