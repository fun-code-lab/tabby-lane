// The art preview page (dev and e2e builds only). P1.S2 ships the minimum: it builds the textures
// of the registry plus a small test sheet and shows the test sheet at ×1 and ×4. P1.S3 turns it
// into the full review page.

import '../ui/styles.css';
import Phaser from 'phaser';
import { artRegistry } from '../art';
import { createGame } from '../render/game';
import { animationKey, buildTextures, frameName, type TextureReport } from '../render/textures';
import { testRegistry, testSheet } from './test-registry';

/** What the E2E tests read from the page. */
export interface ArtPreviewState {
  ready: boolean;
  report?: TextureReport;
}

declare global {
  interface Window {
    __artPreview?: ArtPreviewState;
  }
}

/** Where the ×4 test sprite is drawn, in canvas pixels. The E2E test samples around here. */
export const SHOWN_AT = { x: 40, y: 40, scale: 4 } as const;

class PreviewScene extends Phaser.Scene {
  constructor() {
    super('art-preview');
  }

  create(): void {
    const report = buildTextures(this.textures, this.anims, {
      sheets: [...artRegistry.sheets, ...testRegistry.sheets],
      tilesets: [...artRegistry.tilesets, ...testRegistry.tilesets],
    });
    console.info(
      `textures: ${String(report.textures)} built, ${String(report.frames)} frames, ${report.ms.toFixed(1)} ms`,
    );

    // Frozen on the first frame, at ×4: the pixel check reads this one.
    this.add
      .image(SHOWN_AT.x, SHOWN_AT.y, testSheet.id, frameName('swatch', 0))
      .setOrigin(0, 0)
      .setScale(SHOWN_AT.scale);
    // The same animation playing, at ×1 and ×4.
    this.add
      .sprite(160, 40, testSheet.id)
      .setOrigin(0, 0)
      .play(animationKey(testSheet.id, 'swatch'));
    this.add
      .sprite(200, 40, testSheet.id)
      .setOrigin(0, 0)
      .setScale(SHOWN_AT.scale)
      .play(animationKey(testSheet.id, 'swatch'));
    // A tileset frame.
    this.add.image(40, 120, 'testtiles', 0).setOrigin(0, 0);
    this.add.image(56, 120, 'testtiles', 1).setOrigin(0, 0);

    window.__artPreview = { ready: true, report };
  }
}

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app element');
createGame(app, [PreviewScene]);
