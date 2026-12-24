// The cat walks in front of everything on the pavement, also at the top of a jump, when its feet
// are higher on the screen than the feet of the furniture.
import { hexToRgb, paletteEntry, TRANSPARENT } from '../src/art/format';
import { cat } from '../src/art/sprites/cat';
import { followScroll } from '../src/render/camera';
import { decodePng, pixelAt, type Raster } from './support/png';
import { expect, openGame, test } from './support/page';

// A whole zoom on every project: the pixels of the cat are compared one by one.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  deviceScaleFactor: 1,
  viewport: { width: 960, height: 540 },
});

/**
 * The share of the cat's opaque pixels that are on screen, for the frame of its air animations that
 * matches best. `feet` is in canvas pixels; the screenshot is `zoom` times the canvas.
 */
function catShown(shot: Raster, zoom: number, feet: { x: number; y: number }): number {
  const frames = [...(cat.animations.jumpUp?.frames ?? []), ...(cat.animations.fall?.frames ?? [])];
  return Math.max(
    ...frames.map((frame) => {
      let total = 0;
      let shown = 0;
      frame.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const char = row.charAt(x);
          if (char === TRANSPARENT) continue;
          const expected = hexToRgb(paletteEntry(char)?.hex ?? '#000000').join(',');
          const sx = Math.round(feet.x) - cat.anchor.x + x;
          const sy = Math.round(feet.y) - cat.anchor.y + y;
          total += 1;
          const found = pixelAt(shot, Math.floor((sx + 0.5) * zoom), Math.floor((sy + 0.5) * zoom));
          if (found.join(',') === expected) shown += 1;
        }
      });
      return shown / total;
    }),
  );
}

for (const { name, at, jumpSteps } of [
  { name: 'the bench', at: undefined, jumpSteps: 7 },
  { name: 'the box and its marker', at: 'alley-box' as const, jumpSteps: 14 },
]) {
  test(`a jumping cat stays in front of ${name}`, async ({ page }, testInfo) => {
    await openGame(page);
    const feet = await page.evaluate(
      ({ at, jumpSteps }) => {
        const hook = window.__tabbylane;
        hook?.startStreet({ seed: 1, at });
        // From the start of the street to the middle of the first bench (x 64).
        if (at === undefined) {
          for (let i = 0; i < 60; i++) {
            if ((hook?.state().street?.catX ?? 0) >= 60) break;
            hook?.input({ right: true }, 1);
          }
          hook?.advance(30);
        }
        hook?.input({ up: true, jumpPressed: true }, jumpSteps);
        const street = hook?.state().street;
        return { x: street?.catX ?? 0, y: street?.catY ?? 0 };
      },
      { at, jumpSteps },
    );
    // In the air, its feet above those of the furniture (y 222 or 224).
    expect(feet.y).toBeLessThan(221);

    const canvas = page.locator('#app canvas');
    const shot = decodePng(await canvas.screenshot({ path: testInfo.outputPath('jump.png') }));
    // The camera has followed the cat along the street (3360 px) on a 480 px view.
    const screenFeet = { x: feet.x - followScroll(0, feet.x, 480, 3360), y: feet.y };
    expect(catShown(shot, shot.width / 480, screenFeet)).toBe(1);
  });
}
