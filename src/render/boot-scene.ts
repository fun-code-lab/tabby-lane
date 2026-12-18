import Phaser from 'phaser';
import { artRegistry } from '../art';
import { buildTextures } from './textures';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';

/** Placeholder colours until the 32-colour palette exists (P1.S1). */
const SKY = 0x2b3a67;
const FRAME = 0xf2d49b;
const CHECK_DARK = 0x1c2541;
const CHECK_LIGHT = 0x496a9c;

/**
 * Empty first scene: a flat background, a one-pixel frame on the field edge and a small
 * checkerboard, so a screenshot shows at a glance that the field is visible, whole and crisp.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    // Every sheet and tileset becomes a texture once, at boot (FR-29, NFR-3).
    const report = buildTextures(this.textures, this.anims, artRegistry);
    if (import.meta.env.MODE !== 'production') {
      console.info(
        `textures: ${String(report.textures)} built, ${String(report.frames)} frames, ${report.ms.toFixed(1)} ms`,
      );
    }

    const g = this.add.graphics();
    g.fillStyle(SKY, 1).fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

    const cell = 8;
    const cols = 12;
    const rows = 4;
    const x0 = (BASE_WIDTH - cols * cell) / 2;
    const y0 = (BASE_HEIGHT - rows * cell) / 2;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        g.fillStyle((row + col) % 2 === 0 ? CHECK_DARK : CHECK_LIGHT, 1);
        g.fillRect(x0 + col * cell, y0 + row * cell, cell, cell);
      }
    }

    g.fillStyle(FRAME, 1);
    g.fillRect(0, 0, BASE_WIDTH, 1);
    g.fillRect(0, BASE_HEIGHT - 1, BASE_WIDTH, 1);
    g.fillRect(0, 0, 1, BASE_HEIGHT);
    g.fillRect(BASE_WIDTH - 1, 0, 1, BASE_HEIGHT);
  }
}
