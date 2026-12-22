import type { MinigameId } from '../src/core/framework/minigame';
import type { PlaceId } from '../src/core/street/places';
import { frames, hookState, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

test('walks to the lobby door and enters', async ({ page }, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1 });
  });
  await page.locator('#app canvas').waitFor();

  const start = await page.evaluate(() => window.__tabbylane?.state());
  expect(start).toMatchObject({ screen: 'street', street: { catX: 48, entered: [] } });
  expect(start?.street?.nearPlace).toBeNull();
  await page.screenshot({ path: testInfo.outputPath('street-start.png') });

  // Pressing action in the open does nothing.
  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.street?.entered).toEqual([]);

  // Walk right, ten steps at a time, until the street says the cat is at the door (each call
  // draws a frame, which is slow in software GL).
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) {
      if (window.__tabbylane?.state().street?.nearPlace === 'lobby-door') break;
      window.__tabbylane?.input({ right: true }, 10);
    }
  });
  const atDoor = await page.evaluate(() => window.__tabbylane?.state());
  expect(atDoor?.street?.nearPlace).toBe('lobby-door');
  await page.screenshot({ path: testInfo.outputPath('street-door.png') });

  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  const entered = await page.evaluate(() => window.__tabbylane?.state());
  expect(entered?.street?.entered).toEqual(['lobby-door']);
  // The hash is the street's own: the same inputs give the same one (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toMatch(/^[0-9a-f]{16}$/);
});

test('the street scrolls to its far end and the cat stays inside it', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 2 });
    window.__tabbylane?.input({ right: true }, 2000);
    window.__tabbylane?.input({ right: true }, 300);
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  // The cat stops against the end of the street (7 screens, 3360 px) and never goes past it.
  expect(state?.street?.catX).toBeGreaterThan(3300);
  expect(state?.street?.catX).toBeLessThanOrEqual(3360);
  // It is night there (the evening falls from x 2200 to x 2900).
  expect(state?.street?.night).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('street-end.png') });
});

test('after a minigame the cat stands in front of its place', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1, at: 'lobby-door' });
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state?.street).toMatchObject({ catX: 144, nearPlace: 'lobby-door' });
});

test('a locked place shows its gate on the card', async ({ page }) => {
  await openGame(page);
  // The kitchen window opens after one cleared minigame. Nothing is cleared in a new game: 0 of 1.
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1, at: 'kitchen-window' });
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  await page.locator('[data-screen="place-card"]').waitFor();
  await expect(page.getByRole('heading', { name: 'Kitchen window' })).toBeVisible();
  await expect(page.locator('.gate')).toHaveText('Clear 1 minigame — 0/1');
  // The kitchen exists, so the place is locked, not "Coming soon".
  await expect(page.locator('.soon')).toHaveCount(0);
  // No Play button for a place that cannot be played; Back has the focus.
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back' })).toBeFocused();
  // The street itself still ran: the card is a screen over it, not a judgement by the street.
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.street?.entered).toEqual([
    'kitchen-window',
  ]);
});

test('clearing minigames opens places by count', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await openGame(page);
  const gates: readonly (readonly [PlaceId, number, string])[] = [
    ['kitchen-window', 1, 'Kitchen window'],
    ['courtyard-gate', 1, 'Courtyard gate'],
    ['manhole', 2, 'Manhole'],
    ['bedroom-window', 2, 'Bedroom window'],
    ['hallway-cat-flap', 3, 'Hallway cat flap'],
  ];
  const minigames: readonly MinigameId[] = ['box-trip', 'kitchen', 'kittens'];

  for (let count = 0; count <= minigames.length; count++) {
    await page.evaluate(
      (ids) => {
        window.__tabbylane?.writeSave(ids);
      },
      minigames.slice(0, count),
    );
    expect(await page.evaluate(() => window.__tabbylane?.state().progress.cleared)).toBe(count);

    for (const [place, need, name] of gates) {
      await page.evaluate((at) => {
        window.__tabbylane?.startStreet({ seed: 1, at });
      }, place);
      await frames(page);
      // The place as it looks at x1, once.
      if (count === 0) await page.screenshot({ path: testInfo.outputPath(`${place}.png`) });
      await page.evaluate(() => {
        window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
      });
      await waitUi(page, 'place-card');
      await expect(page.getByRole('heading', { name })).toBeVisible();
      // Every place has its minigame now; the gate line goes away once the count is reached, and
      // then the place can be played.
      await expect(page.locator('.soon')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(count >= need ? 1 : 0);
      if (count >= need) await expect(page.locator('.gate')).toHaveCount(0);
      else {
        const noun = need === 1 ? 'minigame' : 'minigames';
        await expect(page.locator('.gate')).toHaveText(
          `Clear ${String(need)} ${noun} — ${String(count)}/${String(need)}`,
        );
      }
    }
  }
});

