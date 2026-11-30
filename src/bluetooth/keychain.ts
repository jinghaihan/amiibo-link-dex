import type { FileExchange } from './pixl-transfer'
import type { Exchange, Protocol } from './protocol'
import { acknowledgment, encodePacket } from './protocol'

const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
const WRITE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
const NOTIFY = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
const namePrefixes = ['amiibolink', 'omllbolink', 'amiibobox', 'nfcbox']
const failures = new Set([0xCBBC, 0xCBA1, 0xDDBC])
let lastDevice: BluetoothDevice | undefined

export interface Keychain {
  id: string
  name: string
  disconnect: () => void
  send: (protocol: Protocol) => Exchange
  sendFilePacket: FileExchange
}

export async function connectKeychain(onDisconnect: () => void): Promise<Keychain> {
  if (lastDevice) {
    try {
      return await openKeychain(lastDevice, onDisconnect)
    }
    catch {
      lastDevice = undefined
    }
  }

  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [SERVICE] }, ...namePrefixes.map(namePrefix => ({ namePrefix }))],
    optionalServices: [SERVICE],
  })
  const connected = await openKeychain(device, onDisconnect)
  lastDevice = device
  return connected
}

async function openKeychain(device: BluetoothDevice, onDisconnect: () => void): Promise<Keychain> {
  const gatt = device.gatt
  if (!gatt)
    throw new Error('GATT is unavailable')
  try {
    await gatt.connect()
    const service = await gatt.getPrimaryService(SERVICE)
    const [writer, reader] = await Promise.all([service.getCharacteristic(WRITE), service.getCharacteristic(NOTIFY)])
    await reader.startNotifications()
    device.addEventListener('gattserverdisconnected', onDisconnect, { once: true })

    async function exchange(packet: Uint8Array<ArrayBuffer>, matches: (reply: Uint8Array) => boolean) {
      const listeners = new AbortController()
      let timer: ReturnType<typeof setTimeout> | undefined
      const reply = new Promise<Uint8Array>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Keychain reply timed out')), 5_000)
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

    return {
      id: device.id,
      name: device.name || 'AmiiboLink',
      disconnect: () => {
        if (lastDevice === device)
          lastDevice = undefined
        gatt.disconnect()
      },
      send: protocol => async (data, expected) => {
        await exchange(encodePacket(data, protocol), (bytes) => {
          const code = acknowledgment(bytes, protocol)
          if (code !== undefined && failures.has(code))
            throw new Error(`Keychain rejected the transfer (${code.toString(16)})`)
          return code === expected
        })
      },
      sendFilePacket: packet => exchange(packet, (reply) => {
        if (reply.length < 4 || reply[0] !== packet[0])
          return false
        if (reply[1] !== 0)
          throw new Error(`File Transfer rejected the operation (${reply[1]})`)
        return true
      }),
    }
  }
  catch (error) {
    gatt.disconnect()
    throw error
  }
}
