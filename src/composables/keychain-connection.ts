import type { Keychain } from '../bluetooth/keychain'
import type { Protocol } from '../bluetooth/protocol'
import { reactive, shallowRef } from 'vue'
import { connectKeychain } from '../bluetooth/keychain'
import { writePixlDump } from '../bluetooth/pixl-transfer'
import { writeTag } from '../bluetooth/protocol'
import { TAG_2K_BYTES } from '../domain/dump'

const device = shallowRef<Keychain>()
const state = reactive({
  busy: false,
  figureKey: '',
  deviceFile: '',
  progress: 0,
  total: 0,
  status: '' as '' | 'protocol' | 'preparing' | 'prepareFailed' | 'writing' | 'written' | 'failed' | 'unsupported' | 'connect' | 'fileFailed',
})

function disconnect() {
  device.value?.disconnect()
  device.value = undefined
}

async function write(key: string, prepare: Uint8Array | (() => Promise<Uint8Array>), protocol?: Protocol) {
  if (state.busy)
    return
  Object.assign(state, { figureKey: key, deviceFile: '', progress: 0, total: 0, status: '' })
  if (!navigator.bluetooth) {
    state.status = 'unsupported'
    return
  }
  const fileTransfer = prepare instanceof Uint8Array && prepare.length === TAG_2K_BYTES
  state.busy = true
  try {
    const connected = device.value ??= await connectKeychain(() => {
      device.value = undefined
    })
    const progress = (done: number, total: number) => {
      state.progress = done
      state.total = total
    }
    if (fileTransfer) {
      state.status = 'writing'
      state.deviceFile = await writePixlDump(prepare, connected.sendFilePacket, progress)
      state.status = 'written'
      return
    }
    const preferenceKey = `dex.protocol:${connected.id}`
    const saved = localStorage.getItem(preferenceKey)
    const selected = protocol ?? (saved === 'v1' || saved === 'v2' ? saved : undefined)
    if (!selected) {
      state.status = 'protocol'
      return
    }
    state.status = 'preparing'
    const payload = typeof prepare === 'function' ? await prepare() : prepare
    state.status = 'writing'
    if (device.value !== connected)
      throw new Error('Keychain disconnected')
    await writeTag(payload, connected.send(selected), progress)
    localStorage.setItem(preferenceKey, selected)
    state.status = 'written'
  }
  catch (error) {
    if (state.status === 'preparing') {
      state.status = 'prepareFailed'
    }
    else if (!device.value && error instanceof DOMException && error.name === 'NotFoundError') {
      state.status = ''
    }
    else if (!device.value && error instanceof DOMException && error.name === 'SecurityError') {
      state.status = 'connect'
    }
    else if (fileTransfer) {
      disconnect()
      state.status = 'fileFailed'
    }
    else {
      state.status = 'failed'
    }
  }
  finally {
    state.busy = false
  }
}

export function useKeychain() {
  return { device, state, write }
}