test('every place of the seven screens stands where the street draws it', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await openGame(page);
  const places: readonly PlaceId[] = [
    'lobby-door',
    'kitchen-window',
    'hallway-cat-flap',
    'manhole',
    'courtyard-gate',
    'bedroom-window',
    'library-door',
    'toy-shop-window',
    'living-room-window',
    'car-park-ramp',
    'building-site-fence',
    'street-lamp',
    'vet-clinic-door',
  ];
  let lastX = 0;
  for (const place of places) {
    await page.evaluate((at) => {
      window.__tabbylane?.startStreet({ seed: 1, at });
    }, place);
    await frames(page, 2);
    const street = (await hookState(page)).street;
    expect(street?.nearPlace, place).toBe(place);
    // West to east, as listed.
    expect(street?.catX ?? 0, place).toBeGreaterThan(lastX);
    lastX = street?.catX ?? 0;
    // The place card opens, locked or not: the street never judges (FR-3).
    await page.evaluate(() => {
      window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
    });
    await waitUi(page, 'place-card');
    await page.keyboard.press('Escape');
    await waitUi(page, null);
    // Day at the start, night at the lamp and the vet clinic: the place as it looks at x1.
    if (['library-door', 'street-lamp', 'vet-clinic-door', 'car-park-ramp'].includes(place)) {
      await page.screenshot({ path: testInfo.outputPath(`${place}.png`) });
    }
  }
  expect((await hookState(page)).street?.night).toBe(1);
});

test('fast travel reaches every unlocked place', async ({ page }) => {
  test.setTimeout(180_000);
  await openGame(page);
  const cleared: readonly MinigameId[] = [
    'box-trip',
    'kitchen',
    'kittens',
    'kneading',
    'cap-golf',
    'rising-water',
    'library',
  ];
  await page.evaluate((ids) => {
    window.__tabbylane?.writeSave(ids);
    window.__tabbylane?.gotoPlace('lobby-door');
  }, cleared);
  await frames(page);

  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  const listed = await page
    .locator('[data-role="travel"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-place')));
  // Seven minigames cleared open every gate of the places built so far (the library's and the toy shop's are four,
  // the living-room window's five, the street lamp's three, the car park ramp's six, the building site fence's seven); a
  // place whose minigame does not exist yet ("Coming soon") is not listed.
  expect(listed).toEqual(
    expect.arrayContaining([
      'lobby-door',
      'kitchen-window',
      'manhole',
      'courtyard-gate',
      'bedroom-window',
      'hallway-cat-flap',
      'library-door',
      'toy-shop-window',
      'living-room-window',
      'street-lamp',
      'car-park-ramp',
      'building-site-fence',
    ]),
  );
  // The list is grouped by the part of the street.
  const areas = await page.locator('.menu-area').allTextContents();
  expect(areas.slice(0, 2)).toEqual(['The block', 'Gardens']);

  for (const place of listed) {
    await page.locator(`[data-role="travel"][data-place="${place ?? ''}"]`).click();
    await waitUi(page, null);
    await expect.poll(async () => (await hookState(page)).street?.nearPlace).toBe(place);
    await page.keyboard.press('Escape');
    await waitUi(page, 'pause');
  }
});

test('the evening falls as the cat walks east', async ({ page }, testInfo) => {
  await openGame(page);
  const levels: number[] = [];
  for (const place of [
    'bedroom-window',
    'library-door',
    'living-room-window',
    'street-lamp',
  ] as const) {
    await page.evaluate((at) => {
      window.__tabbylane?.startStreet({ seed: 1, at });
    }, place);
    await frames(page, 2);
    levels.push((await hookState(page)).street?.night ?? -1);
    await page.screenshot({ path: testInfo.outputPath(`evening-${place}.png`) });
  }
  // Day in the first half, night at the lamp, and never darker towards the west.
  expect(levels[0]).toBe(0);
  expect(levels[1]).toBe(0);
  expect(levels[2]).toBeGreaterThan(0);
  expect(levels[3]).toBe(1);
});
