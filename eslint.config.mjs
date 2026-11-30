import { defineConfig } from '@octohash/eslint-config'

export default defineConfig({
  rules: {
    'vue/component-name-in-template-casing': ['error', 'PascalCase'],
  },
})
