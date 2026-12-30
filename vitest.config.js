import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['server/tests/**/*.test.js'],
    coverage: { include: ['server/src/**/*.js', 'shared/**/*.js'] },
  },
})
