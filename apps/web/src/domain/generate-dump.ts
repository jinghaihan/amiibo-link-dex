import { createDumpGenerator } from '@amiibo-link/core'

const keyHash = '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e'
let retailKey: Uint8Array<ArrayBuffer> | undefined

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

export const generateDump = createDumpGenerator({
  loadKey,
  randomBytes: length => crypto.getRandomValues(new Uint8Array(length)),
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  // Serialize the first write of each identity across browser tabs.
  withLock: (key, action) => navigator.locks ? navigator.locks.request(key, action) : action(),
  async hmac(rawKey, data) {
    const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    return new Uint8Array(await crypto.subtle.sign('HMAC', key, data))
  },
  async encrypt(aesKey, counter, data) {
    const key = await crypto.subtle.importKey('raw', aesKey, 'AES-CTR', false, ['encrypt'])
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-CTR', counter, length: 128 }, key, data)
    return new Uint8Array(encrypted)
  },
})
