// The traceability table of SPEC §8 must point at real tests (P5.S5): a renamed or deleted test
// file would otherwise leave a requirement that looks covered and is not.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const ROOT_PREFIXES = ['e2e/', 'tests/', 'scripts/'];

/** The test paths named in the table, with the requirement of their row. */
function tablePaths(): { requirement: string; path: string }[] {
  const spec = readFileSync(join(ROOT, 'docs/specs/SPEC.md'), 'utf8');
  const start = spec.indexOf('### Traceability');
  expect(start).toBeGreaterThan(-1);
  const rows: { requirement: string; path: string }[] = [];
  for (const line of spec.slice(start).split(/\r?\n/)) {
    const match = /^\|\s*((?:FR|NFR)-\d+)\s*\|(.*)\|\s*$/.exec(line);
    if (!match) continue;
    for (const path of (match[2] ?? '').matchAll(/`([^`]+)`/g)) {
      rows.push({ requirement: match[1] ?? '', path: path[1] ?? '' });
    }
  }
  return rows;
}

/** Every file under `dir` (relative paths with `/`), skipping dependencies and build output. */
function walk(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(dir, base))) {
    if (['node_modules', 'dist', 'dist-e2e', 'coverage', 'test-results', '.git'].includes(name))
      continue;
    const rel = base === '' ? name : `${base}/${name}`;
    if (statSync(join(dir, rel)).isDirectory()) out.push(...walk(dir, rel));
    else out.push(rel);
  }
  return out;
}

/** A path pattern where `*` matches any characters but `/`. */
function toRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*');
  return new RegExp(`^${escaped}$`);
}

const FILES = walk(ROOT).filter((file) => /^(src|e2e|tests|scripts)\//.test(file));
const FILES_AT_ROOT = readdirSync(ROOT);
const HAS_TEST = /\b(?:it|test)(?:\.\w+)?\s*\(/;

describe('docs', () => {
  it('every file in the traceability table exists and contains a test', () => {
    const rows = tablePaths();
    // Every requirement has a row, and the table is not read as empty.
    expect(rows.length).toBeGreaterThan(40);
    expect(new Set(rows.map((r) => r.requirement)).size).toBeGreaterThanOrEqual(39);

    const problems: string[] = [];
    for (const { requirement, path } of rows) {
      // A row may name a configuration file (NFR-10: the coverage thresholds): it must exist at the
      // root and is not a test file.
      if (!/\.(?:test|spec)\.ts$/.test(path)) {
        if (!FILES_AT_ROOT.includes(path)) problems.push(`${requirement}: ${path} does not exist`);
        continue;
      }
      const full = ROOT_PREFIXES.some((prefix) => path.startsWith(prefix)) ? path : `src/${path}`;
      const matches = FILES.filter((file) => toRegExp(full).test(file));
      if (matches.length === 0) {
        problems.push(`${requirement}: no file matches ${full}`);
        continue;
      }
      for (const file of matches) {
        if (!HAS_TEST.test(readFileSync(join(ROOT, file), 'utf8')))
          problems.push(`${requirement}: ${file} contains no test`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the pattern matcher keeps `*` inside one folder', () => {
    expect(toRegExp('src/a/*/*.test.ts').test('src/a/b/c.test.ts')).toBe(true);
    expect(toRegExp('src/a/*/*.test.ts').test('src/a/b/c/d.test.ts')).toBe(false);
    expect(toRegExp('src/a.test.ts').test('src/aXtest.ts')).toBe(false);
  });
});
