import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { artRegistry } from '../src/art';
import { cat } from '../src/art/sprites/cat';
import { humanSheets } from '../src/art/sprites/human';
import { lobbyProps } from '../src/art/sprites/props';
import { testRegistry } from '../src/preview/test-registry';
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
  // One texture per sheet and tileset and one Phaser animation per sheet animation, for the
  // real registry plus the test registry the page always shows (DECISIONS #27).
  const sheets = [...artRegistry.sheets, ...testRegistry.sheets];
  expect(report?.textures).toBe(
    sheets.length + artRegistry.tilesets.length + testRegistry.tilesets.length,
  );
  expect(report?.animations).toBe(
    sheets.reduce((sum, sheet) => sum + Object.keys(sheet.animations).length, 0),
  );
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

// Review screenshots of the cat (P1.S4) go to docs/art-review/ (desktop Chromium only; the other
// projects keep theirs in the test output).
const REVIEW_DIR = fileURLToPath(new URL('../docs/art-review/', import.meta.url));

test('shows every cat animation', async ({ page }, testInfo) => {
  const saveForReview = testInfo.project.name === 'chromium';
  if (saveForReview) mkdirSync(REVIEW_DIR, { recursive: true });
  const animations = Object.entries(cat.animations).map(([name, a]) => ({
    name,
    frames: a.frames.length,
  }));
  const maxFrames = Math.max(...animations.map((a) => a.frames));

  for (let frame = 0; frame < maxFrames; frame++) {
    await page.goto(`./art.html?only=cat&frame=${String(frame)}`);
    await page.waitForFunction(() => window.__artPreview?.ready === true);
    await expect(page.locator('#validator-report')).toHaveAttribute('data-state', 'clean');
    // Every cat animation is listed, once.
    await expect(page.locator('.tile[data-kind="animation"][data-art^="cat/"]')).toHaveCount(
      animations.length,
    );

    for (const { name, frames } of animations) {
      // Frame 0 of every animation, and every frame of the walk cycle.
      if (frame >= frames || (frame > 0 && name !== 'walk')) continue;
      const tile = page.locator(`[data-art="cat/${name}"]`);
      await expect(tile.locator('.info')).toContainText(
        `frame ${String(frame + 1)}/${String(frames)}`,
      );
      // The ×4 view is drawn: some pixels are opaque.
      const x4 = tile.locator('canvas').nth(1);
      const opaque = await x4.evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
        let count = 0;
        for (let i = 3; i < (data?.length ?? 0); i += 4) if ((data?.[i] ?? 0) > 0) count++;
        return count;
      });
      expect(opaque, `cat/${name} frame ${String(frame)}`).toBeGreaterThan(100);
      const file = name === 'walk' ? `cat-walk-${String(frame)}.png` : `cat-${name}.png`;
      await x4.screenshot({
        path: saveForReview ? REVIEW_DIR + file : testInfo.outputPath(file),
        animations: 'disabled',
      });
    }
  }
});

// Review screenshots of the base human and the three watchers of the lobby (P1.S5): frame 0 of
// every animation at ×4, the idle frame at ×1 (to judge the silhouette) and the walk cycle of the
// base.
test('shows every human variant', async ({ page }, testInfo) => {
  // Seven page loads and some thirty screenshots.
  test.slow();
  const saveForReview = testInfo.project.name === 'chromium';
  if (saveForReview) mkdirSync(REVIEW_DIR, { recursive: true });
  const target = (file: string): string =>
    saveForReview ? REVIEW_DIR + file : testInfo.outputPath(file);
  const opaquePixels = (canvas: HTMLCanvasElement): number => {
    const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < (data?.length ?? 0); i += 4) if ((data?.[i] ?? 0) > 0) count++;
    return count;
  };

  for (const sheet of humanSheets) {
    const animations = Object.entries(sheet.animations).map(([name, a]) => ({
      name,
      frames: a.frames.length,
    }));
    const frameCount = sheet.id === 'human' ? 4 : 1;
    for (let frame = 0; frame < frameCount; frame++) {
      await page.goto(`./art.html?only=${sheet.id}&frame=${String(frame)}`);
      await page.waitForFunction(() => window.__artPreview?.ready === true);
      await expect(page.locator('#validator-report')).toHaveAttribute('data-state', 'clean');
      await expect(
        page.locator(`.tile[data-kind="animation"][data-art^="${sheet.id}/"]`),
      ).toHaveCount(animations.length);

      for (const { name, frames } of animations) {
        // Frame 0 of every animation, and the whole walk cycle of the base.
        if (frame >= frames || (frame > 0 && name !== 'walk')) continue;
        const tile = page.locator(`[data-art="${sheet.id}/${name}"]`);
        await expect(tile.locator('.info')).toContainText(
          `frame ${String(frame + 1)}/${String(frames)}`,
        );
        const x4 = tile.locator('canvas').nth(1);
        // The ×4 view is drawn: some pixels are opaque.
        expect(
          await x4.evaluate(opaquePixels),
          `${sheet.id}/${name} frame ${String(frame)}`,
        ).toBeGreaterThan(100);
        const file =
          name === 'walk'
            ? `human-${sheet.id}-walk-${String(frame)}.png`
            : `human-${sheet.id}-${name}.png`;
        await x4.screenshot({ path: target(file), animations: 'disabled' });
        if (name === 'idle' && frame === 0) {
          await tile
            .locator('canvas')
            .nth(0)
            .screenshot({ path: target(`human-${sheet.id}-idle-x1.png`), animations: 'disabled' });
        }
      }
    }
  }
});

