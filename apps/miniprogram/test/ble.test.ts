import { NOTIFY, SERVICE, WRITE } from '@amiibo-link/bluetooth'
import { afterEach, expect, it, vi } from 'vitest'
import { candidates, connect } from '../src/ble'

const device = { id: 'selected', name: 'amiibolink' }
function adapter(mtu = 185) {
  let receive: (event: object) => void
  const api = {
    openBluetoothAdapter: vi.fn().mockResolvedValue({}),
    closeBluetoothAdapter: vi.fn().mockResolvedValue({}),
    createBLEConnection: vi.fn().mockResolvedValue({}),
    closeBLEConnection: vi.fn().mockResolvedValue({}),
    getBLEDeviceServices: async () => ({ services: [{ uuid: SERVICE.toUpperCase() }] }),
    getBLEDeviceCharacteristics: async () => ({ characteristics: [{ uuid: WRITE, properties: { write: true } }, { uuid: NOTIFY }] }),
    getDeviceInfo: () => ({ platform: 'ios' }),
    getBLEMTU: async () => ({ mtu }),
    getRandomValues: async () => ({ randomValues: new ArrayBuffer(128) }),
    notifyBLECharacteristicValueChange: vi.fn().mockResolvedValue({}),
    onBLECharacteristicValueChange(callback: typeof receive) { receive = callback },
    offBLECharacteristicValueChange: vi.fn(),
    writeBLECharacteristicValue: vi.fn(async () => {
      const metadata = { serviceId: SERVICE, characteristicId: NOTIFY }
      receive({ ...metadata, deviceId: 'other', value: Uint8Array.of(0xA2, 0xB2, 0, 1, 1).buffer })
      receive({ ...metadata, deviceId: device.id, value: Uint8Array.of(0xA2, 0xB2, 0, 1, 3).buffer })
    }),
  }
  vi.stubGlobal('wx', api)
  return api
}

afterEach(() => vi.unstubAllGlobals())

it('deduplicates supported advertisements without connecting', () => {
  const result = candidates([
    { deviceId: 'selected', localName: 'AmiiboLink' },
    { deviceId: 'selected', name: 'amiibolink' },
    { deviceId: 'unknown', name: 'headphones' },
  ])
  expect(result).toEqual([device])
})

it('drops unrelated notifications and reconnects on the next operation', async () => {
  const api = adapter()
  for (let i = 0; i < 2; i++)
    await expect(connect(device, true, chain => chain.identify())).resolves.toMatchObject({ mode: 'readWrite' })
  expect(api.createBLEConnection).toHaveBeenCalledTimes(2)
  expect(api.offBLECharacteristicValueChange).toHaveBeenCalledTimes(2)
  expect(api.closeBLEConnection).toHaveBeenCalledTimes(2)
  expect(api.closeBluetoothAdapter).toHaveBeenCalledTimes(2)
})

it('refuses undersized transfers before writing and releases the adapter', async () => {
  const api = adapter(23)
  await expect(connect(device, true, chain => chain.identify())).rejects.toThrow('MTU')
  expect(api.writeBLECharacteristicValue).not.toHaveBeenCalled()
  expect(api.closeBLEConnection).toHaveBeenCalledWith({ deviceId: device.id })
  expect(api.closeBluetoothAdapter).toHaveBeenCalledOnce()
})

it('releases the device on failure', async () => {
  const api = adapter()
  await expect(connect(device, false, () => Promise.reject(new Error('Failed')))).rejects.toThrow('Failed')
  expect(api.closeBLEConnection).toHaveBeenCalledOnce()
  expect(api.closeBluetoothAdapter).toHaveBeenCalledOnce()
})
