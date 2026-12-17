import { NOTIFY, SERVICE, WRITE } from '@amiibo-link/bluetooth'
import { afterEach, expect, it, vi } from 'vitest'
import { catalog, detail, devices, files } from '../src/runtime'

function mockPage(register: () => void, storage = new Map<string, unknown>()) {
  const api = {
    getAppBaseInfo: () => ({ theme: 'dark', language: 'zh_CN' }),
    getStorageSync: (key: string) => storage.get(key) ?? '',
    setStorageSync: (key: string, value: unknown) => storage.set(key, value),
    getWindowInfo: () => ({ windowWidth: 375, screenHeight: 812, safeArea: { bottom: 778 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, left: 280, height: 32 }),
    setNavigationBarColor: vi.fn(),
    navigateTo: vi.fn(),
    chooseMessageFile: vi.fn(),
    showToast: vi.fn(),
    getFileSystemManager: () => ({ readFileSync: () => new ArrayBuffer(540) }),
    openBluetoothAdapter: vi.fn(),
  }
  vi.stubGlobal('wx', api)
  const page = vi.fn()
  vi.stubGlobal('Page', page)
  register()
  const instance = page.mock.calls[0][0]
  instance.setData = (patch: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(patch)) {
      const path = key.replace(/\[(\d+)\]/g, '.$1').split('.')
      const last = path.pop()!
      const target = path.reduce((parent, key) => parent[key], instance.data)
      target[last] = value
    }
  }
  return { api, instance, storage }
}

function attachBleMock(api: Record<string, unknown>, deviceId: string) {
  let receive: (event: object) => void
  const replies = new Map<number, Uint8Array>([
    [0xA2B2, Uint8Array.of(0xA2, 0xB2, 0, 1, 3)],
    [0xA0B0, Uint8Array.of(0xB0, 0xA0)],
    [0xACAC, Uint8Array.of(0xCA, 0xCA)],
    [0xABAB, Uint8Array.of(0xBA, 0xBA)],
    [0xDDAA, Uint8Array.of(0xAA, 0xDD)],
    [0xBCBC, Uint8Array.of(0xCB, 0xCB)],
    [0xCCDD, Uint8Array.of(0xDD, 0xCC)],
  ])
  const writtenChunks: Uint8Array[] = []
  Object.assign(api, {
    openBluetoothAdapter: vi.fn().mockResolvedValue({}),
    closeBluetoothAdapter: vi.fn().mockResolvedValue({}),
    createBLEConnection: vi.fn().mockResolvedValue({}),
    closeBLEConnection: vi.fn().mockResolvedValue({}),
    getBLEDeviceServices: async () => ({ services: [{ uuid: SERVICE.toUpperCase() }] }),
    getBLEDeviceCharacteristics: async () => ({ characteristics: [{ uuid: WRITE, properties: { write: true } }, { uuid: NOTIFY }] }),
    getDeviceInfo: () => ({ platform: 'ios' }),
    getBLEMTU: async () => ({ mtu: 185 }),
    getRandomValues: async ({ length }: { length: number }) => ({ randomValues: Uint8Array.from({ length }, (_, i) => (i + 1) & 0xFF).buffer }),
    notifyBLECharacteristicValueChange: vi.fn().mockResolvedValue({}),
    onBLECharacteristicValueChange(callback: typeof receive) { receive = callback },
    offBLECharacteristicValueChange: vi.fn(),
    writeBLECharacteristicValue: vi.fn(async ({ value }: { value: ArrayBuffer }) => {
      const bytes = new Uint8Array(value)
      const header = (bytes[0] << 8) | bytes[1]
      if (header === 0xDDAA)
        writtenChunks.push(bytes.slice(4, 4 + bytes[3]))
      const reply = replies.get(header)
      if (reply)
        receive({ deviceId, serviceId: SERVICE, characteristicId: NOTIFY, value: reply.buffer })
    }),
  })
  return writtenChunks
}

