import type { Exchange, Protocol } from './protocol'
import { acknowledgment, encodePacket } from './protocol'

const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
const WRITE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
const NOTIFY = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
const names = ['amiibolink', 'omllbolink', 'amiibobox', 'nfcbox']
const failures = new Set([0xCBBC, 0xCBA1, 0xDDBC])

export interface Keychain {
  id: string
  name: string
  disconnect: () => void
  send: (protocol: Protocol) => Exchange
}

export async function connectKeychain(onDisconnect: () => void): Promise<Keychain> {
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [SERVICE] }, ...names.map(name => ({ name }))],
    optionalServices: [SERVICE],
  })
  const gatt = device.gatt
  if (!gatt)
    throw new Error('GATT is unavailable')
  try {
    await gatt.connect()
    const service = await gatt.getPrimaryService(SERVICE)
    const [writer, reader] = await Promise.all([service.getCharacteristic(WRITE), service.getCharacteristic(NOTIFY)])
    await reader.startNotifications()
    device.addEventListener('gattserverdisconnected', onDisconnect, { once: true })
    return {
      id: device.id,
      name: device.name || 'AmiiboLink',
      disconnect: () => gatt.disconnect(),
      send: protocol => async (data, expected) => {
        const packet = encodePacket(data, protocol)
        const listeners = new AbortController()
        let timer: ReturnType<typeof setTimeout> | undefined
        const reply = new Promise<void>((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Keychain reply timed out')), 5_000)
          device.addEventListener('gattserverdisconnected', () => reject(new Error('Keychain disconnected')), { signal: listeners.signal })
          reader.addEventListener('characteristicvaluechanged', () => {
            const value = reader.value
            if (!value)
              return
            const code = acknowledgment(new Uint8Array(value.buffer, value.byteOffset, value.byteLength), protocol)
            if (code === expected)
              resolve()
            else if (code !== undefined && failures.has(code))
              reject(new Error(`Keychain rejected the transfer (${code.toString(16)})`))
          }, { signal: listeners.signal })
        })
        try {
          const write = writer.properties.write
            ? writer.writeValueWithResponse(packet)
            : writer.writeValueWithoutResponse(packet)
          await Promise.all([reply, write])
        }
        finally {
          clearTimeout(timer)
          listeners.abort()
        }
      },
    }
  }
  catch (error) {
    gatt.disconnect()
    throw error
  }
}
