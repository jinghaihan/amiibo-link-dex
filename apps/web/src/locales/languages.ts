export const languages = {
  'en': 'English',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
  'ja': '日本語',
  'ko': '한국어',
}

export type Locale = keyof typeof languages

export function preferredLocale(stored: string | null, preferences: readonly string[]): Locale {
  if (stored && Object.hasOwn(languages, stored))
    return stored as Locale
  for (const value of preferences) {
    const [language, ...subtags] = value.toLowerCase().split('-')
    if (language === 'zh') {
      if (subtags.includes('hans'))
        return 'zh-Hans'
      return subtags.some(tag => ['hant', 'tw', 'hk', 'mo'].includes(tag)) ? 'zh-Hant' : 'zh-Hans'
    }
    if (language === 'en' || language === 'ja' || language === 'ko')
      return language
  }
  return 'en'
}
