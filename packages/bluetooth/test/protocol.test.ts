import { acknowledgment, decodePacket, encodePacket, identifyAmiiboLink, reportedMode, resetKeychain, setDeviceMode, writePixlDump, writeTag } from '@amiibo-link/bluetooth'
import { dumpIdentity, matchesFigure, tagBytes } from '@amiibo-link/core'
import { describe, expect, it } from 'vitest'

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length))
const sha256 = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes)))

describe('amiiboLink write', () => {
  it('keeps the card ID in the raw tag and only sends the 540-byte payload', () => {
    const file = new Uint8Array(572)
    file.set([1, 0, 0, 0, 0, 4, 0, 2, 0x12, 0x34, 0x56, 0x78], 0x54)
    const tag = dumpIdentity(file)!
    expect(tag).toEqual({ id: '0100000000040002', variant: '12345678' })
    expect(matchesFigure(tag, { id: '0100000000040002', variant: '87654321' })).toBe(false)
    expect(matchesFigure(tag, { id: '0100000000040002' })).toBe(true)
    expect(tagBytes(file)).toHaveLength(540)
    expect(dumpIdentity(new Uint8Array(10))).toBeNull()
  })

  it('uses the four payload packets and waits for the final device reply', async () => {
    const frames: number[][] = []
    const replies: number[] = []
    const progress: number[] = []
    await writeTag(new Uint8Array(540), async (frame, reply) => {
      frames.push(Array.from(frame))
      replies.push(reply)
    }, done => progress.push(done))
    expect(frames[0]).toEqual([0xA0, 0xB0])
    expect(frames.slice(3, 7).map(frame => [frame[3], frame.at(-1)])).toEqual([[150, 0], [150, 1], [150, 2], [90, 3]])
    expect(replies).toEqual([0xB0A0, 0xCACA, 0xBABA, 0xAADD, 0xAADD, 0xAADD, 0xAADD, 0xCBCB, 0xDDCC])
    expect(progress).toEqual([150, 300, 450, 540])
  })

  it('rejects a transfer after the device stops responding', async () => {
    const received: number[] = []
    await expect(writeTag(new Uint8Array(540), async (_, reply) => {
      received.push(reply)
      if (reply === 0xAADD)
        throw new Error('timeout')
    }, () => {})).rejects.toThrow('timeout')
    expect(received).not.toContain(0xDDCC)
  })

  it('reads plain replies and AES-wrapped V2 replies', () => {
    const data = Uint8Array.of(0xB0, 0xA0)
    expect(encodePacket(data, 'v1', randomBytes)).toEqual(data)
    expect(acknowledgment(data, 'v1')).toBe(0xB0A0)
    const encrypted = encodePacket(data, 'v2', randomBytes)
    expect(encrypted.subarray(2, 4)).toEqual(Uint8Array.of(16, 2))
    expect(acknowledgment(encrypted, 'v2')).toBe(0xB0A0)
    expect(acknowledgment(encrypted.subarray(0, 10), 'v2')).toBeUndefined()
  })
})