// The lobby demo scene (P1.S6): the background with parallax, the cat walking across, the neighbour
// crossing and the concierge turning. Review screenshots go to docs/art-review/ (desktop Chromium).
test('the lobby demo scene renders and animates', async ({ page }, testInfo) => {
  test.slow();
  const saveForReview = testInfo.project.name === 'chromium';
  if (saveForReview) mkdirSync(REVIEW_DIR, { recursive: true });
  const target = (file: string): string =>
    saveForReview ? REVIEW_DIR + file : testInfo.outputPath(file);

  await page.goto('./art.html?scene=lobby');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  await expect(page.locator('#validator-report')).toHaveAttribute('data-state', 'clean');
  const canvas = page.locator('#app canvas');
  await canvas.waitFor();
  const lobby = (): Promise<NonNullable<Window['__artPreview']>['lobby']> =>
    page.evaluate(() => {
      const state = window.__artPreview?.lobby;
      return state ? { ...state } : undefined;
    });

  // Let the demo run a few steps, then take a picture; 30 steps later take another.
  await page.waitForFunction(() => (window.__artPreview?.lobby?.steps ?? 0) >= 10);
  const first = await lobby();
  const shotA = await canvas.screenshot({ path: target('lobby-demo-1.png') });
  const stepsA = (await lobby())?.steps ?? 0;
  await page.waitForFunction(
    (steps) => (window.__artPreview?.lobby?.steps ?? 0) >= steps + 30,
    stepsA,
  );
  const second = await lobby();
  const shotB = await canvas.screenshot({ path: target('lobby-demo-2.png') });

  // The scene moved: the pictures differ and the cat and the neighbour are elsewhere.
  expect(Buffer.compare(shotA, shotB)).not.toBe(0);
  expect(second?.catX).not.toBe(first?.catX);
  expect(second?.neighbourX).not.toBe(first?.neighbourX);
  const a = decodePng(shotA);
  const b = decodePng(shotB);
  let differing = 0;
  for (let y = 0; y < a.height; y += 2) {
    for (let x = 0; x < a.width; x += 2) {
      const p = pixelAt(a, x, y);
      const q = pixelAt(b, x, y);
      if (p[0] !== q[0] || p[1] !== q[1] || p[2] !== q[2]) differing++;
    }
  }
  expect(differing).toBeGreaterThan(20);

  // It is a lobby, not a blank canvas: many distinct colours, none of them the black page.
  const colours = new Set<string>();
  for (let y = 0; y < a.height; y += 4) {
    for (let x = 0; x < a.width; x += 4) colours.add(pixelAt(a, x, y).join(','));
  }
  expect(colours.size).toBeGreaterThan(8);
  expect(colours.has('0,0,0')).toBe(false);

  // The cat passes behind the column (x 288–303) and reaches the lift: the demo is held still at
  // those moments, so that the pictures for the review show them.
  const holdWhen = (from: number, to: number): Promise<unknown> =>
    page.waitForFunction(
      ([low, high]) => {
        const x = window.__artPreview?.lobby?.catX ?? 0;
        if (x < (low ?? 0) || x > (high ?? 0)) return false;
        window.__artPreview?.lobbyControl?.pause();
        return true;
      },
      [from, to],
    );
  await holdWhen(284, 296);
  await canvas.screenshot({ path: target('lobby-demo-column.png') });
  await page.evaluate(() => {
    window.__artPreview?.lobbyControl?.resume();
  });
  await holdWhen(840, 860);
  await canvas.screenshot({ path: target('lobby-demo-lift.png') });
});

// Review screenshots of the lobby background (all layers at ×1) and of every prop at ×4.
test('shows the lobby background and every prop', async ({ page }, testInfo) => {
  test.slow();
  const saveForReview = testInfo.project.name === 'chromium';
  if (saveForReview) mkdirSync(REVIEW_DIR, { recursive: true });
  const target = (file: string): string =>
    saveForReview ? REVIEW_DIR + file : testInfo.outputPath(file);

  await page.goto('./art.html?only=lobby');
  await page.waitForFunction(() => window.__artPreview?.ready === true);
  await expect(page.locator('#validator-report')).toHaveAttribute('data-state', 'clean');
  const background = page.locator('[data-art="tilemap/lobby"] canvas');
  await expect(background).toHaveCount(1);
  expect(await background.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([
    960, 272,
  ]);
  await background.screenshot({ path: target('lobby-background.png'), animations: 'disabled' });
  await expect(page.locator('[data-art="tileset/lobby"]')).toHaveCount(1);

  for (const sheet of lobbyProps) {
    await page.goto(`./art.html?only=${sheet.id}&frame=0`);
    await page.waitForFunction(() => window.__artPreview?.ready === true);
    for (const name of Object.keys(sheet.animations)) {
      const tile = page.locator(`[data-art="${sheet.id}/${name}"]`);
      await expect(tile).toHaveCount(1);
      const x4 = tile.locator('canvas').nth(1);
      expect(
        await x4.evaluate((canvas: HTMLCanvasElement) => {
          const data = canvas
            .getContext('2d')
            ?.getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let i = 3; i < (data?.length ?? 0); i += 4) if ((data?.[i] ?? 0) > 0) count++;
          return count;
        }),
        `${sheet.id}/${name}`,
      ).toBeGreaterThan(30);
      await x4.screenshot({
        path: target(`prop-${sheet.id}-${name}.png`),
        animations: 'disabled',
      });
    }
  }
});
