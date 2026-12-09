import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    include: ['tests/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/services/**'],
    },
  },
});
