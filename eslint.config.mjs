import { defineConfig } from '@octohash/eslint-config'

export default defineConfig({
  unocss: true,
  formatters: true,
  rules: {
    'vue/component-name-in-template-casing': ['error', 'PascalCase'],
  },
})
