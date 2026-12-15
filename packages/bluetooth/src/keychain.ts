import type { FileExchange, Progress, Sha256 } from './pixl-transfer'
import type { DeviceMode, Protocol, RandomBytes } from './protocol'
import { writePixlDump } from './pixl-transfer'
import { acknowledgment, encodePacket, identifyAmiiboLink, resetKeychain, setDeviceMode, writeTag } from './protocol'

export const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
export const WRITE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
export const NOTIFY = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
export const namePrefixes = ['amiibolink', 'omllbolink', 'amiibobox', 'nfcbox']
const failures = new Set([0xCBBC, 0xCBA1, 0xDDBC])

export interface SavedKeychain {
  id: string
  name: string
}

export function supportsFactoryReset(device: SavedKeychain) {
  return namePrefixes.includes(device.name.toLowerCase())
}

export interface KeychainTransport extends SavedKeychain {
  exchange: (packet: Uint8Array<ArrayBuffer>, matches: (reply: Uint8Array) => boolean, timeout?: number) => Promise<Uint8Array>
  disconnect: () => void
  randomBytes: RandomBytes
  sha256: Sha256
}

export type Keychain = ReturnType<typeof createKeychain>

export function createKeychain(transport: KeychainTransport) {
  const { id, name, exchange, disconnect, randomBytes, sha256 } = transport
  const send = (protocol: Protocol) => async (data: Uint8Array, expected: number) => {
    await exchange(encodePacket(data, protocol, randomBytes), (bytes) => {
      const code = acknowledgment(bytes, protocol)
      if (code !== undefined && failures.has(code))
        throw new Error(`Keychain rejected the transfer (${code.toString(16)})`)
      return code === expected
    })
  }

  const sendFilePacket: FileExchange = packet => exchange(packet, (reply) => {
    if (reply.length < 4 || reply[0] !== packet[0])
      return false
    if (reply[1] !== 0)
      throw new Error(`File Transfer rejected the operation (${reply[1]})`)
    return true
  })

  return {
    id,
    name,
    disconnect,
    identify: (preferred?: Protocol) => identifyAmiiboLink((packet, matches) => exchange(packet, matches, 1_200), randomBytes, preferred),
    async changeMode(mode: DeviceMode, protocol: Protocol) {
      if (mode === 'infiniteAuto' && protocol !== 'v2')
        throw new Error('Unsupported device mode')
      await setDeviceMode(mode, send(protocol))
    },
    async reset(protocol: Protocol) {
      if (protocol !== 'v2' || !supportsFactoryReset(transport))
        throw new Error('Unsupported reset protocol')
      await resetKeychain(send(protocol))
    },
    write: (payload: Uint8Array, protocol: Protocol, progress: Progress) => writeTag(payload, send(protocol), progress),
    writeFile: (file: Uint8Array, progress: Progress) => writePixlDump(file, sendFilePacket, progress, sha256),
  }
}
