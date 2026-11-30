import { createI18n } from 'vue-i18n'
import { messages } from '../locales/messages'

const stored = localStorage.getItem('dex.locale')
const preferred = navigator.language.toLowerCase().startsWith('zh') ? 'zh-Hans' : 'en'

export const i18n = createI18n({
  legacy: false,
  locale: stored === 'en' || stored === 'zh-Hans' ? stored : preferred,
  fallbackLocale: 'en',
  messages,
})
