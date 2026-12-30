import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5174', channel: process.env.BROWSER_CHANNEL || undefined },
  webServer: {
    command: 'node scripts/browser-server.js',
    url: 'http://127.0.0.1:5174/api/v1/health',
    env: { REPODNA_E2E: '1', DATABASE_URL: '', GEMINI_API_KEY: '', GEMINI_MODEL: '' },
    timeout: 90000,
  },
})
