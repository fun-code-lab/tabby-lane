import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['{src,tests,scripts}/**/*.slow.test.ts'],
    testTimeout: 120_000,
  },
});
