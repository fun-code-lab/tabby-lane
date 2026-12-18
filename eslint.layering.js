// Layering and determinism rules (SPEC §6.2, NFR-1, NFR-2). Shared by eslint.config.js and
// tests/layering.test.ts, so the test checks exactly what `npm run lint` enforces.

const BANNED_MATH = [
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'exp',
  'log',
  'pow',
  'random',
];

const BROWSER_GLOBALS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'requestAnimationFrame',
  'fetch',
  'AudioContext',
].map((name) => ({ name, message: 'Not allowed in pure code (NFR-2).' }));

const NONDETERMINISTIC_GLOBALS = [
  ['Date', 'Use the fixed-step clock, not Date (NFR-1).'],
  ['performance', 'Use the fixed-step clock, not performance (NFR-1).'],
  ['setTimeout', 'No timers in pure code (NFR-1).'],
  ['setInterval', 'No timers in pure code (NFR-1).'],
  ['setImmediate', 'No timers in pure code (NFR-1).'],
  ['queueMicrotask', 'No timers in pure code (NFR-1).'],
].map(([name, message]) => ({ name, message }));

const PURE_PROPERTIES = BANNED_MATH.map((property) => ({
  object: 'Math',
  property,
  message: `Math.${property} is not allowed in pure code (NFR-1). Use a table of constants and the seeded rng.`,
}));

const ENGINE = ['phaser', 'phaser/*', 'zzfx'];
const LAYERS = (...names) => names.map((n) => `**/${n}`).flatMap((p) => [p, `${p}/**`]);

const restrict = (patterns, message) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: [{ group: patterns, message }],
    },
  ],
});

const pure = {
  'no-restricted-globals': ['error', ...NONDETERMINISTIC_GLOBALS, ...BROWSER_GLOBALS],
  'no-restricted-properties': ['error', ...PURE_PROPERTIES],
};

/** Flat-config blocks. `files` globs are relative to the repository root. */
export const layeringConfigs = [
  {
    // core imports only core.
    files: ['src/core/**/*.ts'],
    rules: {
      ...pure,
      ...restrict(
        [
          ...ENGINE,
          ...LAYERS('art', 'render', 'audio', 'ui', 'input', 'platform', 'i18n', 'app', 'preview'),
        ],
        'src/core imports only src/core (SPEC §6.2).',
      ),
    },
  },
  {
    // one minigame never imports another one. `../<name>` (a sibling minigame) is banned by a
    // regex: the gitignore-style pattern `../*` also matched `../../math/rng`, so no minigame
    // could import core at all (DECISIONS #36).
    files: ['src/core/minigames/*/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                ...ENGINE,
                ...LAYERS(
                  'art',
                  'render',
                  'audio',
                  'ui',
                  'input',
                  'platform',
                  'i18n',
                  'app',
                  'preview',
                ),
                '**/minigames/**',
              ],
              message: 'A minigame imports core, never another minigame (SPEC §6.2).',
            },
            {
              regex: '^\\.\\./(?!\\.\\.(?:/|$))',
              message: 'A minigame imports core, never another minigame (SPEC §6.2).',
            },
          ],
        },
      ],
    },
  },
  {
    // art is pure; art/format imports nothing outside itself.
    files: ['src/art/**/*.ts'],
    rules: {
      ...pure,
      ...restrict(
        [
          ...ENGINE,
          ...LAYERS('core', 'render', 'audio', 'ui', 'input', 'platform', 'i18n', 'app', 'preview'),
        ],
        'src/art is pure data and imports no other layer (SPEC §6.2).',
      ),
    },
  },
  {
    files: ['src/art/format/**/*.ts'],
    rules: {
      ...restrict(
        [
          ...ENGINE,
          ...LAYERS('core', 'render', 'audio', 'ui', 'input', 'platform', 'i18n', 'app', 'preview'),
          // The art content folders, anchored to art/ so that format/tiles.ts is not caught.
          ...['sprites', 'tiles', 'rigs'].flatMap((n) => [`**/art/${n}`, `**/art/${n}/**`]),
          '../*',
        ],
        'src/art/format imports nothing outside itself (SPEC §6.2).',
      ),
    },
  },
  {
    files: ['src/art/sprites/**/*.ts', 'src/art/tiles/**/*.ts', 'src/art/rigs/**/*.ts'],
    rules: {
      ...restrict(
        [
          ...ENGINE,
          ...LAYERS('core', 'render', 'audio', 'ui', 'input', 'platform', 'i18n', 'app', 'preview'),
        ],
        'Art content imports only art/format (SPEC §6.2).',
      ),
    },
  },
  {
    // Nothing imports render, audio or ui except app and preview.
    files: ['src/input/**/*.ts', 'src/platform/**/*.ts', 'src/i18n/**/*.ts'],
    rules: restrict(
      [...ENGINE, ...LAYERS('render', 'audio', 'ui', 'app', 'preview')],
      'Only src/app and src/preview import render, audio or ui (SPEC §6.2).',
    ),
  },
  {
    files: ['src/render/**/*.ts'],
    rules: restrict(
      LAYERS('audio', 'ui', 'app', 'preview'),
      'render does not import audio, ui or app (SPEC §6.2).',
    ),
  },
  {
    files: ['src/audio/**/*.ts'],
    rules: restrict(
      [
        ...ENGINE.filter((p) => p.startsWith('phaser')),
        ...LAYERS('render', 'ui', 'app', 'preview'),
      ],
      'audio does not import render, ui or app (SPEC §6.2).',
    ),
  },
  {
    files: ['src/ui/**/*.ts'],
    rules: restrict(
      [
        ...ENGINE.filter((p) => p.startsWith('phaser')),
        ...LAYERS('render', 'audio', 'app', 'preview'),
      ],
      'ui does not import render, audio or app (SPEC §6.2).',
    ),
  },
  {
    // Only platform/storage.ts touches localStorage (core and art already ban it above).
    files: ['src/**/*.ts'],
    ignores: ['src/platform/storage.ts', 'src/core/**', 'src/art/**', '**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Only src/platform/storage.ts touches localStorage.' },
        { name: 'sessionStorage', message: 'Only src/platform/storage.ts touches storage.' },
      ],
    },
  },
];
