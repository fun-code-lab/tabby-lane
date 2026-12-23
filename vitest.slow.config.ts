import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['{src,tests,scripts}/**/*.slow.test.ts'],
    // The longest ladder (vet-escape) passed 120 s on a CI runner.
    testTimeout: 300_000,
  },
});
