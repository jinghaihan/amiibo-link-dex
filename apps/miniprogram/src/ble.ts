import type { Keychain, KeychainTransport, SavedKeychain } from '@amiibo-link/bluetooth'
import { createKeychain, namePrefixes, NOTIFY, SERVICE, WRITE } from '@amiibo-link/bluetooth'
import { sha256 } from '@noble/hashes/sha2.js'

let busy = false

export function candidates(devices: { deviceId: string, name?: string, localName?: string }[]) {
  const found = new Map<string, SavedKeychain>()
  for (const device of devices) {
    const name = device.localName || device.name || ''
    if (namePrefixes.some(prefix => name.toLowerCase().startsWith(prefix)))
      found.set(device.deviceId, { id: device.deviceId, name })
  }
  return [...found.values()]
}

export async function scan(update: (items: SavedKeychain[]) => void, stopped: () => boolean) {
  if (busy)
    throw new Error('Bluetooth busy')
  busy = true
  try {
    await wx.openBluetoothAdapter({})
    if (stopped())
      return
    await wx.startBluetoothDevicesDiscovery({ allowDuplicatesKey: false })
    for (let i = 0; i < 16 && !stopped(); i++) {
      await new Promise(resolve => setTimeout(resolve, 500))
      if (stopped())
        break
      const { devices } = await wx.getBluetoothDevices({})
      if (!stopped())
        update(candidates(devices))
    }
  }
  finally {
    await wx.stopBluetoothDevicesDiscovery({}).catch(() => {})
    await wx.closeBluetoothAdapter({}).catch(() => {})
    busy = false
  }
}

export async function connect<T>(device: SavedKeychain, transfer: boolean, action: (keychain: Keychain) => Promise<T>) {
  if (busy)
    throw new Error('Bluetooth busy')
  busy = true
  const deviceId = device.id
  let connected = false
  try {
    await wx.openBluetoothAdapter({})
    await wx.createBLEConnection({ deviceId, timeout: 8000 })
    connected = true
    const { services } = await wx.getBLEDeviceServices({ deviceId })
    const serviceId = services.find(item => item.uuid.toLowerCase() === SERVICE)?.uuid
    if (!serviceId)
      throw new Error('Missing service')
    const target = { deviceId, serviceId }
    const { characteristics } = await wx.getBLEDeviceCharacteristics(target)
    const writer = characteristics.find(item => item.uuid.toLowerCase() === WRITE)
    const reader = characteristics.find(item => item.uuid.toLowerCase() === NOTIFY)
    if (!writer || !reader)
      throw new Error('Missing characteristics')
    const writeType = writer.properties.writeNoResponse && !writer.properties.writeDefault ? 'writeNoResponse' : 'write'
    if (transfer) {
      if (wx.getDeviceInfo().platform === 'android')
        await wx.setBLEMTU({ deviceId, mtu: 247 }).catch(() => {})
      const { mtu } = await wx.getBLEMTU({ deviceId, writeType })
      // Check before starting a write. Firmware expects each frame in one ATT packet.
      if (!(mtu >= 167))
        throw new Error('Insufficient Bluetooth MTU')
    }
    const pool = new Uint8Array((await wx.getRandomValues({ length: 128 })).randomValues)
    let offset = 0
    await wx.notifyBLECharacteristicValueChange({ ...target, characteristicId: reader.uuid, state: true })
    const exchange: KeychainTransport['exchange'] = async (packet, matches, timeout = 5000) => {
      let timer = 0
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('No reply')), timeout)
      })
      const reply = new Promise<Uint8Array>((resolve, reject) => {
        wx.onBLECharacteristicValueChange((event) => {
          if (event.deviceId !== deviceId || event.serviceId.toLowerCase() !== SERVICE || event.characteristicId.toLowerCase() !== NOTIFY)
            return
          try {
            const bytes = new Uint8Array(event.value)
            if (matches(bytes))
              resolve(bytes)
          }
          catch (error) {
            reject(error)
          }
        })
      })
      try {
        const write = wx.writeBLECharacteristicValue({ ...target, characteristicId: writer.uuid, value: packet.buffer, writeType })
        const [bytes] = await Promise.race([Promise.all([reply, write]), deadline])
        return bytes
      }
      finally {
        clearTimeout(timer)
        wx.offBLECharacteristicValueChange()
      }
    }
    return await action(createKeychain({
      ...device,
      exchange,
      // The enclosing scope owns the connection and closes it after the action.
      disconnect() {},
      randomBytes(length) {
        if (offset + length > pool.length)
          throw new Error('Random byte pool exhausted')
        offset += length
        return pool.slice(offset - length, offset)
      },
      sha256: async bytes => sha256(bytes),
    }))
  }
  finally {
    if (connected)
      await wx.closeBLEConnection({ deviceId }).catch(() => {})
    await wx.closeBluetoothAdapter({}).catch(() => {})
    busy = false
  }
}
