import { describe, expect, it } from 'vitest'
import { acknowledgment, encodePacket, writeTag } from '../src/bluetooth/protocol'
import { dumpIdentity, matchesFigure, tagBytes } from '../src/domain/dump'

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
    expect(encodePacket(data, 'v1')).toEqual(data)
    expect(acknowledgment(data, 'v1')).toBe(0xB0A0)
    const encrypted = encodePacket(data, 'v2')
    expect(encrypted.subarray(2, 4)).toEqual(Uint8Array.of(16, 2))
    expect(acknowledgment(encrypted, 'v2')).toBe(0xB0A0)
    expect(acknowledgment(encrypted.subarray(0, 10), 'v2')).toBeUndefined()
  })
})
