import { afterEach, expect, it, vi } from 'vitest'
import { catalog, detail, devices } from '../src/runtime'

function mockPage(register: () => void) {
  const preferences = new Map<string, unknown>()
  const api = {
    getAppBaseInfo: () => ({ theme: 'dark', language: 'zh_CN' }),
    getStorageSync: (key: string) => preferences.get(key),
    setStorageSync: (key: string, value: unknown) => preferences.set(key, value),
    getWindowInfo: () => ({ windowWidth: 375, screenHeight: 812, safeArea: { bottom: 778 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, left: 280, height: 32 }),
    setNavigationBarColor: vi.fn(),
    navigateTo: vi.fn(),
    chooseMessageFile: vi.fn(),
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
  return { api, instance }
}

afterEach(() => vi.unstubAllGlobals())

it('pages through the catalog, toggles themes and opens native game cards', () => {
  const { api, instance } = mockPage(catalog)
  instance.onLoad({})
  const { data } = instance
  expect(data.theme).toBe('dark')
  expect(data.locale).toBe('zh-Hans')
  expect(data.items).toHaveLength(32)
  instance.more()
  expect(data.items).toHaveLength(64)
  instance.changeTheme()
  expect(api.getStorageSync('dex.theme')).toBe('light')
  instance.switchView({ currentTarget: { dataset: { view: 'games' } } })
  const key = data.items[0].key
  instance.open({ currentTarget: { dataset: { key } } })
  expect(api.navigateTo).toHaveBeenCalledWith({ url: `/pages/catalog/index?game=${key}` })
})

it('opens reward details and passes the selected figure to the import page', () => {
  const { api, instance } = mockPage(detail)
  const key = '0100000000040002'
  instance.onLoad({ key, q: 'Epona' })
  expect(instance.data.games[0].open).toBe(true)
  expect(instance.data.games[0].body.rows.length).toBeGreaterThan(0)
  instance.importFile()
  expect(api.navigateTo).toHaveBeenCalledWith({ url: `/pages/devices/index?import=1&key=${key}` })
})

it('stores device records without connecting and rejects invalid or mismatched files', async () => {
  const { api, instance } = mockPage(devices)
  instance.onLoad({ import: '1', key: '0100000000040002' })
  const device = { id: 'device-id', name: 'amiibolink' }
  instance.data.found = [device]
  instance.add({ currentTarget: { dataset: { index: 0 } } })
  expect(api.getStorageSync('dex.devices')).toEqual([device])
  api.chooseMessageFile.mockResolvedValue({ tempFiles: [{ size: 540, path: 'mock', name: 'input.bin' }] })
  await instance.chooseFile()
  expect(instance.data.status).toBe(instance.data.text.invalidFile)
  const bytes = new Uint8Array(540)
  bytes[0x5B] = 2
  api.getFileSystemManager = () => ({ readFileSync: () => bytes.buffer })
  await instance.chooseFile()
  expect(instance.data.status).toBe(instance.data.text.unsupportedFile)
  await instance.apply({ currentTarget: { dataset: { action: 'write' } } })
  expect(api.openBluetoothAdapter).not.toHaveBeenCalled()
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
  instance.data.query = 'Link'
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeMove({ touches: [touch(150, 330)] })
  expect(instance.data.view).toBe('figures')
  instance.swipeEnd(end(150, 330))
  expect(instance.data.view).toBe('games')
  expect(instance.data.query).toBe('')
  const tap = { currentTarget: { dataset: { key: '3' } } }
  instance.open(tap)
  expect(api.navigateTo).not.toHaveBeenCalled()
  instance.swipeStart({ touches: [touch(100)] })
  instance.swipeEnd(end(101))
  instance.open(tap)
  expect(api.navigateTo).toHaveBeenCalledOnce()
  instance.swipeStart({ touches: [touch(100)] })
  instance.swipeEnd(end(220))
  expect(instance.data.view).toBe('figures')
  expect(instance.data.query).toBe('Link')
})

it('ignores small, diagonal, edge, vertical-first, cancelled and multi-touch gestures', () => {
  const { instance } = mockPage(catalog)
  instance.onLoad({})
  for (const [start, finish] of [[touch(270), end(181)], [touch(270), end(150, 390)], [touch(362), end(150)]]) {
    instance.swipeStart({ touches: [start] })
    instance.swipeEnd(finish)
    expect(instance.data.view).toBe('figures')
  }
  for (const points of [[touch(266, 284)], [touch(150), touch(160, 340, 2)]]) {
    instance.swipeStart({ touches: [touch(270)] })
    instance.swipeMove({ touches: points })
    instance.swipeEnd(end(140))
    expect(instance.data.view).toBe('figures')
  }
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeCancel()
  instance.swipeEnd(end(140))
  expect(instance.data.view).toBe('figures')
})

it('keeps swipes inside a game from switching the catalog', () => {
  const { instance } = mockPage(catalog)
  instance.onLoad({ game: '0' })
  instance.swipeStart({ touches: [touch(270)] })
  instance.swipeEnd(end(105))
  expect(instance.data.view).toBe('figures')
  expect(instance.data.game).toBe(0)
})
