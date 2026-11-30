import type { Figure } from './catalog'

export const TAG_BYTES = 540

function hasDumpLength(bytes: Uint8Array) {
  return bytes.length === TAG_BYTES || bytes.length === TAG_BYTES + 32
}

export function dumpIdentity(bytes: Uint8Array) {
  if (!hasDumpLength(bytes))
    return null
  const hex = (start: number, end: number) => Array.from(bytes.subarray(start, end), byte => byte.toString(16).padStart(2, '0')).join('')
  return { id: hex(0x54, 0x5C), variant: hex(0x5C, 0x60) }
}

export function matchesFigure(tag: NonNullable<ReturnType<typeof dumpIdentity>>, figure: Pick<Figure, 'id' | 'variant'>) {
  return tag.id === figure.id && (!figure.variant || tag.variant === figure.variant)
}

export function tagBytes(bytes: Uint8Array) {
  if (!hasDumpLength(bytes))
    throw new Error('Invalid NTAG215 dump length')
  return bytes.subarray(0, TAG_BYTES)
}
