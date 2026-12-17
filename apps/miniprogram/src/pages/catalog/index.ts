import type { Card } from '../../model'
import type { Tap } from '../../ui'
import { gameName } from '@amiibo-link/core'
import { languages } from '@amiibo-link/data'
import { cards, dex } from '../../model'
import { back, locales, openDevices, preferences, updateBar } from '../../ui'

const batch = 32

export function catalog() {
  Page({
    data: {
      ...preferences(),
      game: null as number | null,
      title: '',
      view: 'figures',
      query: '',
      items: [] as Card[],
      total: 0,
      scroll: 0,
      languageNames: Object.values(languages),
      currentLanguage: 0,
    },
    results: [] as Card[],
    queries: { games: '', figures: '' } as Record<string, string>,
    pending: 0,
    onLoad(options) {
      const game = Number(options.game)
      if (Number.isInteger(game) && dex.games[game])
        this.setData({ game })
      this.refresh()
    },
    onShow() {
      const prefs = preferences()
      updateBar(prefs.theme)
      if (prefs.locale !== this.data.locale || prefs.theme !== this.data.theme)
        this.refresh()
    },
    onUnload() {
      clearTimeout(this.pending)
    },
    refresh() {
      clearTimeout(this.pending)
      const prefs = preferences()
      const { game, view, query } = this.data
      this.results = cards(prefs.locale, view, query, game)
      this.setData({
        ...prefs,
        currentLanguage: locales.indexOf(prefs.locale),
        title: game === null ? '' : gameName(dex.games[game], prefs.locale),
        total: this.results.length,
        items: this.results.slice(0, batch),
        scroll: this.data.scroll === 0 ? 1 : 0,
      })
    },
    more() {
      const start = this.data.items.length
      const next = this.results.slice(start, start + batch)
      if (next.length)
        this.setData(Object.fromEntries(next.map((item, i) => [`items[${start + i}]`, item])))
    },
    switchView(e: Tap) {
      const view = e.currentTarget.dataset.view
      if (view === this.data.view)
        return
      this.queries[this.data.view] = this.data.query
      this.setData({ view, query: this.queries[view] })
      this.refresh()
    },
    search(e: WechatMiniprogram.Input) {
      clearTimeout(this.pending)
      this.setData({ query: e.detail.value })
      this.pending = setTimeout(() => this.refresh(), 130)
    },
    clear() {
      this.setData({ query: '' })
      this.refresh()
    },
    open(e: Tap) {
      const { key } = e.currentTarget.dataset
      const { game, view, query } = this.data
      if (view === 'games')
        wx.navigateTo({ url: `/pages/catalog/index?game=${key}` })
      else
        wx.navigateTo({ url: `/pages/detail/index?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}${game === null ? '' : `&game=${game}`}` })
    },
    imageError(e: WechatMiniprogram.BaseEvent) {
      const { index, key } = e.currentTarget.dataset
      if (this.data.items[index]?.key === key)
        this.setData({ [`items[${index}].image`]: '' })
    },
    changeTheme() {
      wx.setStorageSync('dex.theme', this.data.theme === 'dark' ? 'light' : 'dark')
      this.setData(preferences())
      updateBar(this.data.theme)
    },
    changeLanguage(e: WechatMiniprogram.PickerChange) {
      wx.setStorageSync('dex.language', locales[Number(e.detail.value)])
      this.refresh()
    },
    devices() { openDevices() },
    importFile() { openDevices('') },
    back,
  })
}
