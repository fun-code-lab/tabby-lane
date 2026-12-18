/** Base resolution in world pixels (SPEC §6.6, DECISIONS #7). */
export const BASE_WIDTH = 480;
export const BASE_HEIGHT = 270;

export interface FieldLayout {
  /** Whole number of screen pixels per world pixel (NFR-11). Never below 1. */
  scale: number;
  /** Size of the scaled field in screen pixels. */
  width: number;
  height: number;
  /** Letterbox offsets: distance from the viewport's top-left corner to the field. */
  offsetX: number;
  offsetY: number;
}

/**
 * Largest integer scale at which the base field fits the viewport, with the offsets that
 * centre it. Pure: the caller supplies the viewport (SPEC §6.6).
 */
export function computeFieldLayout(
  viewportWidth: number,
  viewportHeight: number,
  baseWidth: number = BASE_WIDTH,
  baseHeight: number = BASE_HEIGHT,
): FieldLayout {
  const fit = Math.floor(Math.min(viewportWidth / baseWidth, viewportHeight / baseHeight));
  const scale = Number.isFinite(fit) ? Math.max(1, fit) : 1;
  const width = baseWidth * scale;
  const height = baseHeight * scale;
  return {
    scale,
    width,
    height,
    offsetX: Math.floor((viewportWidth - width) / 2),
    offsetY: Math.floor((viewportHeight - height) / 2),
  };
}
