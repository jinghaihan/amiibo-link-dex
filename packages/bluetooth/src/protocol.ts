import { tagBytes } from '@amiibo-link/core/dump'
import { ecb } from '@noble/ciphers/aes.js'

export type Protocol = 'v1' | 'v2'
export type DeviceMode = 'infiniteManual' | 'sequential' | 'readWrite' | 'infiniteAuto'
export type Exchange = (frame: Uint8Array<ArrayBuffer>, acknowledgment: number) => Promise<void>
export type RandomBytes = (length: number) => Uint8Array
type ProbeExchange = (frame: Uint8Array<ArrayBuffer>, matches: (reply: Uint8Array) => boolean) => Promise<Uint8Array>
const prefix = new Uint8Array([0x4B, 0x47, 0x46, 0x5F, 0x41, 0x4D, 0x49, 0x4C, 7, 231, 4, 6, 10, 42])
const frame = (...values: number[]) => Uint8Array.from(values)
const modes = [undefined, 'infiniteManual', 'sequential', 'readWrite', 'infiniteAuto'] as const

function cipher(first: number, second: number) {
  const key = new Uint8Array(16)
  key.set(prefix)
  key.set([first, second], 14)
  return ecb(key, { disablePadding: true })
}

export function encodePacket(data: Uint8Array, protocol: Protocol, randomBytes: RandomBytes): Uint8Array<ArrayBuffer> {
  if (protocol === 'v1')
    return Uint8Array.from(data)
  const seed = randomBytes(2)
  const padded = new Uint8Array(Math.ceil(data.length / 16) * 16)
  padded.set(data)
  const encrypted = cipher(seed[0]!, seed[1]!).encrypt(padded)
  const packet = new Uint8Array(4 + encrypted.length)
  packet.set([seed[0]!, seed[1]!, encrypted.length, data.length])
  packet.set(encrypted, 4)
  return packet
}

export function decodePacket(packet: Uint8Array, protocol: Protocol): Uint8Array | undefined {
  if (protocol === 'v1')
    return packet.length >= 2 ? packet : undefined
  if (packet.length < 20)
    return undefined
  const [first, second, length, clearLength] = packet
  const end = 4 + length!
  // Some Pixl.js firmware sends the full 32-byte data field with zero padding.
  const fixedLength = packet.length === 36 && packet.subarray(end).every(byte => byte === 0)
  if (length! % 16 || end > packet.length || (end !== packet.length && !fixedLength) || clearLength! < 2 || clearLength! > length!)
    return undefined
  return cipher(first!, second!).decrypt(packet.subarray(4, end)).subarray(0, clearLength)
}

export function acknowledgment(packet: Uint8Array, protocol: Protocol): number | undefined {
  const decoded = decodePacket(packet, protocol)
  return decoded && ((decoded[0]! << 8) | decoded[1]!)
}

export function reportedMode(payload: Uint8Array): DeviceMode | undefined {
  const versionLength = payload[2]
  if (payload[0] !== 0xA2 || payload[1] !== 0xB2 || versionLength === undefined)
    return undefined
  const modeField = 3 + versionLength
  return payload[modeField] === 1 ? modes[payload[modeField + 1] ?? 0] : undefined
}

export async function identifyAmiiboLink(exchange: ProbeExchange, randomBytes: RandomBytes, preferred?: Protocol) {
  const protocols: Protocol[] = preferred === 'v2' ? ['v2', 'v1'] : ['v1', 'v2']
  // Older firmware may answer only the transfer handshake, before any data is sent.
  const probes = [
    { request: frame(0xA2, 0xB2), response: 0xA2B2 },
    { request: frame(0xA0, 0xB0), response: 0xB0A0 },
  ]
  for (const { request, response } of probes) {
    const matches = (bytes: Uint8Array) => acknowledgment(bytes, 'v2') === response || acknowledgment(bytes, 'v1') === response
    for (const protocol of protocols) {
      const reply = await exchange(encodePacket(request, protocol, randomBytes), matches).catch(() => undefined)
      if (reply) {
        const detected: Protocol = acknowledgment(reply, 'v2') === response ? 'v2' : 'v1'
        const decoded = decodePacket(reply, detected)
        return { protocol: detected, mode: decoded && reportedMode(decoded) }
      }
    }
  }
  throw new Error('The keychain did not answer an AmiiboLink probe')
}

export async function setDeviceMode(mode: DeviceMode, exchange: Exchange) {
  await exchange(frame(0xA1, 0xB1, modes.indexOf(mode)), 0xB1A1)
}

export function resetKeychain(exchange: Exchange) {
  return exchange(frame(0xA3, 0xB3), 0xA3B3)
}

export async function writeTag(file: Uint8Array, exchange: Exchange, progress: (done: number, total: number) => void) {
  const data = tagBytes(file)
  await exchange(frame(0xA0, 0xB0), 0xB0A0)
  await exchange(frame(0xAC, 0xAC, 0, 4, 0, 0, 2, 0x1C), 0xCACA)
  await exchange(frame(0xAB, 0xAB, 2, 0x1C), 0xBABA)
  for (let offset = 0, seq = 0; offset < data.length; offset += 150, seq++) {
    const chunk = data.subarray(offset, offset + 150)
    await exchange(frame(0xDD, 0xAA, 0, chunk.length, ...chunk, 0, seq), 0xAADD)
    progress(offset + chunk.length, data.length)
  }
  await exchange(frame(0xBC, 0xBC), 0xCBCB)
  await exchange(frame(0xCC, 0xDD), 0xDDCC)
}
