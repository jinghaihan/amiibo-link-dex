import { createDumpGenerator } from '@amiibo-link/core'
import { ctr } from '@noble/ciphers/aes.js'
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'

declare const __KEY_RETAIL_HEX__: string

const keyHash = '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e'
let retailKey: Uint8Array<ArrayBuffer> | undefined

function fromHex(hex: string) {
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], pair => Number.parseInt(pair, 16))
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

async function loadKey() {
  if (retailKey)
    return retailKey
  const bytes = fromHex(__KEY_RETAIL_HEX__)
  if (bytes.length !== 160)
    throw new Error('Invalid amiibo key file size')
  if (toHex(sha256(bytes)) !== keyHash)
    throw new Error('Invalid amiibo key file')
  retailKey = bytes
  return bytes
}

export const generateDump = createDumpGenerator({
  loadKey,
  async randomBytes(length) {
    const { randomValues } = await wx.getRandomValues({ length })
    return new Uint8Array(randomValues)
  },
  getItem(key) {
    const stored: unknown = wx.getStorageSync(key)
    return typeof stored === 'string' && stored.length > 0 ? stored : null
  },
  setItem: (key, value) => wx.setStorageSync(key, value),
  hmac: async (rawKey, data) => new Uint8Array(hmac(sha256, rawKey, data)),
  encrypt: async (aesKey, counter, data) => new Uint8Array(ctr(aesKey, counter).encrypt(data)),
})
