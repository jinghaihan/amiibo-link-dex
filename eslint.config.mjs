import { defineConfig } from '@octohash/eslint-config'

export default defineConfig({
  vue: true,
  ignores: ['packages/data/catalogs/catalog.json'],
  rules: {
    'vue/component-name-in-template-casing': ['error', 'PascalCase'],
  },
}, {
  // Submodule consumers have their own workspace catalogs.
  files: ['packages/*/package.json'],
  rules: { 'pnpm/json-enforce-catalog': 'off' },
})
