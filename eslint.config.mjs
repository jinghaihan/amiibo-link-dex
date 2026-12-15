import { defineConfig } from '@octohash/eslint-config'

export default defineConfig({
  vue: true,
  ignores: ['packages/data/catalogs/catalog.json'],
  rules: {
    'vue/component-name-in-template-casing': ['error', 'PascalCase'],
  },
})
