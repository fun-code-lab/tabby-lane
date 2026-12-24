import { hexToRgb, paletteEntry, TRANSPARENT, type Frame } from '../../src/art/format';
import { pixelAt, type Raster } from './png';

/**
 * The share of a frame's opaque pixels that are on screen with its anchor at `feet` (canvas
 * pixels), drawn `scale` times its size. The screenshot is `zoom` times the canvas.
 */
export function shownShare(
  shot: Raster,
  zoom: number,
  frame: Frame,
  anchor: { x: number; y: number },
  feet: { x: number; y: number },
  scale = 1,
): number {
  const left = Math.round(feet.x) - anchor.x * scale;
  const top = Math.round(feet.y) - anchor.y * scale;
  let total = 0;
  let shown = 0;
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const char = row.charAt(x);
      if (char === TRANSPARENT) continue;
      const expected = hexToRgb(paletteEntry(char)?.hex ?? '#000000').join(',');
      const sx = left + (x + 0.5) * scale;
      const sy = top + (y + 0.5) * scale;
      total += 1;
      const found = pixelAt(shot, Math.floor(sx * zoom), Math.floor(sy * zoom));
      if (found.join(',') === expected) shown += 1;
    }
  });
  return shown / total;
}
