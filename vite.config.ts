import { defineConfig } from 'vite'

export default defineConfig({
  base: '/render-lab/',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
})
