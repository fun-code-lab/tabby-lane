// Without WebGL Phaser draws on a 2D canvas, which cannot draw data textures.
import { expect, openGame, test } from './support/page';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its canvas below
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: unknown,
    ) {
      return type.includes('webgl') ? null : getContext.call(this, type, options);
    } as typeof getContext;
  });
});

test('the title, the street and a minigame are drawn without WebGL', async ({ page }) => {
  await openGame(page);
  // A 2D context is only handed out by a canvas that is not using WebGL.
  const drawn = () =>
    page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('#app canvas');
      const context = canvas?.getContext('2d');
      if (!canvas || !context) return 0;
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colours = new Set<string>();
      for (let at = 0; at < data.length; at += 4) colours.add(data.subarray(at, at + 3).join(','));
      return colours.size;
    });

  // The picture behind the title screen.
  await expect.poll(drawn).toBeGreaterThan(8);

  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1 });
  });
  await expect.poll(drawn).toBeGreaterThan(8);

  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', difficulty: 'normal', seed: 1 });
    window.__tabbylane?.advance(30);
  });
  await expect.poll(drawn).toBeGreaterThan(8);
});
