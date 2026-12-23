import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Có test khởi động tiến trình server và Chromium thật.
    testTimeout: 30_000,
  },
})
