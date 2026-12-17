import type { DeviceMode, SavedKeychain } from '@amiibo-link/bluetooth'
import type { Tap } from '../../ui'
import { supportsFactoryReset } from '@amiibo-link/bluetooth'
import { canGenerate, dumpIdentity, figureName, matchesFigure, TAG_2K_BYTES } from '@amiibo-link/core'
import { connect, scan } from '../../ble'
import { generateDump } from '../../generate-dump'
import { byKey } from '../../model'
import { back, preferences, savedDevices, saveDevices, selectDeviceId, updateBar } from '../../ui'

const modes: DeviceMode[] = ['readWrite', 'sequential', 'infiniteManual', 'infiniteAuto']

function displayDevice(device: SavedKeychain) {
  return { ...device, shortId: device.id.replace(/[:-]/g, '').slice(-6) }
}

export function devices() {
  Page({
    data: {
      ...preferences(),
      devices: [] as SavedKeychain[],
      found: [] as SavedKeychain[],
      selected: 0,
      scanning: false,
      reset: false,
      busy: false,
      status: '',
      filename: '',
      title: '',
      mode: -1,
      modes: [] as string[],
      importing: false,
      writing: false,
    },
    key: '',
    stop: false,
    unloaded: false,
    file: null as Uint8Array | null,
    onShow() { updateBar(this.data.theme) },
    onLoad(options) {
      const prefs = preferences()
      const { text, locale } = prefs
      this.key = decodeURIComponent(options.key ?? '')
      const figure = byKey(this.key)
      if (this.key && !figure)
        return back()
      const importing = options.import === '1'
      const writing = options.write === '1' && Boolean(figure && canGenerate(figure))
      if (options.write === '1' && !writing)
        return back()
      this.setData({
        ...prefs,
        importing,
        writing,
        title: figure ? figureName(figure, locale) : '',
        modes: [text.modeReadWrite, text.modeSequential, text.modeInfiniteManual, text.modeInfiniteAuto],
      })
      this.saveList(savedDevices())
    },
    onUnload() {
      this.unloaded = true
      this.stop = true
      this.file = null
    },
    saveList(devices: SavedKeychain[], preferredId?: string) {
      const { devices: list, selected } = saveDevices(devices, preferredId)
      this.setData({ devices: list.map(displayDevice), reset: Boolean(list[selected] && supportsFactoryReset(list[selected])), mode: -1, selected })
    },
    choose(e: Tap) {
      if (this.data.busy)
        return
      const selected = e.currentTarget.dataset.index
      const device = this.data.devices[selected]
      if (!device)
        return
      selectDeviceId(device.id)
      this.setData({ selected, reset: supportsFactoryReset(device), mode: -1, status: '' })
    },
    remove(e: Tap) {
      if (!this.data.busy) {
        this.setData({ status: '' })
        this.saveList(this.data.devices.filter((_, i) => i !== e.currentTarget.dataset.index))
      }
    },
    async discover() {
      if (this.data.busy)
        return
      const { devices, text } = this.data
      this.stop = false
      this.setData({ scanning: true, busy: true, found: [], status: text.detectingKeychain })
      try {
        await scan(items => this.setData({ found: items.filter(item => !devices.some(d => d.id === item.id)).map(displayDevice) }), () => this.stop)
        if (!this.stop)
          this.setData({ status: this.data.found.length ? '' : text.notFound })
      }
      catch {
        if (!this.unloaded)
          this.setData({ status: text.connectionFailed })
      }
      finally {
        if (!this.unloaded)
          this.setData({ busy: false, scanning: false })
      }
    },
    add(e: Tap) {
      if (this.data.busy && !this.data.scanning)
        return
      this.stop = true
      const entry = this.data.found[e.currentTarget.dataset.index]
      if (entry) {
        this.saveList([entry, ...this.data.devices], entry.id)
        this.setData({ found: [], status: '' })
      }
    },
    pickMode(e: WechatMiniprogram.PickerChange) {
      this.setData({ mode: Number(e.detail.value), status: '' })
    },
    async chooseFile() {
      if (this.data.busy)
        return
      this.file = null
      this.setData({ filename: '', status: '' })
      const { text } = this.data
      try {
        const choice = await wx.chooseMessageFile({ count: 1, type: 'file', extension: ['bin'] })
        const file = choice.tempFiles[0]
        if (![540, 572, TAG_2K_BYTES].includes(file.size))
          return this.setData({ status: text.invalidFile })
        const data = wx.getFileSystemManager().readFileSync(file.path)
        if (typeof data === 'string')
          throw new Error('Expected binary data')
        const bytes = new Uint8Array(data)
        const tag = dumpIdentity(bytes)
        const figure = byKey(this.key)
        if (!tag)
          return this.setData({ status: text.invalidFile })
        if (figure && !matchesFigure(tag, figure))
          return this.setData({ status: text.unsupportedFile })
        this.file = bytes
        this.setData({ filename: file.name })
      }
      catch (error) {
        if (!String((error as { errMsg?: string }).errMsg).includes('cancel'))
          this.setData({ status: text.importFailed })
      }
    },
    async apply(e: Tap) {
      const { selected, devices, busy, text, mode, writing } = this.data
      const device = devices[selected]
      const kind = e.currentTarget.dataset.action
      const figure = writing ? byKey(this.key) : undefined
      let file = this.file
      if (busy || !device || (kind === 'write' && !file && !figure) || (kind === 'mode' && !modes[mode]))
        return
      if (kind === 'reset') {
        const { confirm } = await wx.showModal({ title: text.factoryReset, content: text.resetWarning, confirmColor: '#dc2626' })
        if (!confirm || this.unloaded)
          return
      }
      this.setData({ busy: true, found: [], status: kind === 'write' && !file ? text.preparingTag : text.detectingKeychain })
      if (kind === 'write' && !file && figure) {
        try {
          file = await generateDump(figure)
        }
        catch {
          if (!this.unloaded)
            this.setData({ busy: false, status: text.generationFailed })
          return
        }
        if (this.unloaded)
          return
        this.setData({ status: text.detectingKeychain })
      }
      const state = { stage: 'connect' as 'connect' | 'detecting' | 'action' }
      try {
        const result = await connect(device, kind === 'write', async (chain) => {
          const progress = (done: number, total: number) => {
            if (!this.unloaded)
              this.setData({ status: text.progress.replace('{done}', String(done)).replace('{total}', String(total)) })
          }
          if (kind === 'write' && file?.length === TAG_2K_BYTES) {
            state.stage = 'action'
            return text.fileWritten.replace('{name}', await chain.writeFile(file, progress))
          }
          state.stage = 'detecting'
          const { protocol } = await chain.identify()
          state.stage = 'action'
          if (kind === 'write' && file) {
            await chain.write(file, protocol, progress)
            return text.written
          }
          if (kind === 'mode') {
            await chain.changeMode(modes[mode], protocol)
            return `${text.deviceMode} · ${this.data.modes[mode]}`
          }
          if (kind === 'reset') {
            await chain.reset(protocol)
            return text.resetConfirmed
          }
          throw new Error('Unknown action')
        })
        if (!this.unloaded)
          this.setData({ status: result })
      }
      catch {
        if (!this.unloaded) {
          const status = kind === 'mode'
            ? text.modeFailed
            : kind === 'reset'
              ? text.resetUnconfirmed
              : state.stage === 'detecting'
                ? text.keychainUnidentified
                : state.stage === 'connect'
                  ? text.connectionFailed
                  : file?.length === TAG_2K_BYTES
                    ? text.fileTransferFailed
                    : text.deviceFailed
          this.setData({ status })
        }
      }
      finally {
        if (!this.unloaded)
          this.setData({ busy: false })
      }
    },
    back,
  })
}
