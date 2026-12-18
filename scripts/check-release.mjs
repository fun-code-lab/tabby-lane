// Release checks (SPEC NFR-3, NFR-8, NFR-9; PLAN P0.S3).
// Plain Node, no dependencies. The check functions are pure so that the unit tests
// can feed them in-memory files; the CLI at the bottom reads `dist/` and `node_modules/`.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { gzipSync } from 'node:zlib';
import { join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** NFR-3: initial JavaScript ≤ 650 KB gzip. */
export const BUDGET_GZIP_BYTES = 650 * 1024;

/** NFR-9: licences allowed for runtime dependencies. */
export const ALLOWED_LICENCES = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
];

/** Strings that must never reach a production bundle (E2E hook, art preview). */
export const FORBIDDEN_STRINGS = ['__tabbylane'];
export const FORBIDDEN_FILES = ['art.html', 'touch.html'];

const IMAGE_OR_AUDIO =
  /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg|mp3|ogg|oga|wav|m4a|aac|flac|opus|webm)$/i;
/** The only binary file a build may ship: an optional generated favicon at the root. */
const ALLOWED_BINARY = /^favicon\.[a-z0-9]+$/i;

/**
 * @param {Uint8Array} bytes
 * @returns {number} gzip size in bytes
 */
export function gzipSize(bytes) {
  return gzipSync(bytes, { level: 9 }).length;
}

/**
 * Script files loaded before the game starts: `<script src>` and `modulepreload` links in index.html.
 * @param {string} indexHtml
 * @returns {string[]} paths relative to dist/, without leading `./` or `/`
 */
export function initialScriptPaths(indexHtml) {
  const paths = [];
  for (const [tag] of indexHtml.matchAll(/<(script|link)\b[^>]*>/gi)) {
    const isScript = /^<script\b/i.test(tag);
    const isPreload = /^<link\b/i.test(tag) && /rel\s*=\s*["']?modulepreload/i.test(tag);
    if (!isScript && !isPreload) continue;
    const attr = /\b(?:src|href)\s*=\s*["']([^"']+)["']/i.exec(tag);
    if (!attr?.[1]) continue;
    const path = normalisePath(attr[1]);
    if (path.endsWith('.js')) paths.push(path);
  }
  return [...new Set(paths)];
}

/**
 * Sums the gzip size of the initial JavaScript and compares it with the budget.
 * @param {Map<string, Uint8Array>} files dist-relative path → bytes; must contain `index.html`
 * @param {number} [budget]
 * @returns {string[]} errors
 */
export function checkBundleBudget(files, budget = BUDGET_GZIP_BYTES) {
  const index = files.get('index.html');
  if (!index) return ['dist/index.html is missing'];
  const html = Buffer.from(index).toString('utf8');
  let total = 0;
  for (const path of initialScriptPaths(html)) {
    const bytes = files.get(path);
    if (!bytes) return [`initial script ${path} is referenced by index.html but missing`];
    total += gzipSize(bytes);
  }
  if (total > budget) {
    return [`initial JavaScript is ${total} bytes gzip, over the budget of ${budget} (NFR-3)`];
  }
  return [];
}

/**
 * The E2E hook and the art preview must not be in the production build.
 * @param {Map<string, Uint8Array>} files
 * @returns {string[]} errors
 */
export function checkForbiddenContent(files) {
  const errors = [];
  for (const [path, bytes] of files) {
    if (FORBIDDEN_FILES.includes(posix.basename(path))) {
      errors.push(`${path} must not be in the production build`);
      continue;
    }
    const text = Buffer.from(bytes).toString('latin1');
    for (const needle of FORBIDDEN_STRINGS) {
      if (text.includes(needle)) errors.push(`${path} contains "${needle}"`);
    }
  }
  return errors;
}

/**
 * The build ships no image or audio files, except an optional generated favicon.
 * @param {Map<string, Uint8Array>} files
 * @returns {string[]} errors
 */
export function checkBinaryAssets(files) {
  const errors = [];
  for (const path of files.keys()) {
    if (!IMAGE_OR_AUDIO.test(path)) continue;
    if (!path.includes('/') && ALLOWED_BINARY.test(path)) continue;
    errors.push(
      `${path} is an image or audio file; art and music must be produced by the build from repository sources`,
    );
  }
  return errors;
}

/**
 * Whether one SPDX licence expression is acceptable: `A OR B` needs one allowed part,
 * `A AND B` needs all of them.
 * @param {string | undefined} expression
 * @returns {boolean}
 */
export function licenceAllowed(expression) {
  const cleaned = (expression ?? '').replace(/[()]/g, '').trim();
  if (cleaned === '') return false;
  const allowed = (id) => ALLOWED_LICENCES.includes(id.trim());
  if (/\sOR\s/.test(cleaned)) return cleaned.split(/\sOR\s/).some(allowed);
  return cleaned.split(/\sAND\s/).every(allowed);
}

/**
 * @param {{ name: string, license: string | undefined }[]} dependencies
 * @returns {string[]} errors
 */
export function checkLicences(dependencies) {
  const errors = [];
  for (const dep of dependencies) {
    if (dep.license === undefined) {
      errors.push(`runtime dependency ${dep.name} has no licence (is it installed?)`);
    } else if (!licenceAllowed(dep.license)) {
      errors.push(
        `runtime dependency ${dep.name} is licensed ${dep.license}, not allowed by NFR-9`,
      );
    }
  }
  return errors;
}

/**
 * Reads the licence of every production dependency from `node_modules`.
 * @param {string} root project root
 * @returns {{ name: string, license: string | undefined }[]}
 */
export function readProductionLicences(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const names = Object.keys(pkg.dependencies ?? {});
  return names.map((name) => {
    const manifest = join(root, 'node_modules', ...name.split('/'), 'package.json');
    if (!existsSync(manifest)) return { name, license: undefined };
    const info = JSON.parse(readFileSync(manifest, 'utf8'));
    return { name, license: typeof info.license === 'string' ? info.license : undefined };
  });
}

/**
 * Runs every check against a project root.
 * @param {string} root project root
 * @returns {string[]} errors; empty when the release is clean
 */
export function runReleaseChecks(root) {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) return ['dist/ is missing; run npm run build first'];
  const files = readDist(dist);
  return [
    ...checkBundleBudget(files),
    ...checkForbiddenContent(files),
    ...checkBinaryAssets(files),
    ...checkLicences(readProductionLicences(root)),
  ];
}

/** @param {string} path */
function normalisePath(path) {
  return path.replace(/^\.?\/+/, '');
}

/**
 * @param {string} dir
 * @returns {Map<string, Uint8Array>} keys use `/` separators, relative to dir
 */
function readDist(dir) {
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  /** @param {string} current */
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const key = relative(dir, full).split(sep).join('/');
        files.set(key, readFileSync(full));
      }
    }
  };
  walk(dir);
  return files;
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(import.meta.dirname, '..');
  const errors = runReleaseChecks(root);
  if (errors.length === 0) {
    console.log('check:release passed');
  } else {
    for (const error of errors) console.error(`check:release: ${error}`);
    process.exitCode = 1;
  }
}
