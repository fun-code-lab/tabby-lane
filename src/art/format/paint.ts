// A small painter for art written as code (docs/art-style.md): props and background pieces are
// drawn from rectangles and ellipses on a character grid, then become ordinary frames. Pure
// integer arithmetic only (NFR-1).

import { TRANSPARENT } from './palette';
import { frameFromRows, type Frame } from './sheet';

export class Painter {
  private readonly grid: string[][];

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.grid = Array.from({ length: height }, () =>
      Array.from({ length: width }, () => TRANSPARENT),
    );
  }

  /** One pixel. Pixels outside the grid are ignored, so shapes may overhang the edge. */
  px(x: number, y: number, char: string): this {
    const row = this.grid[y];
    if (row !== undefined && x >= 0 && x < this.width) row[x] = char;
    return this;
  }

  /** The pixel at (x, y), or `.` outside the grid. */
  at(x: number, y: number): string {
    return this.grid[y]?.[x] ?? TRANSPARENT;
  }

  /** A filled rectangle. */
  rect(x: number, y: number, w: number, h: number, char: string): this {
    for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) this.px(px, py, char);
    return this;
  }

  hline(x: number, y: number, w: number, char: string): this {
    return this.rect(x, y, w, 1, char);
  }

  vline(x: number, y: number, h: number, char: string): this {
    return this.rect(x, y, 1, h, char);
  }

  /** A rectangle border of 1 px. */
  box(x: number, y: number, w: number, h: number, char: string): this {
    return this.hline(x, y, w, char)
      .hline(x, y + h - 1, w, char)
      .vline(x, y, h, char)
      .vline(x + w - 1, y, h, char);
  }

  /** A filled ellipse inscribed in the box (x, y, w, h). */
  ellipse(x: number, y: number, w: number, h: number, char: string): this {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = 2 * i + 1 - w;
        const dy = 2 * j + 1 - h;
        if (dx * dx * h * h + dy * dy * w * w <= w * w * h * h) this.px(x + i, y + j, char);
      }
    }
    return this;
  }

  /** Draw a frame over this painter, its top-left corner at (dx, dy); `.` leaves what is there. */
  stamp(frame: Frame, dx = 0, dy = 0): this {
    frame.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const char = row.charAt(x);
        if (char !== TRANSPARENT) this.px(dx + x, dy + y, char);
      }
    });
    return this;
  }

  frame(): Frame {
    return frameFromRows(this.grid.map((row) => row.join('')));
  }
}

/** A frame of `size` painted by `draw`. */
export function paintFrame(width: number, height: number, draw: (painter: Painter) => void): Frame {
  const painter = new Painter(width, height);
  draw(painter);
  return painter.frame();
}

/** The part of `frame` at (x, y) of size w × h; pixels outside the frame are transparent. */
export function cropFrame(frame: Frame, x: number, y: number, w: number, h: number): Frame {
  return frameFromRows(
    Array.from({ length: h }, (_row, j) => {
      let out = '';
      for (let i = 0; i < w; i++) {
        const char = frame[y + j]?.charAt(x + i) ?? '';
        out += char === '' ? TRANSPARENT : char;
      }
      return out;
    }),
  );
}
