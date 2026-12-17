import type { Figure } from '@amiibo-link/core'
import { dumpIdentity, matchesFigure, TAG_2K_BYTES } from '@amiibo-link/core'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'

const libraryKey = 'dex.files.v1'
const dataKey = (hash: string) => `${libraryKey}.${hash}`
export interface Entry {
  hash: string
  name: string
  size: number
  time: number
  tag: NonNullable<ReturnType<typeof dumpIdentity>>
}

export function library(): Entry[] {
  const saved = wx.getStorageSync(libraryKey)
  return Array.isArray(saved) ? saved : []
}

function uniqueName(name: string, entries: Entry[]) {
  const base = name.trim().replace(/\.bin$/i, '').trim() || 'amiibo'
  const names = new Set(entries.map(file => file.name.toLowerCase()))
  let candidate = `${base}.bin`
  for (let i = 2; names.has(candidate.toLowerCase()); i++)
    candidate = `${base} (${i}).bin`
  return candidate
}

export function importEntry(file: { path: string, name: string, size: number }, figure?: Figure) {
  if (![540, 572, TAG_2K_BYTES].includes(file.size))
    return 'invalidFile'
  const raw = wx.getFileSystemManager().readFileSync(file.path)
  if (typeof raw === 'string' || raw.byteLength !== file.size)
    return 'invalidFile'
  const data = new Uint8Array(raw)
  const tag = dumpIdentity(data)
  if (!tag)
    return 'invalidFile'
  if (figure && !matchesFigure(tag, figure))
    return 'unsupportedFile'
  const hash = bytesToHex(sha256(data))
  const entries = library()
  const duplicate = entries.find(entry => entry.hash === hash)
  if (duplicate) {
    wx.setStorageSync(dataKey(hash), bytesToHex(data))
    return { entry: duplicate, duplicate: true }
  }
  const entry = { hash, tag, size: data.length, name: uniqueName(file.name, entries), time: Date.now() }
  wx.setStorageSync(dataKey(hash), bytesToHex(data))
  try {
    wx.setStorageSync(libraryKey, [entry, ...entries])
  }
  catch (error) {
    wx.removeStorageSync(dataKey(hash))
    throw error
  }
  return { entry, duplicate: false }
}

export function readEntry(entry: Entry, figure?: Figure) {
  const data = hexToBytes(wx.getStorageSync(dataKey(entry.hash)))
  const tag = dumpIdentity(data)
  if (!tag || data.length !== entry.size || bytesToHex(sha256(data)) !== entry.hash || (figure && !matchesFigure(tag, figure)))
    throw new Error('File contents do not match the selected file')
  return data
}

export function renameEntry(hash: string, name: string) {
  const entries = library()
  const file = entries.find(item => item.hash === hash)
  if (file && name.trim()) {
    file.name = uniqueName(name, entries.filter(item => item.hash !== hash))
    wx.setStorageSync(libraryKey, entries)
  }
}

export function removeEntry(hash: string) {
  wx.setStorageSync(libraryKey, library().filter(entry => entry.hash !== hash))
  wx.removeStorageSync(dataKey(hash))
}