afterEach(() => vi.unstubAllGlobals())

it('pages through the catalog, toggles themes and opens native game cards', () => {
  const { api, instance } = mockPage(catalog)
  instance.onLoad({})
  const { data } = instance
  expect(data.theme).toBe('dark')
  expect(data.locale).toBe('zh-Hans')
  expect(data.panels[0].items).toHaveLength(32)
  instance.more({ currentTarget: { dataset: { index: 0 } } })
  expect(data.panels[0].items).toHaveLength(64)
  instance.changeTheme()
  expect(api.getStorageSync('dex.theme')).toBe('light')
  instance.switchView({ currentTarget: { dataset: { index: 1 } } })
  const key = data.panels[1].items[0].key
  instance.open({ currentTarget: { dataset: { key, index: 1 } } })
  expect(api.navigateTo).toHaveBeenCalledWith({ url: `/pages/catalog/index?game=${key}` })
})

it('opens reward details for the selected Link figure and writes generated data', async () => {
  const storage = new Map<string, unknown>()
  const key = '0100000000040002'
  const { api, instance } = mockPage(detail, storage)
  instance.onLoad({ key, q: 'Epona' })
  expect(instance.data.generates).toBe(true)
  expect(instance.data.games[0].open).toBe(true)
  expect(instance.data.games[0].body.rows.length).toBeGreaterThan(0)

  await instance.write()
  expect(api.navigateTo).toHaveBeenCalledWith({ url: `/pages/devices/index?write=1&key=${key}` })

  const target = mockPage(devices, storage)
  target.instance.onLoad({ write: '1', key })
  expect(target.instance.data.writing).toBe(true)
  target.instance.data.found = [{ id: 'device-1', name: 'amiibolink' }, { id: 'device-2', name: 'amiibobox' }]
  target.instance.add({ currentTarget: { dataset: { index: 0 } } })
  target.instance.data.found = [{ id: 'device-2', name: 'amiibobox' }]
  target.instance.add({ currentTarget: { dataset: { index: 0 } } })
  target.instance.choose({ currentTarget: { dataset: { index: 1 } } })
  expect(storage.get('dex.selected')).toBe('device-1')

  const chunksFromDevices = attachBleMock(target.api, 'device-1')
  await target.instance.apply({ currentTarget: { dataset: { action: 'write' } } })
  expect(target.instance.data.status).toBe(target.instance.data.text.written)
  expect(chunksFromDevices.reduce((sum, chunk) => sum + chunk.length, 0)).toBe(540)

  const direct = mockPage(detail, storage)
  direct.instance.onLoad({ key })
  expect(direct.instance.data.target).toContain('amiibolink')
  const chunksDirect = attachBleMock(direct.api, 'device-1')
  await direct.instance.write()
  expect(direct.instance.data.statusTone).toBe('ok')
  expect(direct.instance.data.status).toBe(direct.instance.data.text.written)
  expect(chunksDirect.reduce((sum, chunk) => sum + chunk.length, 0)).toBe(540)
})

it('accepts a matching 2 KiB file from the selected figure without connecting', async () => {
  const { api, instance } = mockPage(detail)
  const key = '1f02010004c81e03'
  instance.onLoad({ key })
  expect(instance.data.generates).toBe(false)
  instance.importFile()
  expect(api.navigateTo).toHaveBeenCalledWith({ url: `/pages/files/index?key=${key}` })

  const target = mockPage(files)
  target.instance.onLoad({ key })
  const bytes = new Uint8Array(2048)
  bytes.set([0x1F, 0x02, 0x01, 0x00, 0x04, 0xC8, 0x1E, 0x03], 0x54)
  target.api.chooseMessageFile.mockResolvedValue({ tempFiles: [{ size: bytes.length, path: 'mock', name: 'input.bin' }] })
  target.api.getFileSystemManager = () => ({ readFileSync: () => bytes.buffer })
  await target.instance.chooseFile()
  expect(target.instance.data.groups[0].rows[0].name).toBe('input.bin')
  expect(target.api.openBluetoothAdapter).not.toHaveBeenCalled()
  target.instance.onUnload()
})

