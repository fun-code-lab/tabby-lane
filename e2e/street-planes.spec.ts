// The cat walks in front of everything on the pavement, also at the top of a jump, when its feet
// are higher on the screen than the feet of the furniture.
import { cat } from '../src/art/sprites/cat';
import { followScroll } from '../src/render/camera';
import { decodePng, type Raster } from './support/png';
import { shownShare } from './support/sprite';
import { expect, openGame, test } from './support/page';

// A whole zoom on every project: the pixels of the cat are compared one by one.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  deviceScaleFactor: 1,
  viewport: { width: 960, height: 540 },
});

/** How much of the cat is on screen, for the frame of its air animations that matches best. */
function catShown(shot: Raster, zoom: number, feet: { x: number; y: number }): number {
  const frames = [...(cat.animations.jumpUp?.frames ?? []), ...(cat.animations.fall?.frames ?? [])];
  return Math.max(...frames.map((frame) => shownShare(shot, zoom, frame, cat.anchor, feet)));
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
