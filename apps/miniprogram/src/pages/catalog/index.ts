import type { Card } from '../../model'
import type { Tap } from '../../ui'
import { gameName } from '@amiibo-link/core'
import { languages } from '@amiibo-link/data'
import { cards, dex } from '../../model'
import { back, locales, openDevices, preferences, updateBar } from '../../ui'

const batch = 32
const edge = 24
const slop = 16
type Tab = 'figures' | 'games'
interface Swipe { x: number, y: number, id: number, threshold: number }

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
    swipe: null as Swipe | null,
    dragged: false,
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
    onHide() {
      this.swipe = null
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
      this.selectTab(e.currentTarget.dataset.view)
    },
    selectTab(view: Tab) {
      if (view === this.data.view)
        return
      this.queries[this.data.view] = this.data.query
      this.setData({ view, query: this.queries[view] })
      this.refresh()
    },
    swipeStart(e: WechatMiniprogram.TouchEvent) {
      this.swipe = null
      this.dragged = e.touches.length !== 1
      if (this.dragged || this.data.game !== null)
        return
      const { clientX: x, clientY: y, identifier: id } = e.touches[0]
      const { windowWidth } = wx.getWindowInfo()
      if (x < edge || x > windowWidth - edge)
        return
      this.swipe = { x, y, id, threshold: Math.min(120, Math.max(72, windowWidth * 0.24)) }
    },
    swipeMove(e: WechatMiniprogram.TouchEvent) {
      const start = this.swipe
      if (!start)
        return
      const point = e.touches[0]
      if (e.touches.length !== 1 || point.identifier !== start.id)
        return this.swipeCancel()
      const dx = Math.abs(point.clientX - start.x)
      const dy = Math.abs(point.clientY - start.y)
      if (Math.max(dx, dy) < slop)
        return
      this.dragged = true
      // Once a vertical scroll has started it cannot turn into a tab change.
      if (dy >= dx)
        this.swipe = null
    },
    swipeCancel() {
      this.swipe = null
      this.dragged = true
    },
    swipeEnd(e: WechatMiniprogram.TouchEvent) {
      const start = this.swipe
      this.swipe = null
      const point = e.changedTouches[0]
      if (!start || e.touches.length || point?.identifier !== start.id)
        return
      const dx = point.clientX - start.x
      const dy = point.clientY - start.y
      if (Math.abs(dx) < start.threshold || Math.abs(dx) < 2 * Math.abs(dy))
        return
      this.dragged = true
      this.selectTab(dx < 0 ? 'games' : 'figures')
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
      if (this.dragged)
        return
      const { key } = e.currentTarget.dataset
      const { game, view, query } = this.data
      if (view === 'games')
        wx.navigateTo({ url: `/pages/catalog/index?game=${key}` })
      else
        wx.navigateTo({ url: `/pages/detail/index?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}${game === null ? '' : `&game=${game}`}` })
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
