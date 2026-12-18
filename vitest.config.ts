import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['{src,tests,scripts}/**/*.test.ts'],
    exclude: ['**/*.slow.test.ts', '**/node_modules/**'],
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
