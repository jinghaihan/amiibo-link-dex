import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const retailKeyHex = readFileSync(new URL('./apps/web/public/key_retail.bin', import.meta.url)).toString('hex')

export default defineConfig({
  define: { __KEY_RETAIL_HEX__: JSON.stringify(retailKeyHex) },
  test: { include: ['{apps,packages}/*/test/**/*.test.ts'] },
})
