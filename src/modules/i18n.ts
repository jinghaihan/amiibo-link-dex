import { createI18n } from 'vue-i18n'
import { preferredLocale } from '../locales/languages'
import { messages } from '../locales/messages'

const stored = localStorage.getItem('dex.locale')

export const i18n = createI18n({
  legacy: false,
  locale: preferredLocale(stored, navigator.languages.length ? navigator.languages : [navigator.language]),
  fallbackLocale: 'en',
  messages,
})
