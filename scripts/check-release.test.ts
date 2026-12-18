import { describe, expect, it } from 'vitest';
import {
  BUDGET_GZIP_BYTES,
  checkBinaryAssets,
  checkBundleBudget,
  checkForbiddenContent,
  checkLicences,
  gzipSize,
  initialScriptPaths,
  licenceAllowed,
} from './check-release.mjs';

const encoder = new TextEncoder();

/** Deterministic, hard-to-compress bytes (xorshift) so the gzip size is realistic. */
function noise(length: number, seed = 1): Uint8Array {
  const out = new Uint8Array(length);
  let state = seed;
  for (let i = 0; i < length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    out[i] = state & 0xff;
  }
  return out;
}

const INDEX_HTML = `<!doctype html><html><head>
<link rel="modulepreload" crossorigin href="./assets/vendor.js">
<script type="module" crossorigin src="./assets/index.js"></script>
</head><body></body></html>`;

describe('check-release', () => {
  it('fails when the bundle is over budget', () => {
    const big = noise(BUDGET_GZIP_BYTES + 100_000);
    const files = new Map<string, Uint8Array>([
      ['index.html', encoder.encode(INDEX_HTML)],
      ['assets/index.js', big],
      ['assets/vendor.js', encoder.encode('export const a = 1;')],
    ]);
    const errors = checkBundleBudget(files);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('over the budget');
  });

  it('passes a small bundle and only counts scripts loaded by index.html', () => {
    const files = new Map<string, Uint8Array>([
      ['index.html', encoder.encode(INDEX_HTML)],
      ['assets/index.js', encoder.encode('console.log(1);')],
      ['assets/vendor.js', encoder.encode('export const a = 1;')],
      // Lazy chunk: not referenced by index.html, so it does not count.
      ['assets/lazy.js', noise(BUDGET_GZIP_BYTES * 2)],
    ]);
    expect(checkBundleBudget(files)).toEqual([]);
  });

  it('reports a missing initial script', () => {
    const files = new Map<string, Uint8Array>([['index.html', encoder.encode(INDEX_HTML)]]);
    expect(checkBundleBudget(files)[0]).toContain('missing');
  });

  it('finds initial scripts in index.html', () => {
    expect(initialScriptPaths(INDEX_HTML)).toEqual(['assets/vendor.js', 'assets/index.js']);
    expect(gzipSize(encoder.encode('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))).toBeLessThan(40);
  });

  it('fails when the E2E hook or the art preview is in the bundle', () => {
    const hook = new Map<string, Uint8Array>([
      ['index.html', encoder.encode(INDEX_HTML)],
      ['assets/index.js', encoder.encode('window.__tabbylane = { ready: true };')],
    ]);
    expect(checkForbiddenContent(hook)).toEqual(['assets/index.js contains "__tabbylane"']);

    const preview = new Map<string, Uint8Array>([
      ['index.html', encoder.encode(INDEX_HTML)],
      ['art.html', encoder.encode('<!doctype html>')],
    ]);
    expect(checkForbiddenContent(preview)).toEqual([
      'art.html must not be in the production build',
    ]);

    const clean = new Map<string, Uint8Array>([['index.html', encoder.encode(INDEX_HTML)]]);
    expect(checkForbiddenContent(clean)).toEqual([]);
  });

  it('rejects image and audio files except a root favicon', () => {
    const shipped = new Map<string, Uint8Array>([
      ['favicon.svg', encoder.encode('<svg/>')],
      ['index.html', encoder.encode(INDEX_HTML)],
    ]);
    expect(checkBinaryAssets(shipped)).toEqual([]);

    const extra = new Map<string, Uint8Array>([
      ['assets/cat.png', noise(8)],
      ['assets/theme.ogg', noise(8)],
    ]);
    expect(checkBinaryAssets(extra)).toHaveLength(2);
  });

  it('fails on a licence that is not allowed', () => {
    expect(licenceAllowed('MIT')).toBe(true);
    expect(licenceAllowed('MIT OR Apache-2.0')).toBe(true);
    expect(licenceAllowed('(MIT AND BSD-3-Clause)')).toBe(true);
    expect(licenceAllowed('GPL-3.0')).toBe(false);
    expect(licenceAllowed('MIT AND GPL-3.0')).toBe(false);
    expect(licenceAllowed(undefined)).toBe(false);

    expect(checkLicences([{ name: 'phaser', license: 'MIT' }])).toEqual([]);
    const errors = checkLicences([
      { name: 'phaser', license: 'MIT' },
      { name: 'bad', license: 'GPL-3.0' },
      { name: 'missing', license: undefined },
    ]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('bad is licensed GPL-3.0');
  });
});
