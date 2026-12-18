import { decodePng, pixelAt } from './support/png';
import { expect, test } from './support/page';

const BASE_WIDTH = 480;
// src/preview/art-preview.ts draws the first frame of the test sheet at ×4 here.
const SHOWN_AT = { x: 40, y: 40, scale: 4 };
// Palette colours of the characters in row 0 of the test sheet (`034efgvu`), see palette.ts.
const ROW0: [number, number, number][] = [
  [0x1b, 0x14, 0x20], // 0 ink
  [0x8a, 0x4a, 0x22], // 3 fur-shade
  [0xe0, 0x7b, 0x2a], // 4 fur
  [0xd2, 0x56, 0x4a], // e brick-red
  [0xe0, 0xb0, 0x30], // f mustard
  [0x34, 0xa8, 0x9f], // g teal
  [0xff, 0xd7, 0x5a], // v lamp
  [0xff, 0xf6, 0xe0], // u white
];

test('boots textures from data without errors', async ({ page, browserName }, testInfo) => {
  await page.goto('./art.html');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  const canvas = page.locator('#app canvas');
  await canvas.waitFor();
  // Let Phaser draw its first frames.
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            done();
          });
        }),
      ),
  );

  // Building the textures of the test registry takes < 100 ms in Chromium (logged).
  const report = await page.evaluate(() => window.__artPreview?.report);
  expect(report?.textures).toBe(2);
  expect(report?.animations).toBe(1);
  console.log(`[${browserName}] texture generation: ${(report?.ms ?? NaN).toFixed(1)} ms`);
  testInfo.annotations.push({ type: 'textures-ms', description: String(report?.ms) });
  if (browserName === 'chromium') expect(report?.ms).toBeLessThan(100);

  // Pixels read from the screen equal the palette colour of the source pixel. The canvas is
  // 480×270 zoomed by an integer; the sprite is drawn at ×4 on top of that.
  const box = await canvas.boundingBox();
  if (!box) throw new Error('No canvas box');
  const zoom = box.width / BASE_WIDTH;
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const shot = decodePng(await page.screenshot({ path: testInfo.outputPath('preview.png') }));
  // Centre of world pixel (px, py) of the sprite, in device pixels (the middle of a solid block).
  const at = (px: number, py: number): [number, number] => [
    Math.round((box.x + (SHOWN_AT.x + (px + 0.5) * SHOWN_AT.scale) * zoom) * dpr),
    Math.round((box.y + (SHOWN_AT.y + (py + 0.5) * SHOWN_AT.scale) * zoom) * dpr),
  ];
  ROW0.forEach((colour, px) => {
    expect(pixelAt(shot, ...at(px, 0)), `pixel ${String(px)},0`).toEqual(colour);
  });
  // Transparent pixel: the black page background shows through.
  expect(pixelAt(shot, ...at(0, 1))).toEqual([0, 0, 0]);
  // A pixel written lower in the frame (bottom-right, brick red) and the swatch centre (fur).
  expect(pixelAt(shot, ...at(7, 7))).toEqual(ROW0[3]);
  expect(pixelAt(shot, ...at(3, 3))).toEqual(ROW0[2]);
  // Crisp: just inside a block's left edge is the same colour as its centre (no blending).
  // Only with a whole number of device pixels per block (DECISIONS #22).
  const block = SHOWN_AT.scale * zoom * dpr;
  if (Number.isInteger(block)) {
    const [cx, cy] = at(3, 0);
    expect(pixelAt(shot, cx - block / 2 + 1, cy)).toEqual(ROW0[3]);
    expect(pixelAt(shot, cx - block / 2 - 1, cy)).toEqual(ROW0[2]);
  }
});

test('lists every registered animation', async ({ page }) => {
  await page.goto('./art.html');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  const expected = await page.evaluate(() => window.__artPreview?.animations);
  expect(expected).toBeGreaterThan(0);
  // One tile per sheet or rig animation; tilesets and tilemaps are other kinds.
  await expect(page.locator('.tile[data-kind="animation"], .tile[data-kind="rig"]')).toHaveCount(
    expected ?? -1,
  );
  const swatch = page.locator('[data-art="testpat/swatch"]');
  await expect(swatch).toHaveCount(1);
  // ×1 and ×4 views.
  const sizes = await swatch
    .locator('canvas')
    .evaluateAll((all) =>
      all.map((c) => [c.getBoundingClientRect().width, c.getBoundingClientRect().height]),
    );
  expect(sizes).toEqual([
    [8, 8],
    [32, 32],
  ]);
});

test('filters and freezes frames by query', async ({ page }) => {
  await page.goto('./art.html?only=testpat&frame=1');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  await expect(page.locator('.tile')).toHaveCount(1);
  await expect(page.locator('[data-art="testpat/swatch"]')).toHaveCount(1);
  await expect(page.locator('[data-art="tileset/testtiles"]')).toHaveCount(0);
  const info = page.locator('[data-art="testpat/swatch"] .info');
  await expect(info).toContainText('frame 2/2');
  // Frozen: still frame 2 after the animation would have advanced (2 fps).
  await page.waitForTimeout(1200);
  await expect(info).toContainText('frame 2/2');

  // Unfrozen: pause, then step wraps around the two frames.
  await page.goto('./art.html?only=testpat');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  await page.locator('#play').click();
  const before = await info.textContent();
  await page.locator('#step').click();
  await expect(info).not.toHaveText(before ?? '');
  await page.locator('#step-back').click();
  await expect(info).toHaveText(before ?? '');
});

test('shows a clean validator report', async ({ page }) => {
  await page.goto('./art.html');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  const report = page.locator('#validator-report');
  await expect(report).toHaveAttribute('data-state', 'clean');
  await expect(report).toContainText('no problems');
  expect(await page.evaluate(() => window.__artPreview?.problems)).toEqual([]);
});
