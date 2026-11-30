import { ecb } from '@noble/ciphers/aes.js'
import { tagBytes } from '../domain/dump'

export type Protocol = 'v1' | 'v2'
export type Exchange = (frame: Uint8Array<ArrayBuffer>, acknowledgment: number) => Promise<void>
const prefix = new Uint8Array([0x4B, 0x47, 0x46, 0x5F, 0x41, 0x4D, 0x49, 0x4C, 7, 231, 4, 6, 10, 42])
const frame = (...values: number[]) => Uint8Array.from(values)

function cipher(first: number, second: number) {
  const key = new Uint8Array(16)
  key.set(prefix)
  key.set([first, second], 14)
  return ecb(key, { disablePadding: true })
}

export function encodePacket(data: Uint8Array, protocol: Protocol): Uint8Array<ArrayBuffer> {
  if (protocol === 'v1')
    return Uint8Array.from(data)
  const seed = crypto.getRandomValues(new Uint8Array(2))
  const padded = new Uint8Array(Math.ceil(data.length / 16) * 16)
  padded.set(data)
  const encrypted = cipher(seed[0]!, seed[1]!).encrypt(padded)
  const packet = new Uint8Array(4 + encrypted.length)
  packet.set([seed[0]!, seed[1]!, encrypted.length, data.length])
  packet.set(encrypted, 4)
  return packet
}

export function acknowledgment(packet: Uint8Array, protocol: Protocol): number | undefined {
  if (protocol === 'v1')
    return packet.length >= 2 ? (packet[0]! << 8) | packet[1]! : undefined
  if (packet.length < 20)
    return undefined
  const [first, second, length, clearLength] = packet
  if (length! % 16 || length! + 4 !== packet.length || clearLength! < 2 || clearLength! > length!)
    return undefined
  const decoded = cipher(first!, second!).decrypt(packet.subarray(4))
  return (decoded[0]! << 8) | decoded[1]!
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
