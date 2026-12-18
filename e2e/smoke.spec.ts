import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodePng, pixelAt } from './support/png';
import { expect, openGame, test } from './support/page';

const BASE_WIDTH = 480;
const BASE_HEIGHT = 270;
// Placeholder colours of src/render/boot-scene.ts.
const FRAME: [number, number, number] = [0xf2, 0xd4, 0x9b];
const SKY: [number, number, number] = [0x2b, 0x3a, 0x67];

test('renders a styled page with a canvas at an integer scale', async ({ page }, testInfo) => {
  await openGame(page);

  // The stylesheet was applied: black page, grid layout.
  const body = await page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return { background: style.backgroundColor, display: style.display };
  });
  expect(body).toEqual({ background: 'rgb(0, 0, 0)', display: 'grid' });

  const canvas = page.locator('#app canvas');
  expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([
    BASE_WIDTH,
    BASE_HEIGHT,
  ]);
  expect(await canvas.evaluate((c) => getComputedStyle(c).imageRendering)).toBe('pixelated');

  // Integer scale: the largest one that fits, and the field is centred.
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('No canvas box');
  const expected = Math.max(
    1,
    Math.floor(Math.min(viewport.width / BASE_WIDTH, viewport.height / BASE_HEIGHT)),
  );
  expect(box.width).toBe(BASE_WIDTH * expected);
  expect(box.height).toBe(BASE_HEIGHT * expected);
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(1);

  // The scene is visible (not black) and crisp: with one device pixel per CSS pixel, the
  // one-pixel frame is exactly `expected` pixels wide, with no blended edge.
  const shot = await page.screenshot({ path: testInfo.outputPath('field.png') });
  const raster = decodePng(shot);
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const left = Math.round(box.x * dpr);
  const middle = Math.round((box.y + box.height / 2) * dpr);
  const step = expected * dpr;
  expect(pixelAt(raster, left + Math.floor(step * 0.5), middle)).toEqual(FRAME);
  expect(pixelAt(raster, left + Math.floor(step * 2), middle)).toEqual(SKY);
  if (Number.isInteger(step)) {
    expect(pixelAt(raster, left + step - 1, middle)).toEqual(FRAME);
    expect(pixelAt(raster, left + step, middle)).toEqual(SKY);
  }
});

test('runs under the CSP without violations or external requests', async ({ page, watch }) => {
  await openGame(page);

  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(policy).toContain("default-src 'self'");
  expect(policy).not.toContain('unsafe-eval');
  expect(policy).not.toContain('unsafe-inline');

  // No inline script in the built page: this is what the CSP would block.
  expect(await page.locator('script:not([src])').count()).toBe(0);

  // The page really loaded something, and all of it came from our own origin.
  const origin = new URL(page.url()).origin;
  expect(watch.requests.length).toBeGreaterThan(1);
  for (const url of watch.requests) {
    if (/^(data|blob):/.test(url)) continue;
    expect(new URL(url).origin).toBe(origin);
  }
  // Violations and console errors are checked by the `watch` fixture after the test.
});

test('works from a sub-path', async ({ page, watch, request, baseURL }) => {
  await openGame(page);

  const prefix = new URL(baseURL ?? '').pathname;
  expect(prefix).toBe('/tabby-lane/');
  expect(new URL(page.url()).pathname.startsWith(prefix)).toBe(true);
  for (const url of watch.requests) {
    if (/^(data|blob):/.test(url)) continue;
    expect(new URL(url).pathname.startsWith(prefix), url).toBe(true);
  }

  // The root of the origin serves nothing, as on a GitHub Pages project site.
  const root = await request.get(new URL('/', baseURL ?? '').toString());
  expect(root.status()).toBe(404);
});

test('the production build has no art.html', () => {
  // Needs `npm run build` (or `vite build`) first: `npm run e2e` does it.
  const dist = resolve(import.meta.dirname, '..', 'dist');
  expect(
    existsSync(resolve(dist, 'index.html')),
    'dist/index.html (run the production build)',
  ).toBe(true);
  expect(existsSync(resolve(dist, 'art.html'))).toBe(false);
  const all = readdirSync(dist, { recursive: true, encoding: 'utf8' });
  expect(all.filter((name) => name.includes('art'))).toEqual([]);
  expect(readFileSync(resolve(dist, 'index.html'), 'utf8')).toContain('Content-Security-Policy');
});
