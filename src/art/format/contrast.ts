// WCAG contrast ratio between two palette colours, in pure arithmetic (no Math.pow, NFR-1).
import { hexToRgb } from './palette';

/** The fifth root of `y` in [0, 1], by Newton's method from above (monotonic, 40 steps). */
function fifthRoot(y: number): number {
  if (y <= 0) return 0;
  let x = 1;
  for (let i = 0; i < 40; i++) {
    const x2 = x * x;
    x -= (x2 * x2 * x - y) / (5 * x2 * x2);
  }
  return x;
}

/** x^2.4 for x in [0, 1]: x² · (x²)^(1/5). */
function pow24(x: number): number {
  const x2 = x * x;
  return x2 * fifthRoot(x2);
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : pow24((c + 0.055) / 1.055);
}

/** Relative luminance of a `#rrggbb` colour, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Contrast ratio, 1 (equal) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
