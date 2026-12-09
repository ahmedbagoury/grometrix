import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// GitHub Pages serves the app from /<repo>/. Set VITE_BASE_PATH to override
// (for example '/' when hosting on a custom domain or a root Pages site).
const base = process.env.VITE_BASE_PATH ?? '/grometrix/'

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
})
