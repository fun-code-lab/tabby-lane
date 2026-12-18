import { expect, test as base, type Page } from '@playwright/test';

declare global {
  interface Window {
    __cspViolations?: string[];
  }
}

export interface Watch {
  /** Every URL the page requested, in order. */
  requests: string[];
  /** Everything that must fail the test: CSP violations, page errors, console errors, foreign origins. */
  problems: string[];
}

/**
 * `test` with a `watch` fixture, always active: the test fails on CSP violations, uncaught page
 * errors, console errors and any request to another origin (NFR-4).
 */
export const test = base.extend<{ watch: Watch }>({
  watch: [
    async ({ page, baseURL }, use) => {
      const watch: Watch = { requests: [], problems: [] };
      const origin = new URL(baseURL ?? 'http://127.0.0.1').origin;

      await page.addInitScript(() => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (event) => {
          window.__cspViolations?.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
      });
      page.on('request', (request) => {
        const url = request.url();
        watch.requests.push(url);
        if (/^(data|blob):/.test(url)) return;
        if (new URL(url).origin !== origin)
          watch.problems.push(`request to another origin: ${url}`);
      });
      page.on('pageerror', (error) => {
        watch.problems.push(`page error: ${error.message}`);
      });
      page.on('console', (message) => {
        if (message.type() === 'error') watch.problems.push(`console error: ${message.text()}`);
      });

      await use(watch);

      const violations = await page.evaluate(() => window.__cspViolations ?? []).catch(() => []);
      for (const violation of violations) watch.problems.push(`CSP violation: ${violation}`);
      expect(watch.problems, 'page problems').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens the game and waits until the e2e hook says it is ready and the canvas exists. */
export async function openGame(page: Page): Promise<void> {
  await page.goto('./');
  await page.waitForFunction(() => window.__tabbylane?.ready === true);
  await page.locator('#app canvas').waitFor();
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
}
