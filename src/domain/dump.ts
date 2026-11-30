import type { Figure } from './catalog'

export const TAG_BYTES = 540

export function dumpIdentity(bytes: Uint8Array) {
  if (bytes.length !== TAG_BYTES && bytes.length !== TAG_BYTES + 32)
    return null
  const hex = (start: number, end: number) => Array.from(bytes.subarray(start, end), byte => byte.toString(16).padStart(2, '0')).join('')
  return { id: hex(0x54, 0x5C), variant: hex(0x5C, 0x60) }
}

export function matchesFigure(bytes: Uint8Array, figure: Pick<Figure, 'id' | 'variant'>) {
  const tag = dumpIdentity(bytes)
  return tag?.id === figure.id && (!figure.variant || tag.variant === figure.variant)
}

export function tagBytes(bytes: Uint8Array) {
  if (!dumpIdentity(bytes))
    throw new Error('Invalid NTAG215 dump length')
  return bytes.subarray(0, TAG_BYTES)
}
