import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
const test = process.env.REPODNA_E2E === '1'
export default defineConfig({
  root: 'client',
  cacheDir: test ? '../node_modules/.vite-review' : undefined,
  plugins: [react(), tailwind()],
  server: {
    fs: {
      allow: ['client', 'shared', 'node_modules'],
      deny: [
        '.env',
        '.env.*',
        '**/.git/**',
        '**/.local/**',
        '**/.runtime/**',
        '**/*.pem',
        '**/*.crt',
      ],
    },
    host: '127.0.0.1',
    port: test ? 5174 : 5173,
    strictPort: true,
    proxy: { '/api': test ? 'http://127.0.0.1:4311' : 'http://127.0.0.1:4310' },
  },
  build: { reportCompressedSize: false },
})
