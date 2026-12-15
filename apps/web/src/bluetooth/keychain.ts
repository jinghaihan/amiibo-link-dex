import type { Keychain, SavedKeychain } from '@amiibo-link/bluetooth'
import { createKeychain, namePrefixes, NOTIFY, SERVICE, WRITE } from '@amiibo-link/bluetooth'

const authorizedDevices = new Map<string, BluetoothDevice>()

export class DeviceSelectionCancelled extends Error {}

export function supportsWebBluetooth() {
  return globalThis.isSecureContext && typeof navigator.bluetooth?.requestDevice === 'function'
}

export async function selectKeychain(saved?: SavedKeychain): Promise<SavedKeychain> {
  const device = await chooseDevice(saved)
  return { id: device.id, name: device.name ?? '' }
}

export async function connectKeychain(onDisconnect: () => void, saved?: SavedKeychain): Promise<Keychain> {
  const device = await chooseDevice(saved)
  try {
    return await openKeychain(device, onDisconnect)
  }
  catch (error) {
    // The peripheral may still be releasing the previous connection. Retry only
    // connection setup, before any AmiiboLink commands or tag data are sent.
    if (!(error instanceof DOMException) || error.name !== 'NetworkError')
      throw error
    await new Promise(resolve => setTimeout(resolve, 500))
    return openKeychain(device, onDisconnect)
  }
}

async function chooseDevice(saved?: SavedKeychain) {
  const remembered = saved && authorizedDevices.get(saved.id)
  if (remembered)
    return remembered
  let device: BluetoothDevice
  try {
    device = await navigator.bluetooth.requestDevice({
      filters: saved?.name
        ? [{ name: saved.name }]
        : [{ services: [SERVICE] }, ...namePrefixes.map(namePrefix => ({ namePrefix }))],
      optionalServices: [SERVICE],
    })
  }
  catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError')
      throw new DeviceSelectionCancelled('Device selection cancelled', { cause: error })
    throw error
  }
  authorizedDevices.set(device.id, device)
  return device
}

async function openKeychain(device: BluetoothDevice, onDisconnect: () => void): Promise<Keychain> {
  const gatt = device.gatt
  if (!gatt)
    throw new Error('GATT is unavailable')
  try {
    await gatt.connect()
    const service = await gatt.getPrimaryService(SERVICE)
    // Some platforms reject concurrent GATT discovery, especially on reconnect.
    const writer = await service.getCharacteristic(WRITE)
    const reader = await service.getCharacteristic(NOTIFY)
    await reader.startNotifications()
    device.addEventListener('gattserverdisconnected', onDisconnect, { once: true })

    async function exchange(packet: Uint8Array<ArrayBuffer>, matches: (reply: Uint8Array) => boolean, timeout = 5_000) {
      const listeners = new AbortController()
      let timer: ReturnType<typeof setTimeout> | undefined
      const reply = new Promise<Uint8Array>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Keychain reply timed out')), timeout)
        device.addEventListener('gattserverdisconnected', () => reject(new Error('Keychain disconnected')), { signal: listeners.signal })
        reader.addEventListener('characteristicvaluechanged', () => {
          const value = reader.value
          if (!value)
            return
          const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
          try {
            if (matches(bytes))
              resolve(Uint8Array.from(bytes))
          }
          catch (error) {
            reject(error)
          }
        }, { signal: listeners.signal })
      })
      try {
        const write = writer.properties.write
          ? writer.writeValueWithResponse(packet)
          : writer.writeValueWithoutResponse(packet)
        const [response] = await Promise.all([reply, write])
        return response
      }
      finally {
        clearTimeout(timer)
        listeners.abort()
      }
    }

    return createKeychain({
      id: device.id,
      name: device.name ?? '',
      disconnect: () => gatt.disconnect(),
      exchange,
      randomBytes: length => crypto.getRandomValues(new Uint8Array(length)),
      sha256: async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes))),
    })
  }
  catch (error) {
    gatt.disconnect()
    throw error
  }
}
