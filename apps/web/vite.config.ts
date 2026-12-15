import { defineConfig } from '@octohash/vite-config'

export default defineConfig({
  vite: { base: './', build: { target: 'es2022', outDir: '../../dist', emptyOutDir: true } },
  vue: { i18n: false, pages: false },
})
