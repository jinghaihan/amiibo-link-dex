import type { Tap } from '../../ui'
import { figureName, gameName } from '@amiibo-link/core'
import { byKey, dex, records, rewards } from '../../model'
import { back, openDevices, preferences, updateBar } from '../../ui'

export function detail() {
  Page({
    data: {
      ...preferences(),
      title: '',
      image: '',
      key: '',
      query: '',
      games: [] as { index: number, title: string, platforms: string, open: boolean, body?: ReturnType<typeof rewards> }[],
    },
    entries: [] as ReturnType<typeof records>,
    onShow() { updateBar(this.data.theme) },
    onLoad(options) {
      const key = decodeURIComponent(options.key ?? '')
      const figure = byKey(key)
      if (!figure)
        return back()
      const query = decodeURIComponent(options.q ?? '')
      const game = Number(options.game)
      const prefs = preferences()
      const { locale } = prefs
      this.entries = records(figure, dex.games[game] ? game : null, query)
      this.setData({
        ...prefs,
        key,
        query,
        title: figureName(figure, locale),
        image: figure.image,
        games: this.entries.map((entry, index) => ({
          index,
          title: gameName(entry.title, locale),
          platforms: entry.platforms.join(' / '),
          open: false,
        })),
      })
      if (this.entries.length)
        this.expand(0)
    },
    expand(index: number, selected?: number) {
      const record = this.entries[index]
      const table = record.verified?.table
      const storage = table && `dex.progress.${table.key}`
      const saved = storage && wx.getStorageSync(storage)
      const body = rewards(record, this.data.locale, this.data.query, saved ?? null, selected)
      if (storage && selected !== undefined)
        wx.setStorageSync(storage, table?.stages?.[selected])
      this.setData({ [`games[${index}].open`]: true, [`games[${index}].body`]: body })
    },
    toggle(e: Tap) {
      const { index } = e.currentTarget.dataset
      const game = this.data.games[index]
      if (!game.body)
        return this.expand(index)
      this.setData({ [`games[${index}].open`]: !game.open })
    },
    stage(e: Tap) {
      const { index, stage } = e.currentTarget.dataset
      this.expand(index, stage)
    },
    group(e: Tap) {
      const { index, group } = e.currentTarget.dataset
      this.setData({ [`games[${index}].body.groups[${group}].open`]: !this.data.games[index].body?.groups[group].open })
    },
    source(e: Tap) {
      wx.setClipboardData({ data: e.currentTarget.dataset.url })
    },
    importFile() { openDevices(this.data.key) },
    back,
  })
}
