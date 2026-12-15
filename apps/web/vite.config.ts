import { cpSync } from 'node:fs'
import { defineConfig } from '@octohash/vite-config'

// Serve the shared catalog at its existing public URLs in dev and production.
cpSync(new URL('../../packages/data/catalogs/', import.meta.url), new URL('./public/catalogs/', import.meta.url), { recursive: true })

export default defineConfig({
  vite: { base: './', build: { target: 'es2022', outDir: '../../dist', emptyOutDir: true } },
  vue: { i18n: false, pages: false },
})
