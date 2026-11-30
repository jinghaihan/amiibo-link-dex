import { afterEach, describe, expect, it, vi } from 'vitest'

function bluetoothDevice(id: string) {
  const reader = { startNotifications: vi.fn().mockResolvedValue(undefined) }
  return Object.assign(new EventTarget(), {
    id,
    name: `amiibolink-${id}`,
    gatt: {
      connect: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn(),
      getPrimaryService: vi.fn().mockResolvedValue({
        getCharacteristic: vi.fn().mockResolvedValue(reader),
      }),
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('keychain selection', () => {
  it('filters the first chooser and reuses the chosen device after a disconnect', async () => {
    const selected = bluetoothDevice('first')
    const requestDevice = vi.fn().mockResolvedValue(selected)
    vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
    const { connectKeychain } = await import('../src/bluetooth/keychain')
    const onDisconnect = vi.fn()

    const first = await connectKeychain(onDisconnect)
    expect(first.id).toBe('first')
    expect(requestDevice).toHaveBeenCalledWith(expect.objectContaining({
      filters: expect.arrayContaining([{ namePrefix: 'omllbolink' }]),
    }))
    selected.dispatchEvent(new Event('gattserverdisconnected'))
    expect(onDisconnect).toHaveBeenCalledOnce()

    const reconnected = await connectKeychain(onDisconnect)
    expect(reconnected.id).toBe('first')
    expect(selected.gatt.connect).toHaveBeenCalledTimes(2)
    expect(requestDevice).toHaveBeenCalledOnce()
  })

  it('opens the chooser again if the previous device cannot reconnect', async () => {
    const first = bluetoothDevice('first')
    const next = bluetoothDevice('next')
    const requestDevice = vi.fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(next)
    vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
    const { connectKeychain } = await import('../src/bluetooth/keychain')

    const connected = await connectKeychain(() => {})
    first.dispatchEvent(new Event('gattserverdisconnected'))
    first.gatt.connect.mockRejectedValueOnce(new Error('Device is out of range'))

    const replacement = await connectKeychain(() => {})
    expect(connected.id).toBe('first')
    expect(replacement.id).toBe('next')
    expect(first.gatt.disconnect).toHaveBeenCalledOnce()
    expect(requestDevice).toHaveBeenCalledTimes(2)
  })
})
