// Frame rate on a phone-class CPU (NFR-3, P5.S5): mobile Chromium with the CPU throttled four
// times, on the street and on the heaviest minigames (the biggest worlds and the most moving parts).
// Only the mobile Chromium project runs it (playwright.config.ts).
import type { Page } from '@playwright/test';
import { expect, openGame, test } from './support/page';

// Real-time WebGL in software GL: no traces (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

/** Times 300 animation frames after a warm-up and returns the length of each one in ms. */
async function frameTimes(page: Page): Promise<number[]> {
  return page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const times: number[] = [];
        let last = performance.now();
        let seen = 0;
        const tick = (now: number): void => {
          seen++;
          if (seen > 60) times.push(now - last);
          last = now;
          if (times.length < 300) requestAnimationFrame(tick);
          else done(times);
        };
        requestAnimationFrame(tick);
      }),
  );
}

/** How long a fixed piece of script takes, to prove the throttling is in effect. */
const busyMs = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const begin = performance.now();
    let sum = 0;
    for (let i = 0; i < 20_000_000; i++) sum += i % 7;
    return sum < 0 ? -1 : performance.now() - begin;
  });

interface Scene {
  readonly name: string;
  readonly start: () => void;
}

const SCENES: readonly Scene[] = [
  {
    name: 'street',
    start: () => {
      window.__tabbylane?.startStreet({ seed: 1, at: 'lobby-door', live: true });
    },
  },
  {
    name: 'box-trip',
    start: () => {
      window.__tabbylane?.startMinigame({
        id: 'box-trip',
        difficulty: 'normal',
        seed: 2,
        live: true,
      });
    },
  },
  {
    name: 'hoist',
    start: () => {
      window.__tabbylane?.startMinigame({ id: 'hoist', difficulty: 'normal', seed: 2, live: true });
    },
  },
  {
    name: 'rising-water',
    start: () => {
      window.__tabbylane?.startMinigame({
        id: 'rising-water',
        difficulty: 'normal',
        seed: 2,
        live: true,
      });
    },
  },
  {
    name: 'vet-escape',
    start: () => {
      window.__tabbylane?.startMinigame({
        id: 'vet-escape',
        difficulty: 'normal',
        seed: 2,
        live: true,
      });
    },
  },
];

test('keeps 60 fps on mobile emulation', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await openGame(page);
  const cdp = await page.context().newCDPSession(page);
  const free = await busyMs(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // The throttling really slows the page down (about four times; at least twice, to be robust).
  expect(await busyMs(page)).toBeGreaterThan(free * 2);
  const rows: string[] = [];
  try {
    for (const scene of SCENES) {
      await page.evaluate(scene.start);
      const frames = await frameTimes(page);
      const sorted = [...frames].sort((a, b) => a - b);
      const median = sorted[150] ?? NaN;
      const p95 = sorted[285] ?? NaN;
      const fps = 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length);
      rows.push(
        `${scene.name}: ${fps.toFixed(1)} fps, median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`,
      );
      testInfo.annotations.push({ type: scene.name, description: fps.toFixed(1) });
      // 60 fps is 16.7 ms a frame: the median must not be longer than one refresh plus jitter, and
      // the mean rate must stay close to it.
      expect.soft(median, `${scene.name} median frame`).toBeLessThan(20);
      expect.soft(fps, `${scene.name} mean rate`).toBeGreaterThan(50);
    }
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`[${testInfo.project.name}, CPU x4]\n  ${rows.join('\n  ')}`);
  }
});