it('stores device records without connecting', () => {
  const { api, instance } = mockPage(devices)
  instance.onLoad({})
  const device = { id: 'device-id', name: 'amiibolink' }
  instance.data.found = [device]
  instance.add({ currentTarget: { dataset: { index: 0 } } })
  expect(api.getStorageSync('dex.devices')).toEqual([device])
  expect(api.openBluetoothAdapter).not.toHaveBeenCalled()
})

it('rejects invalid and mismatched files before saving', async () => {
  const { api, instance } = mockPage(files)
  instance.onLoad({ key: '0100000000040002' })
  api.chooseMessageFile.mockResolvedValue({ tempFiles: [{ size: 540, path: 'mock', name: 'input.bin' }] })
  await instance.chooseFile()
  expect(api.showToast).toHaveBeenCalledWith(expect.objectContaining({ title: instance.data.text.invalidFile }))
  const bytes = new Uint8Array(540)
  bytes[0x5B] = 2
  api.getFileSystemManager = () => ({ readFileSync: () => bytes.buffer })
  await instance.chooseFile()
  expect(api.showToast).toHaveBeenCalledWith(expect.objectContaining({ title: instance.data.text.unsupportedFile }))
  expect(instance.data.groups).toEqual([])
  expect(api.openBluetoothAdapter).not.toHaveBeenCalled()
})

it('reuses imported files without writing on import, file selection or return from device setup', async () => {
  const { api, instance } = mockPage(files)
  instance.onLoad({})
  const file = { size: 540, path: 'mock', name: 'one.bin' }
  const bytes = new Uint8Array(540)
  bytes[0x5B] = 2
  api.getFileSystemManager = () => ({ readFileSync: () => bytes.buffer })
  api.chooseMessageFile.mockResolvedValue({ tempFiles: [file, file] })
  await instance.chooseFile()
  expect(instance.data.groups[0].rows).toHaveLength(1)
  bytes[0] = 1
  await instance.chooseFile()
  instance.refresh('ONE')
  const [first, second] = instance.data.groups[0].rows
  expect(first.name).toBe('one (2).bin')
  expect(second.name).toBe('one.bin')
  instance.open({ currentTarget: { dataset: { hash: first.hash } } })
  expect(instance.data.selected).toBe(-1)
  instance.addDevice()
  expect(api.navigateTo).toHaveBeenCalledWith({ url: '/pages/devices/index?add=1' })
  api.setStorageSync('dex.devices', [{ id: 'AA:BB:CC', name: 'AmiiboLink' }])
  instance.onShow()
  expect(instance.data.current.hash).toBe(first.hash)
  expect(instance.data.selected).toBe(0)
  expect(api.openBluetoothAdapter).not.toHaveBeenCalled()
  instance.onUnload()
})

function touch(clientX: number, clientY = 320, identifier = 1) {
  return { clientX, clientY, identifier }
}

function end(clientX: number, clientY = 320) {
  return { touches: [], changedTouches: [touch(clientX, clientY)] }
}

