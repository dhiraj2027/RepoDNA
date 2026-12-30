import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  root: 'client',
  plugins: [react(), tailwind()],
  server: { host: '127.0.0.1', strictPort: true, proxy: { '/api': 'http://127.0.0.1:4310' } },
  build: { reportCompressedSize: false },
})
