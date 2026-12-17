import type { Tap } from '../../ui'
import { canGenerate, figureName, gameName } from '@amiibo-link/core'
import { connect } from '../../ble'
import { generateDump } from '../../generate-dump'
import { byKey, dex, records, rewards } from '../../model'
import { back, openDevices, openFiles, preferences, selectedDevice, updateBar } from '../../ui'

export function detail() {
  Page({
    data: {
      ...preferences(),
      title: '',
      image: '',
      key: '',
      query: '',
      generates: false,
      target: '',
      busy: false,
      status: '',
      statusTone: '',
      games: [] as { index: number, title: string, platforms: string, open: boolean, body?: ReturnType<typeof rewards> }[],
    },
    entries: [] as ReturnType<typeof records>,
    unloaded: false,
    onShow() {
      updateBar(this.data.theme)
      this.syncDevice()
    },
    onUnload() {
      this.unloaded = true
    },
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
        generates: canGenerate(figure),
        title: figureName(figure, locale),
        image: figure.image,
        games: this.entries.map((entry, index) => ({
          index,
          title: gameName(entry.title, locale),
          platforms: entry.platforms.join(' / '),
          open: false,
        })),
      })
      this.syncDevice()
      if (this.entries.length)
        this.expand(0)
    },
    syncDevice() {
      const device = selectedDevice()
      const target = device ? this.data.text.writeTarget.replace('{name}', device.name) : ''
      if (target !== this.data.target)
        this.setData({ target })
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
    manageDevices() {
      if (!this.data.busy)
        openDevices()
    },
    async write() {
      if (this.data.busy)
        return
      const figure = byKey(this.data.key)
      if (!figure || !canGenerate(figure))
        return
      const device = selectedDevice()
      if (!device)
        return openDevices(this.data.key, 'write')
      const { text } = this.data
      this.setData({
        busy: true,
        target: text.writeTarget.replace('{name}', device.name),
        statusTone: '',
        status: text.preparingTag,
      })
      let payload: Uint8Array
      try {
        payload = await generateDump(figure)
      }
      catch {
        if (!this.unloaded)
          this.setData({ busy: false, statusTone: 'error', status: text.generationFailed })
        return
      }
      if (this.unloaded)
        return
      const state = { stage: 'connect' as 'connect' | 'detecting' | 'writing' }
      this.setData({ status: text.detectingKeychain })
      try {
        await connect(device, true, async (chain) => {
          state.stage = 'detecting'
          const { protocol } = await chain.identify()
          state.stage = 'writing'
          await chain.write(payload, protocol, (done, total) => {
            if (!this.unloaded)
              this.setData({ status: text.progress.replace('{done}', String(done)).replace('{total}', String(total)) })
          })
        })
        if (!this.unloaded)
          this.setData({ statusTone: 'ok', status: text.written })
      }
      catch {
        if (!this.unloaded) {
          const status = state.stage === 'detecting'
            ? text.keychainUnidentified
            : state.stage === 'connect'
              ? text.connectionFailed
              : text.deviceFailed
          this.setData({ statusTone: 'error', status })
        }
      }
      finally {
        if (!this.unloaded)
          this.setData({ busy: false })
      }
    },
    importFile() { openFiles(this.data.key) },
    back,
  })
}
