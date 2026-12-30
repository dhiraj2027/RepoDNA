import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', channel: process.env.BROWSER_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173/api/v1/health',
    env: { DATABASE_URL: '', GEMINI_API_KEY: '', GEMINI_MODEL: '' },
    timeout: 90000,
  },
})
