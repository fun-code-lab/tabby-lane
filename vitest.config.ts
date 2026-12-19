import { defineConfig } from 'vitest/config';

// Wall-clock budgets (NFR-3) are measured on uninstrumented code: V8 coverage slows the
// simulation many times over. `npm test` runs them; coverage runs leave them out (DECISIONS #31).
const coverageRun = process.argv.some((arg) => arg.startsWith('--coverage'));
const TIMING_TESTS = ['tests/performance.int.test.ts'];

export default defineConfig({
  test: {
    environment: 'node',
    // Instrumented code with every core busy runs the simulation tests several times slower than
    // alone, past the 5 s default that guards against hangs (DECISIONS #43).
    ...(coverageRun ? { testTimeout: 30_000 } : {}),
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['{src,tests,scripts}/**/*.test.ts'],
          exclude: ['**/*.slow.test.ts', '**/node_modules/**', ...TIMING_TESTS],
        },
      },
      // A budget timed while the other files keep every core busy measures the load, not the
      // code: the timing files start once the group before them has finished (DECISIONS #47).
      ...(coverageRun
        ? []
        : [
            {
              extends: true as const,
              test: { name: 'timing', include: TIMING_TESTS, sequence: { groupOrder: 1 } },
            },
          ]),
    ],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts', 'src/art/format/**/*.ts'],
      exclude: ['**/*.test.ts'],
      // Missing folders must not fail the run (they appear in later subtasks).
      allowExternal: false,
      thresholds: { lines: 90 },
    },
  },
});
