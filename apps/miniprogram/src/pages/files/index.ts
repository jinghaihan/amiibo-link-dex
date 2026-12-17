import type { Entry } from '../../files'
import type { Tap } from '../../ui'
import { matchesFigure, TAG_2K_BYTES } from '@amiibo-link/core'
import { connect } from '../../ble'
import { importEntry, library, readEntry, removeEntry, renameEntry } from '../../files'
import { byKey } from '../../model'
import { back, preferences, savedDevices, updateBar } from '../../ui'

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function display(file: Entry, today: string, yesterday: string) {
  const date = new Date(file.time)
  const now = new Date()
  const previous = new Date(now)
  previous.setDate(now.getDate() - 1)
  const day = date.toDateString() === now.toDateString() ? today : date.toDateString() === previous.toDateString() ? yesterday : `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return { hash: file.hash, name: file.name, day, time, size: file.size === 2048 ? '2 KB' : `${file.size} B` }
}
type Row = ReturnType<typeof display>

export function files() {
  Page({
    data: {
      ...preferences(),
      query: '',
      groups: [] as { day: string, rows: Row[] }[],
      current: null as Row | null,
      targets: [] as { id: string, name: string, suffix: string }[],
      selected: -1,
      busy: false,
      status: '',
      highlight: '',
    },
    key: '',
    unloaded: false,
    choosing: false,
    highlightTimer: 0,
    sheetY: 0,
    touchStart(e: WechatMiniprogram.TouchEvent) { this.sheetY = e.touches[0].clientY },
    touchEnd(e: WechatMiniprogram.TouchEvent) {
      if (e.changedTouches[0].clientY - this.sheetY > 60)
        this.close()
    },
    onLoad(options) {
      this.key = decodeURIComponent(options.key ?? '')
      if (this.key && !byKey(this.key))
        return back()
      this.refresh()
    },
    onShow() {
      updateBar(this.data.theme)
      if (this.data.current && !this.data.busy)
        this.loadTargets()
    },
    onUnload() {
      this.unloaded = true
      clearTimeout(this.highlightTimer)
    },
    loadTargets() {
      const targets = savedDevices().map(device => ({ ...device, suffix: device.id.replace(/[:-]/g, '').slice(-4).toUpperCase() }))
      const selected = targets.length === 1 ? 0 : targets.findIndex(device => device.id === wx.getStorageSync('dex.selected'))
      this.setData({ targets, selected })
    },
    refresh(value?: string) {
      const query = value ?? this.data.query
      const { text } = this.data
      const figure = byKey(this.key)
      const groups = new Map<string, Row[]>()
      for (const file of library()) {
        if ((figure && !matchesFigure(file.tag, figure)) || !file.name.toLowerCase().includes(query.toLowerCase().trim()))
          continue
        const row = display(file, text.today, text.yesterday)
        const group = groups.get(row.day) ?? []
        group.push(row)
        groups.set(row.day, group)
      }
      this.setData({ query, groups: Array.from(groups, ([day, rows]) => ({ day, rows })) })
    },
    search(e: WechatMiniprogram.Input) { this.refresh(e.detail.value) },
    clear() { this.refresh('') },
    async chooseFile() {
      if (this.choosing || this.data.busy)
        return
      this.choosing = true
      const { text } = this.data
      try {
        const { tempFiles } = await wx.chooseMessageFile({ count: 9, type: 'file', extension: ['bin'] })
        if (this.unloaded)
          return
        let focus = ''
        let notice = text.duplicate
        let failure = ''
        for (const file of tempFiles) {
          try {
            const result = importEntry(file, byKey(this.key))
            if (typeof result === 'string') {
              failure = text[result]
              continue
            }
            if (!result.duplicate)
              notice = text.imported
            focus = result.entry.hash
          }
          catch { failure = text.importFailed }
        }
        if (focus) {
          this.refresh('')
          this.setData({ highlight: focus })
          clearTimeout(this.highlightTimer)
          this.highlightTimer = setTimeout(() => this.setData({ highlight: '' }), 1800)
        }
        wx.showToast({ title: failure || notice, icon: 'none' })
      }
      catch (error) {
        if (!String((error as { errMsg?: string }).errMsg).includes('cancel'))
          wx.showToast({ title: text.importFailed, icon: 'none' })
      }
      finally { this.choosing = false }
    },
    open(e: Tap) {
      const file = library().find(item => item.hash === e.currentTarget.dataset.hash)
      if (!file || this.data.busy)
        return
      const { text } = this.data
      this.loadTargets()
      this.setData({ current: display(file, text.today, text.yesterday), status: '' })
    },
    close() {
      if (!this.data.busy)
        this.setData({ current: null, status: '' })
    },
    select(e: Tap) {
      if (!this.data.busy)
        this.setData({ selected: e.currentTarget.dataset.index, status: '' })
    },
    addDevice() {
      if (!this.data.busy)
        wx.navigateTo({ url: '/pages/devices/index?add=1' })
    },
    async more() {
      const { current, text, busy } = this.data
      if (!current || busy)
        return
      const action = await wx.showActionSheet({ itemList: [text.rename, text.remove] }).catch(() => null)
      if (!action || this.unloaded)
        return
      const rename = action.tapIndex === 0
      const result = await wx.showModal({
        title: rename ? text.rename : text.remove,
        content: rename ? current.name.replace(/\.bin$/i, '') : current.name,
        editable: rename,
        confirmText: rename ? text.save : text.remove,
        confirmColor: rename ? '#16854b' : '#dc2626',
      })
      if (!result.confirm || this.unloaded)
        return
      try {
        if (rename)
          renameEntry(current.hash, result.content ?? '')
        else
          removeEntry(current.hash)
        this.close()
        this.refresh()
      }
      catch { this.setData({ status: text.fileError }) }
    },
    async write() {
      const { current, selected, targets, busy, text } = this.data
      const target = targets[selected]
      if (!current || !target || busy)
        return
      this.setData({ busy: true, status: text.detectingKeychain })
      let failure = text.importFailed
      try {
        const file = library().find(entry => entry.hash === current.hash)
        if (!file)
          throw new Error('Missing file')
        const bytes = readEntry(file, byKey(this.key))
        failure = text.connectionFailed
        const result = await connect(target, true, async (chain) => {
          const progress = (done: number, total: number) => {
            if (!this.unloaded)
              this.setData({ status: text.progress.replace('{done}', String(done)).replace('{total}', String(total)) })
          }
          if (this.unloaded)
            return ''
          if (bytes.length === TAG_2K_BYTES) {
            failure = text.fileTransferFailed
            return text.fileWritten.replace('{name}', await chain.writeFile(bytes, progress))
          }
          failure = text.keychainUnidentified
          const { protocol } = await chain.identify()
          if (this.unloaded)
            return ''
          failure = text.deviceFailed
          await chain.write(bytes, protocol, progress)
          return text.written
        })
        if (!this.unloaded) {
          this.setData({ current: null, status: '' })
          wx.showToast({ title: result, icon: 'none' })
        }
      }
      catch {
        if (!this.unloaded)
          this.setData({ status: failure })
      }
      finally {
        if (!this.unloaded)
          this.setData({ busy: false })
      }
    },
    back,
  })
}
