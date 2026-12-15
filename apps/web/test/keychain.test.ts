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
  it('filters the chooser and reconnects a device only when explicitly selected', async () => {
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

    const reconnected = await connectKeychain(onDisconnect, first)
    expect(reconnected.id).toBe('first')
    expect(selected.gatt.connect).toHaveBeenCalledTimes(2)
    expect(requestDevice).toHaveBeenCalledOnce()
  })

  it('opens the chooser when writing without a management selection', async () => {
    const first = bluetoothDevice('first')
    const next = bluetoothDevice('next')
    const requestDevice = vi.fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(next)
    vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
    const { connectKeychain } = await import('../src/bluetooth/keychain')

    await connectKeychain(() => {})
    first.dispatchEvent(new Event('gattserverdisconnected'))

    const replacement = await connectKeychain(() => {})
    expect(replacement.id).toBe('next')
    expect(first.gatt.connect).toHaveBeenCalledOnce()
    expect(requestDevice).toHaveBeenCalledTimes(2)
  })

  it('reopens the chooser with the saved name when the browser session has changed', async () => {
    const selected = bluetoothDevice('new-id')
    const requestDevice = vi.fn().mockResolvedValue(selected)
    vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
    const { connectKeychain } = await import('../src/bluetooth/keychain')
    const connection = await connectKeychain(() => {}, { id: 'previous-id', name: 'amiibolink-original' })

    expect(connection.id).toBe('new-id')
    expect(requestDevice).toHaveBeenCalledWith(expect.objectContaining({
      filters: [{ name: 'amiibolink-original' }],
    }))
  })
})
