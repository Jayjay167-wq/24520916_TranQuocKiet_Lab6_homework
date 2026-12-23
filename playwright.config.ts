import { defineConfig, devices } from '@playwright/test'

const PORT = 5173

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // CI không có apps/web/.env.local: trang vẫn phải render (không throw ở module level).
  webServer: {
    command: `npm run dev -w apps/web -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Test optimistic update chặn các request tới địa chỉ này bằng page.route, không cần API chạy thật.
    // DSN rỗng ghi đè .env.local: lỗi cố ý trong e2e không được bắn vào project Sentry thật.
    env: { VITE_API_URL: 'http://localhost:5000', VITE_SENTRY_DSN: '' },
  },
})