describe('pixl.js 2K file transfer', () => {
  function fixture() {
    const file = Uint8Array.from({ length: 2048 }, (_, index) => index % 256)
    file.set([0x1F, 3, 1, 0, 4, 0xC9, 0x1E, 3], 0x54)
    return file
  }

  it('accepts 2K v3 tags and rejects files whose format byte does not match their size', () => {
    const file = fixture()
    expect(dumpIdentity(file)?.id).toBe('1f03010004c91e03')
    expect(dumpIdentity(file.subarray(0, 540))).toBeNull()
    file[0x5B] = 2
    expect(dumpIdentity(file)).toBeNull()
  })

  it('writes all 2,048 bytes in acknowledged blocks and closes the file', async () => {
    const file = fixture()
    const frames: Uint8Array[] = []
    const progress: number[][] = []
    const name = await writePixlDump(file, async (packet) => {
      frames.push(packet)
      return Uint8Array.of(packet[0]!, 0, 0, 0, 0xA1)
    }, (done, total) => progress.push([done, total]), sha256)
    const open = frames[0]!
    expect(open[0]).toBe(0x12)
    expect(new TextDecoder().decode(open.subarray(6, 6 + open[4]!))).toBe(`E:/amiibo/${name}`)
    const chunks = frames.slice(1, -1)
    expect(chunks.every(packet => packet[0] === 0x15 && packet[4] === 0xA1)).toBe(true)
    expect(chunks.flatMap(packet => [...packet.subarray(5)])).toEqual([...file])
    expect(frames.at(-1)).toEqual(Uint8Array.of(0x13, 0, 0, 0, 0xA1))
    expect(progress.at(-1)).toEqual([2048, 2048])
  })

  it('stops sending payload after a failed reply and closes the file', async () => {
    const commands: number[] = []
    await expect(writePixlDump(fixture(), async (packet) => {
      const command = packet[0]!
      commands.push(command)
      if (command === 0x15)
        throw new Error('write failed')
      return Uint8Array.of(command, 0, 0, 0, 0xA1)
    }, () => {}, sha256)).rejects.toThrow('write failed')
    expect(commands).toEqual([0x12, 0x15, 0x13])
  })
})

describe('keychain device modes', () => {
  it('reads the mode from the version reply, including a padded V2 frame', () => {
    const reply = Uint8Array.of(0xA2, 0xB2, 3, 0x31, 0x2E, 0x30, 1, 3)
    expect(reportedMode(reply)).toBe('readWrite')
    expect(reportedMode(reply.subarray(0, -1))).toBeUndefined()
    const padded = new Uint8Array(36)
    padded.set(encodePacket(reply, 'v2', randomBytes))
    expect(reportedMode(decodePacket(padded, 'v2')!)).toBe('readWrite')
  })

  it('identifies the encrypted protocol from a reply to the plain version query', async () => {
    const reply = Uint8Array.of(0xA2, 0xB2, 1, 49, 1, 4)
    const encrypted = encodePacket(reply, 'v2', randomBytes)
    const result = await identifyAmiiboLink(async (packet, matches) => {
      expect(packet).toEqual(Uint8Array.of(0xA2, 0xB2))
      expect(matches(encrypted)).toBe(true)
      return encrypted
    }, randomBytes)
    expect(result).toEqual({ protocol: 'v2', mode: 'infiniteAuto' })
  })

  it('falls back to the handshake when older firmware cannot report a mode', async () => {
    const reply = Uint8Array.of(0xB0, 0xA0)
    const result = await identifyAmiiboLink(async (packet, matches) => {
      if (packet.length !== 2 || packet[0] !== 0xA0)
        throw new Error('No reply')
      expect(matches(reply)).toBe(true)
      return reply
    }, randomBytes)
    expect(result).toEqual({ protocol: 'v1', mode: undefined })
  })

  it('rejects an unidentified device without sending a mode change or tag payload', async () => {
    const packets: Uint8Array[] = []
    await expect(identifyAmiiboLink(async (packet) => {
      packets.push(packet)
      throw new Error('No reply')
    }, randomBytes)).rejects.toThrow('did not answer')
    expect(packets).toHaveLength(4)
    expect(packets.filter(packet => packet.length === 2)).toEqual([
      Uint8Array.of(0xA2, 0xB2),
      Uint8Array.of(0xA0, 0xB0),
    ])
  })

  it('uses the mode-change command and waits for its acknowledgment', async () => {
    const frames: unknown[] = []
    await setDeviceMode('infiniteAuto', async (command, reply) => {
      frames.push([...command], reply)
    })
    expect(frames).toEqual([[0xA1, 0xB1, 4], 0xB1A1])
  })

  it('sends a single factory-reset command and propagates a missing acknowledgment', async () => {
    const frames: unknown[] = []
    await expect(resetKeychain(async (command, reply) => {
      frames.push([[...command], reply])
      throw new Error('timeout')
    })).rejects.toThrow('timeout')
    expect(frames).toEqual([[[0xA3, 0xB3], 0xA3B3]])
  })
})
