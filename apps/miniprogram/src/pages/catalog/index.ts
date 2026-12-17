import type { Card } from '../../model'
import type { Tap } from '../../ui'
import { gameName } from '@amiibo-link/core'
import { languages } from '@amiibo-link/data'
import { cards, dex } from '../../model'
import { back, locales, openDevices, openFiles, preferences, updateBar } from '../../ui'

const batch = 32
const edge = 24
const slop = 16
type Tab = 'figures' | 'games'
interface Swipe { x: number, y: number, id: number, width: number }

function panel(view: Tab) {
  return { view, query: '', items: [] as Card[], total: 0, scroll: 0 }
}

export function catalog() {
  Page({
    data: {
      ...preferences(),
      game: null as number | null,
      title: '',
      active: 0,
      progress: 0,
      dragging: false,
      panels: [panel('figures'), panel('games')],
      languageNames: Object.values(languages),
      currentLanguage: 0,
    },
    results: [] as Card[][],
    pending: 0,
    swipe: null as Swipe | null,
    dragged: false,
    onLoad(options) {
      const game = Number(options.game)
      if (Number.isInteger(game) && dex.games[game])
        this.setData({ game, panels: [panel('figures')] })
      this.reload()
    },
    onShow() {
      const prefs = preferences()
      updateBar(prefs.theme)
      if (prefs.locale !== this.data.locale)
        this.reload()
      else if (prefs.theme !== this.data.theme)
        this.setData(prefs)
    },
    onHide() {
      this.swipeCancel()
    },
    onUnload() {
      clearTimeout(this.pending)
    },
    reload() {
      clearTimeout(this.pending)
      this.pending = 0
      const prefs = preferences()
      const { game, panels } = this.data
      this.results = panels.map(({ view, query }) => cards(prefs.locale, view, query, game))
      this.setData({
        ...prefs,
        currentLanguage: locales.indexOf(prefs.locale),
        title: game === null ? '' : gameName(dex.games[game], prefs.locale),
        panels: panels.map((page, i) => ({
          ...page,
          total: this.results[i].length,
          items: this.results[i].slice(0, batch),
          scroll: page.scroll === 0 ? 1 : 0,
        })),
      })
    },
    refresh() {
      clearTimeout(this.pending)
      this.pending = 0
      const { active, panels, locale, game } = this.data
      const page = panels[active]
      const results = cards(locale, page.view, page.query, game)
      this.results[active] = results
      this.setData({
        [`panels[${active}].total`]: results.length,
        [`panels[${active}].items`]: results.slice(0, batch),
        [`panels[${active}].scroll`]: page.scroll === 0 ? 1 : 0,
      })
    },
    more(e: WechatMiniprogram.BaseEvent) {
      const { index } = e.currentTarget.dataset
      const start = this.data.panels[index].items.length
      const next = this.results[index].slice(start, start + batch)
      if (next.length)
        this.setData(Object.fromEntries(next.map((item, i) => [`panels[${index}].items[${start + i}]`, item])))
    },
    switchView(e: Tap) {
      this.swipe = null
      this.selectTab(e.currentTarget.dataset.index)
    },
    selectTab(active: number) {
      if (active === this.data.active && !this.data.dragging)
        return
      if (this.pending)
        this.refresh()
      this.setData({ active, progress: active * 100, dragging: false })
    },
    swipeStart(e: WechatMiniprogram.TouchEvent) {
      if (this.data.dragging)
        this.swipeCancel()
      this.swipe = null
      this.dragged = e.touches.length !== 1
      if (this.dragged || this.data.game !== null)
        return
      const { clientX: x, clientY: y, identifier: id } = e.touches[0]
      const { windowWidth } = wx.getWindowInfo()
      if (x < edge || x > windowWidth - edge)
        return
      this.swipe = { x, y, id, width: windowWidth }
    },
    swipeMove(e: WechatMiniprogram.TouchEvent) {
      const start = this.swipe
      if (!start)
        return
      const point = e.touches[0]
      if (e.touches.length !== 1 || point.identifier !== start.id)
        return this.swipeCancel()
      const dx = point.clientX - start.x
      const dy = Math.abs(point.clientY - start.y)
      if (!this.data.dragging) {
        if (Math.max(Math.abs(dx), dy) < slop)
          return
        this.dragged = true
        if (Math.abs(dx) < 2 * dy)
          return this.swipeCancel()
      }
      // Only move the track and indicator during a drag. Both grids stay mounted.
      const distance = Math.sign(dx) * Math.max(0, Math.abs(dx) - slop)
      const position = this.data.active - distance / (start.width - slop)
      const progress = Math.round(Math.max(0, Math.min(1, position)) * 1000) / 10
      if (progress !== this.data.progress)
        this.setData({ dragging: true, progress })
    },
    swipeCancel() {
      this.swipe = null
      this.dragged = true
      if (this.data.dragging)
        this.selectTab(this.data.active)
    },
    swipeEnd(e: WechatMiniprogram.TouchEvent) {
      const start = this.swipe
      this.swipe = null
      const point = e.changedTouches[0]
      if (!start || e.touches.length || point?.identifier !== start.id)
        return this.selectTab(this.data.active)
      const dx = point.clientX - start.x
      const dy = point.clientY - start.y
      const threshold = Math.min(120, Math.max(72, start.width * 0.24))
      if (Math.abs(dx) < threshold || Math.abs(dx) < 2 * Math.abs(dy))
        return this.selectTab(this.data.active)
      this.dragged = true
      this.selectTab(dx < 0 ? 1 : 0)
    },
    search(e: WechatMiniprogram.Input) {
      clearTimeout(this.pending)
      this.setData({ [`panels[${this.data.active}].query`]: e.detail.value })
      this.pending = setTimeout(() => this.refresh(), 130)
    },
    clear() {
      this.setData({ [`panels[${this.data.active}].query`]: '' })
      this.refresh()
    },
    open(e: Tap) {
      const { key, index } = e.currentTarget.dataset
      const { game, active, panels } = this.data
      if (this.dragged || index !== active)
        return
      const { view, query } = panels[active]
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
      this.reload()
    },
    devices() { openDevices() },
    importFile() { openFiles() },
    back,
  })
}
