import type { Figure } from '@amiibo-link/core'
import { TAG_BYTES } from '@amiibo-link/core'

// Tag layout and authentication follow amiitool. The blank tag template follows amiitool-rs.
// https://github.com/socram8888/amiitool and https://github.com/TheDrawingCoder-Gamer/amiitool-rs
const layout = [
  [0x008, 0x000, 0x008],
  [0x080, 0x008, 0x020],
  [0x010, 0x028, 0x024],
  [0x0A0, 0x04C, 0x168],
  [0x034, 0x1B4, 0x020],
  [0x000, 0x1D4, 0x008],
  [0x054, 0x1DC, 0x02C],
  [0x208, 0x208, 0x014],
] as const

function concat(...blocks: ArrayLike<number>[]) {
  const result = new Uint8Array(blocks.reduce((size, block) => size + block.length, 0))
  let offset = 0
  for (const block of blocks) {
    result.set(block, offset)
    offset += block.length
  }
  return result
}

function toTagBytes(bytes: Uint8Array) {
  const result = new Uint8Array(TAG_BYTES)
  for (const [tag, internal, length] of layout)
    result.set(bytes.subarray(internal, internal + length), tag)
  return result
}

async function mac(rawKey: Uint8Array<ArrayBuffer>, ...bytes: ArrayLike<number>[]) {
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, concat(...bytes)))
}

async function derive(baseKey: Uint8Array<ArrayBuffer>, internal: Uint8Array) {
  const seed = new Uint8Array(64)
  seed.set(internal.subarray(0x029, 0x02B), 0)
  seed.set(internal.subarray(0x1D4, 0x1DC), 16)
  seed.set(internal.subarray(0x1D4, 0x1DC), 24)
  seed.set(internal.subarray(0x1E8, 0x208), 32)
  const label = baseKey.subarray(16, 30)
  const labelEnd = label.indexOf(0)
  const magicLength = baseKey[31]
  if (magicLength > 16)
    throw new Error('Invalid key data')
  const maskedSalt = seed.slice(32).map((byte, index) => byte ^ baseKey[48 + index])
  const prepared = concat(
    labelEnd === -1 ? label : label.subarray(0, labelEnd),
    [0],
    seed.subarray(0, 16 - magicLength),
    baseKey.subarray(32, 32 + magicLength),
    seed.subarray(16, 32),
    maskedSalt,
  )
  const secret = baseKey.subarray(0, 16)
  const [aes, authentication] = await Promise.all([
    mac(secret, [0, 0], prepared),
    mac(secret, [0, 1], prepared),
  ])
  return { aesKey: aes.subarray(0, 16), iv: aes.subarray(16), hmacKey: authentication.subarray(0, 16) }
}

type DerivedKey = Awaited<ReturnType<typeof derive>>

async function crypt(dataKey: DerivedKey, internal: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', dataKey.aesKey, 'AES-CTR', false, ['encrypt'])
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-CTR', counter: dataKey.iv, length: 128 }, key, internal.subarray(0x02C, 0x1B4))
  const result = internal.slice()
  result.set(new Uint8Array(encrypted), 0x02C)
  return result
}

async function signatures(plain: Uint8Array, dataKey: DerivedKey, tagKey: DerivedKey) {
  const identity = plain.subarray(0x1D4, 0x208)
  const tag = await mac(tagKey.hmacKey, identity)
  const data = await mac(dataKey.hmacKey, plain.subarray(0x029, 0x1B4), tag, identity)
  return { tag, data }
}

const keyHash = '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e'
let retailKey: Uint8Array<ArrayBuffer> | undefined

export function canGenerate(figure: Pick<Figure, 'id'>) {
  // Amiibo IDs ending in 03 use the 2 KiB NTAG I2C Plus format.
  return /^[\da-f]{14}02$/i.test(figure.id)
}

async function loadKey() {
  if (retailKey)
    return retailKey
  const url = new URL('key_retail.bin', new URL(import.meta.env.BASE_URL, document.baseURI))
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
    throw new Error('The amiibo key file is unavailable')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length !== 160)
    throw new Error('Invalid amiibo key file size')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== keyHash)
    throw new Error('Invalid amiibo key file')
  retailKey = bytes
  return bytes
}

function fromHex(hex: string) {
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], pair => Number.parseInt(pair, 16))
}

async function savedUid(figure: Pick<Figure, 'id' | 'variant'>) {
  const storageKey = `dex.uid:${figure.id.toLowerCase()}:${(figure.variant || '00000000').toLowerCase()}`
  const getOrCreate = () => {
    const stored = localStorage.getItem(storageKey)
    if (stored !== null) {
      if (!/^04[\da-f]{12}$/i.test(stored))
        throw new Error('Invalid saved amiibo UID')
      return fromHex(stored)
    }
    const uid = crypto.getRandomValues(new Uint8Array(7))
    uid[0] = 0x04
    localStorage.setItem(storageKey, Array.from(uid, byte => byte.toString(16).padStart(2, '0')).join(''))
    return uid
  }
  // Two tabs generating the same figure for the first time must share one UID.
  return navigator.locks ? navigator.locks.request(storageKey, getOrCreate) : getOrCreate()
}

export async function generateDump(figure: Pick<Figure, 'id' | 'variant'>) {
  if (!canGenerate(figure) || (figure.variant && !/^[\da-f]{8}$/i.test(figure.variant)))
    throw new Error('Unsupported amiibo tag format')
  const key = await loadKey()
  const uid = await savedUid(figure)
  const [u0, u1, u2, u3, u4, u5, u6] = uid
  const plain = new Uint8Array(TAG_BYTES)
  plain.set([u0, u1, u2, 0x88 ^ u0 ^ u1 ^ u2, u3, u4, u5, u6], 0x1D4)
  plain.set([u3 ^ u4 ^ u5 ^ u6, 0x48, 0, 0, 0xF1, 0x10, 0xFF, 0xEE], 0)
  plain[0x028] = 0xA5
  plain.set([0x01, 0, 0x0F, 0xBD], 0x208)
  plain[0x20F] = 0x04
  plain[0x210] = 0x5F
  plain.set([0xAA ^ u1 ^ u3, 0x55 ^ u2 ^ u4, 0xAA ^ u3 ^ u5, 0x55 ^ u4 ^ u6, 0x80, 0x80], 0x214)
  plain.set(fromHex(figure.id), 0x1DC)
  if (figure.variant)
    plain.set(fromHex(figure.variant), 0x1E4)
  plain.set(crypto.getRandomValues(new Uint8Array(32)), 0x1E8)
  const [dataKey, tagKey] = await Promise.all([
    derive(key.subarray(0, 80), plain),
    derive(key.subarray(80), plain),
  ])
  const [packed, { tag, data }] = await Promise.all([crypt(dataKey, plain), signatures(plain, dataKey, tagKey)])
  packed.set(tag, 0x1B4)
  packed.set(data, 0x008)
  return toTagBytes(packed)
}
