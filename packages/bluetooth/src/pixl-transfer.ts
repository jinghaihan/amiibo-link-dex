import { dumpIdentity, TAG_2K_BYTES } from '@amiibo-link/core/dump'

export type FileExchange = (packet: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>

export type Sha256 = (bytes: Uint8Array) => Promise<Uint8Array>
export type Progress = (done: number, total: number) => void

function filePacket(command: number, ...payload: number[]) {
  return Uint8Array.of(command, 0, 0, 0, ...payload)
}

export async function writePixlDump(file: Uint8Array, exchange: FileExchange, progress: Progress, sha256: Sha256) {
  const tag = dumpIdentity(file)
  if (file.length !== TAG_2K_BYTES || !tag)
    throw new Error('Invalid NTAG I2C Plus 2K dump')

  const digest = await sha256(file)
  const suffix = Array.from(digest.subarray(0, 8), byte => byte.toString(16).padStart(2, '0')).join('')
  const filename = `${tag.id}-${suffix}.bin`
  // The path only contains ASCII literals and hex digits.
  const path = Array.from(`E:/amiibo/${filename}`, char => char.charCodeAt(0))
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
