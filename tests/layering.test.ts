import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { layeringConfigs } from '../eslint.layering.js';

// Same layering blocks as `npm run lint`, but without type information so that
// in-memory snippets can be linted as if they lived at a given path.
const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.ts'],
      languageOptions: { parser: tseslint.parser },
    },
    ...layeringConfigs,
  ],
});

async function lint(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => `${m.ruleId ?? 'parse'}: ${m.message}`);
}

const PURE_FILES = ['src/core/x.ts', 'src/art/format/x.ts'];

describe('layering', () => {
  it('rejects forbidden imports and globals in core and art', async () => {
    const snippets = [
      "import 'phaser';",
      'export const a = Math.random();',
      'export const a = Date.now();',
      'export const a = Math.sin(1);',
      'export const a = performance.now();',
      'export const a = document.title;',
      'setTimeout(() => undefined, 1);',
    ];
    for (const file of PURE_FILES) {
      for (const code of snippets) {
        const messages = await lint(code, file);
        expect(messages.length, `${file}: ${code}`).toBeGreaterThan(0);
      }
    }
  });

  it('rejects upward and sideways imports', async () => {
    expect(await lint("import '../render/x';", 'src/core/x.ts')).not.toEqual([]);
    expect(await lint("import '../../core/x';", 'src/art/format/x.ts')).not.toEqual([]);
    expect(await lint("import '../other/world';", 'src/core/minigames/a/step.ts')).not.toEqual([]);
    expect(await lint("import '../other';", 'src/core/minigames/a/step.ts')).not.toEqual([]);
    expect(
      await lint("import '../../minigames/other/world';", 'src/core/minigames/a/step.ts'),
    ).not.toEqual([]);
    expect(await lint("import '../../../art/x';", 'src/core/minigames/a/step.ts')).not.toEqual([]);
    expect(await lint("import '../../ui/x';", 'src/render/views/a.ts')).not.toEqual([]);
    expect(await lint('localStorage.getItem("k");', 'src/ui/x.ts')).not.toEqual([]);
    expect(await lint('localStorage.getItem("k");', 'src/platform/storage.ts')).toEqual([]);
  });

  it('accepts clean core code', async () => {
    const code = [
      "import { clamp } from './clamp';",
      'export function step(x: number): number {',
      '  return clamp(Math.sqrt(Math.abs(x)) + Math.floor(x), 0, 1);',
      '}',
      '',
    ].join('\n');
    for (const file of PURE_FILES) {
      expect(await lint(code, file)).toEqual([]);
    }
  });

  it('lets a minigame import core and its own files', async () => {
    const code = [
      "import { createRng } from '../../math/rng';",
      "import { WORLD } from './world';",
      'export const a = createRng(WORLD).next();',
      '',
    ].join('\n');
    expect(await lint(code, 'src/core/minigames/a/step.ts')).toEqual([]);
  });
});
