import { defineConfig } from '@octohash/eslint-config'

export default defineConfig({
  ignores: ['public/catalogs/catalog.json'],
  rules: {
    'vue/component-name-in-template-casing': ['error', 'PascalCase'],
  },
})
