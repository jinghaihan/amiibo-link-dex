import { dumpIdentity, TAG_2K_BYTES } from '@amiibo-link/core'

export type FileExchange = (packet: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>

function filePacket(command: number, ...payload: number[]) {
  return Uint8Array.of(command, 0, 0, 0, ...payload)
}

export async function writePixlDump(file: Uint8Array, exchange: FileExchange, progress: (done: number, total: number) => void) {
  const tag = dumpIdentity(file)
  if (file.length !== TAG_2K_BYTES || !tag)
    throw new Error('Invalid NTAG I2C Plus 2K dump')

  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(file)))
  const suffix = Array.from(digest.subarray(0, 8), byte => byte.toString(16).padStart(2, '0')).join('')
  const filename = `${tag.id}-${suffix}.bin`
  const path = new TextEncoder().encode(`E:/amiibo/${filename}`)
  // Pixl.js File Transfer sends a little-endian path length and a 32-bit open mode.
  const opened = await exchange(filePacket(0x12, path.length, 0, ...path, 22, 0, 0, 0))
  const handle = opened[4]
  if (handle === undefined)
    throw new Error('The keychain did not return a file handle')

  try {
    // Acknowledge each write before sending the next block.
    for (let offset = 0; offset < file.length; offset += 150) {
      const chunk = file.subarray(offset, offset + 150)
      await exchange(filePacket(0x15, handle, ...chunk))
      progress(offset + chunk.length, file.length)
    }
  }
  catch (error) {
    await exchange(filePacket(0x13, handle)).catch(() => {})
    throw error
  }
  await exchange(filePacket(0x13, handle))
  return filename
}
