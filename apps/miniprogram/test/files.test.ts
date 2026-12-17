import { afterEach, expect, it, vi } from 'vitest'
import { importEntry, library, readEntry, removeEntry, renameEntry } from '../src/files'
import { files } from '../src/pages/files'

const connect = vi.hoisted(() => vi.fn())
vi.mock('../src/ble', () => ({ connect }))

function setup(size: number) {
  const bytes = new Uint8Array(size)
  bytes[0x5B] = size === 2048 ? 3 : 2
  const storage = new Map<string, unknown>()
  vi.stubGlobal('wx', {
    getAppBaseInfo: () => ({ language: 'zh_CN' }),
    getWindowInfo: () => ({ windowWidth: 375, screenHeight: 812 }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32 }),
    getStorageSync: (key: string) => storage.get(key),
    setStorageSync: (key: string, value: unknown) => storage.set(key, value),
    removeStorageSync: (key: string) => storage.delete(key),
    getFileSystemManager: () => ({ readFileSync: () => bytes.buffer }),
    showToast: vi.fn(),
  })
  importEntry({ path: 'temporary', name: 'demo.bin', size })
  return { bytes, storage, file: library()[0] }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('keeps independent bytes after rename, then deletes the saved copy', () => {
  const { file, bytes, storage } = setup(572)
  bytes.fill(0)
  renameEntry(file.hash, 'new')
  expect(library()[0].name).toBe('new.bin')
  expect(readEntry(library()[0])[0x5B]).toBe(2)
  removeEntry(file.hash)
  expect(library()).toEqual([])
  expect([...storage.keys()].some(key => key.includes(file.hash))).toBe(false)
})

it.each([540, 572, 2048])('writes %i bytes only after choosing the target and tapping Write', async (size) => {
  const { file, bytes, storage } = setup(size)
  const devices = [{ name: 'test1', id: 'a' }, { name: 'test2', id: 'b' }]
  storage.set('dex.devices', devices)
  const chain = { identify: vi.fn(async () => ({ protocol: 1 })), write: vi.fn(), writeFile: vi.fn(async () => 'demo.bin') }
  connect.mockImplementation((_device, _transfer, action) => action(chain))
  const register = vi.fn()
  vi.stubGlobal('Page', register)
  files()
  const page = register.mock.calls[0][0]
  page.setData = (patch: object) => Object.assign(page.data, patch)
  page.onLoad({})
  page.open({ currentTarget: { dataset: { hash: file.hash } } })
  await page.write()
  expect(connect).not.toHaveBeenCalled()
  page.select({ currentTarget: { dataset: { index: 1 } } })
  expect(connect).not.toHaveBeenCalled()
  await Promise.all([page.write(), page.write()])
  expect(connect).toHaveBeenCalledOnce()
  expect(connect.mock.calls[0][0].id).toBe('b')
  const method = size === 2048 ? chain.writeFile : chain.write
  expect(method).toHaveBeenCalledOnce()
  expect(method.mock.calls[0] as unknown[]).toContainEqual(bytes)
  expect(page.data.current).toBeNull()
})