it('switches tabs on release, remembers each query and suppresses the trailing tap', () => {
  const { api, instance } = mockPage(catalog)
  instance.onLoad({})
  instance.search({ detail: { value: 'Link' } })
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeMove({ touches: [touch(150, 330)] })
  expect(instance.data.active).toBe(0)
  expect(instance.data.dragging).toBe(true)
  expect(instance.data.progress).toBeGreaterThan(0)
  expect(instance.data.progress).toBeLessThan(50)
  instance.swipeEnd(end(150, 330))
  expect(instance.data.progress).toBe(100)
  expect(instance.data.dragging).toBe(false)
  expect(instance.pending).toBe(0)
  expect(instance.data.active).toBe(1)
  expect(instance.data.panels[1].query).toBe('')
  const tap = { currentTarget: { dataset: { key: '3', index: 1 } } }
  instance.open(tap)
  expect(api.navigateTo).not.toHaveBeenCalled()
  instance.swipeStart({ touches: [touch(100)] })
  instance.swipeEnd(end(101))
  instance.open(tap)
  expect(api.navigateTo).toHaveBeenCalledOnce()
  instance.swipeStart({ touches: [touch(100)] })
  instance.swipeEnd(end(220))
  expect(instance.data.active).toBe(0)
  expect(instance.data.panels[0].query).toBe('Link')
})

it('ignores small, diagonal, edge, vertical-first, cancelled and multi-touch gestures', () => {
  const { instance } = mockPage(catalog)
  instance.onLoad({})
  for (const [start, finish] of [[touch(270), end(181)], [touch(270), end(150, 390)], [touch(362), end(150)]]) {
    instance.swipeStart({ touches: [start] })
    instance.swipeEnd(finish)
    expect(instance.data.active).toBe(0)
  }
  for (const points of [[touch(266, 284)], [touch(150), touch(160, 340, 2)]]) {
    instance.swipeStart({ touches: [touch(270)] })
    instance.swipeMove({ touches: points })
    instance.swipeEnd(end(140))
    expect(instance.data.active).toBe(0)
  }
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeCancel()
  instance.swipeEnd(end(140))
  expect(instance.data.active).toBe(0)
})

it('keeps swipes inside a game from switching the catalog', () => {
  const { instance } = mockPage(catalog)
  instance.onLoad({ game: '0' })
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeEnd(end(105))
  expect(instance.data.active).toBe(0)
  expect(instance.data.game).toBe(0)
  expect(instance.data.panels).toHaveLength(1)
})

it('keeps both grids mounted and paginated independently when tapping tabs', () => {
  const { api, instance } = mockPage(catalog)
  instance.onLoad({})
  const [figures, games] = instance.data.panels
  const event = (index: number) => ({ currentTarget: { dataset: { index } } })
  instance.more(event(0))
  instance.switchView(event(1))
  expect(instance.data.progress).toBe(100)
  expect(games.items).toHaveLength(32)
  instance.more(event(1))
  instance.open(event(0))
  expect(api.navigateTo).not.toHaveBeenCalled()
  instance.switchView(event(0))
  expect(instance.data.progress).toBe(0)
  expect(instance.data.panels[0].items).toBe(figures.items)
  expect(instance.data.panels[1].items).toBe(games.items)
  expect(figures.items).toHaveLength(64)
  expect(games.items).toHaveLength(Math.min(64, games.total))
})

it('snaps back after a short drag, cancellation or change of direction', () => {
  const { instance } = mockPage(catalog)
  instance.onLoad({})
  for (const active of [0, 1]) {
    instance.selectTab(active)
    const direction = active ? 1 : -1
    for (const gesture of ['short', 'cancel', 'diagonal', 'multi']) {
      instance.swipeStart({ touches: [touch(190)] })
      instance.swipeMove({ touches: [touch(190 + direction * 66)] })
      expect(instance.data.dragging).toBe(true)
      expect(instance.data.progress).toBeGreaterThan(0)
      expect(instance.data.progress).toBeLessThan(100)
      if (gesture === 'cancel')
        instance.swipeCancel()
      else if (gesture === 'multi')
        instance.swipeMove({ touches: [touch(120), touch(130, 320, 2)] })
      else
        instance.swipeEnd(gesture === 'short' ? end(190 + direction * 89) : end(190 + direction * 120, 410))
      expect(instance.data.active).toBe(active)
      expect(instance.data.progress).toBe(active * 100)
      expect(instance.data.dragging).toBe(false)
    }
  }
})
