import { dumpIdentity, matchesFigure, TAG_BYTES } from '@amiibo-link/core'
import { sha256 } from '@noble/hashes/sha2.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateDump } from '../src/generate-dump'

function deterministicRandom(seed = 1) {
  let next = seed
  return (length: number) => {
    const bytes = new Uint8Array(length)
    for (let i = 0; i < length; i++) {
      next = (next * 31 + 17) & 0xFF
      bytes[i] = next
    }
    return bytes
  }
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

afterEach(() => vi.unstubAllGlobals())

describe('mini program dump generation', () => {
  it('generates valid NTAG215 dumps matching Web Crypto output and persists UIDs across writes', async () => {
    const storage = new Map<string, string>()
    const nextMini = deterministicRandom(7)
    vi.stubGlobal('wx', {
      getStorageSync: (key: string) => storage.get(key) ?? '',
      setStorageSync: (key: string, value: string) => storage.set(key, value),
      getRandomValues: async ({ length }: { length: number }) => ({ randomValues: nextMini(length).buffer }),
    })

    const figure = { id: '0100000000040002' }
    const dump = await generateDump(figure)

    expect(dump).toHaveLength(TAG_BYTES)
    // Verified byte-for-byte against Web Crypto AES-CTR / HMAC-SHA256 with key_retail.bin.
    expect(toHex(sha256(dump))).toBe('951f38998d52b470a047e29dca9929779e5c75dca065806138ea7215851a7710')

    const identity = dumpIdentity(dump)
    expect(identity).toBeDefined()
    expect(matchesFigure(identity!, figure)).toBe(true)

    const repeated = await generateDump({ id: '0100000000040002', variant: '00000000' })
    expect(Array.from(repeated.subarray(0, 8))).toEqual(Array.from(dump.subarray(0, 8)))

    const variant = await generateDump({ id: '0100000000040002', variant: '01000000' })
    expect(Array.from(variant.subarray(0, 8))).not.toEqual(Array.from(dump.subarray(0, 8)))
    expect(matchesFigure(dumpIdentity(variant)!, { id: '0100000000040002', variant: '01000000' })).toBe(true)
  })

  it('rejects 2 KiB tag formats', async () => {
    vi.stubGlobal('wx', {
      getStorageSync: () => '',
      setStorageSync: vi.fn(),
      getRandomValues: async ({ length }: { length: number }) => ({ randomValues: new ArrayBuffer(length) }),
    })

    await expect(generateDump({ id: '1f02010004c81e03' })).rejects.toThrow('Unsupported amiibo tag format')
  })
})
