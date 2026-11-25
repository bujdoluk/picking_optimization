import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    env: { NODE_ENV: 'test' },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // server.ts only wires process concerns (listen, signals) and is exercised via Docker.
      exclude: ['src/**/*.test.ts', 'src/server.ts'],
      reporter: ['text', 'html', 'lcov'],
    },
  },
});
