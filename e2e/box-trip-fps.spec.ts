import { expect, openGame, test } from './support/page';

// Desktop Chromium only (playwright.config.ts): the frame rate is measured there, and trace
// recording is off for the same reason as in box-trip.spec.ts (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

test('draws the lobby at 60 fps', async ({ page }, testInfo) => {
  await openGame(page);
  // Real-time play with nobody pressing anything: the loop steps the minigame and draws the lobby.
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({
      id: 'box-trip',
      difficulty: 'normal',
      seed: 2,
      live: true,
    });
  });
  const frames = await page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const times: number[] = [];
        let last = performance.now();
        const tick = (now: number): void => {
          times.push(now - last);
          last = now;
          if (times.length < 301) requestAnimationFrame(tick);
          else done(times.slice(1));
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(frames).toHaveLength(300);
  const sorted = [...frames].sort((a, b) => a - b);
  const median = sorted[150] ?? NaN;
  const p95 = sorted[285] ?? NaN;
  const fps = 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length);
  console.log(
    `[${testInfo.project.name}] lobby over 300 frames: ${fps.toFixed(1)} fps, median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`,
  );
  testInfo.annotations.push({ type: 'fps', description: fps.toFixed(1) });
  // 60 fps is 16.7 ms a frame: the median frame must not be longer than one refresh plus jitter.
  expect(median).toBeLessThan(20);
  expect(fps).toBeGreaterThan(50);
});
