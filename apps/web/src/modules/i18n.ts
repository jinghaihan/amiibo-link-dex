import { messages, preferredLocale } from '@amiibo-link/data'
import { createI18n } from 'vue-i18n'

const stored = localStorage.getItem('dex.locale')

export const i18n = createI18n({
  legacy: false,
  locale: preferredLocale(stored, navigator.languages.length ? navigator.languages : [navigator.language]),
  fallbackLocale: 'en',
  messages,
})
