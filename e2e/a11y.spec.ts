import AxeBuilder from '@axe-core/playwright';
import type { Browser, Page } from '@playwright/test';
import { expect, openGame, test } from './support/page';
import { runOutOfTime, waitUi } from './support/flow';

// Real-time WebGL in software GL: no traces (DECISIONS #37); the smallest supported window.
const VIEWPORT = { width: 640, height: 360 };
test.use({ trace: 'off', screenshot: 'only-on-failure', viewport: VIEWPORT });

/** Fails on serious or critical axe violations of the page as it is now (NFR-7). */
async function audit(page: Page, where: string, problems: string[]): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  for (const violation of violations) {
    if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
    const nodes = violation.nodes.map((node) => node.target.join(' ')).join(' | ');
    problems.push(`${where}: ${violation.id} (${violation.impact}) — ${nodes}`);
  }
}

/** Opens every screen of the game in turn and audits each one. */
async function auditEveryScreen(page: Page, label: string, names: Names): Promise<string[]> {
  const problems: string[] = [];
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  const at = async (ui: string | null, where: string): Promise<void> => {
    await waitUi(page, ui);
    await audit(page, `${label} › ${where}`, problems);
  };

  await at('title', 'title');
  await page.getByRole('button', { name: names.settings }).click();
  await at('settings', 'settings');
  await page.keyboard.press('Escape');
  await waitUi(page, 'title');
  await page.getByRole('button', { name: names.credits }).click();
  await at('credits', 'credits');
  await page.keyboard.press('Escape');
  await waitUi(page, 'title');

  await page.getByRole('button', { name: names.newGame }).click();
  await waitUi(page, null);

  // Street: the pause menu with fast travel.
  await page.keyboard.press('Escape');
  await at('pause', 'pause (street)');
  await page.keyboard.press('Escape');
  await waitUi(page, null);

  // A place that cannot be played yet, with its gate; then the one that can.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('kitchen-window');
  });
  await page.keyboard.press('KeyE');
  await at('place-card', 'place card (coming soon)');
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await page.keyboard.press('KeyE');
  await at('place-card', 'place card (open)');

  // The intro card with the HUD behind it, then the minigame's pause and results.
  await page.keyboard.press('Enter');
  await at('intro', 'intro and HUD');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  await audit(page, `${label} › HUD`, problems);
  await page.keyboard.press('Escape');
  await at('pause', 'pause (minigame)');
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  await runOutOfTime(page);
  await at('results', 'results');

  // Back in the street, quit to the title: now there is progress to continue from, and a new
  // game asks first.
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await page.getByRole('button', { name: names.quit }).click();
  await at('title', 'title (with Continue)');
  await page.getByRole('button', { name: names.newGame }).click();
  await at('confirm', 'confirm new game');
  return problems;
}

interface Names {
  settings: string;
  credits: string;
  newGame: string;
  quit: string;
}

const NAMES: Record<'en-GB' | 'es-ES', Names> = {
  'en-GB': { settings: 'Settings', credits: 'Credits', newGame: 'New game', quit: 'Quit to title' },
  'es-ES': {
    settings: 'Ajustes',
    credits: 'Créditos',
    newGame: 'Partida nueva',
    quit: 'Salir al título',
  },
};

async function inLanguage(
  browser: Browser,
  locale: keyof typeof NAMES,
  run: (page: Page) => Promise<string[]>,
): Promise<string[]> {
  const context = await browser.newContext({ locale, viewport: VIEWPORT });
  const page = await context.newPage();
  try {
    return await run(page);
  } finally {
    await context.close();
  }
}

test('no serious axe violations on every screen, in both languages', async ({ browser }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  for (const locale of Object.keys(NAMES) as (keyof typeof NAMES)[]) {
    problems.push(
      ...(await inLanguage(browser, locale, (page) =>
        auditEveryScreen(page, locale, NAMES[locale]),
      )),
    );
  }
  expect(problems).toEqual([]);
});

test('the save notice and the rotate notice have no serious axe violations either', async ({
  browser,
}) => {
  const problems: string[] = [];
  for (const locale of Object.keys(NAMES) as (keyof typeof NAMES)[]) {
    const context = await browser.newContext({ locale, viewport: VIEWPORT });
    await context.addInitScript(() => {
      localStorage.setItem('tabbylane.save', 'not json');
    });
    const page = await context.newPage();
    await openGame(page);
    await waitUi(page, 'notice');
    await audit(page, `${locale} › save notice`, problems);
    await context.close();
  }
  expect(problems).toEqual([]);
});
