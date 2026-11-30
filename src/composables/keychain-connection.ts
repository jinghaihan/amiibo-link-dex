import type { Keychain } from '../bluetooth/keychain'
import type { Protocol } from '../bluetooth/protocol'
import { reactive, shallowRef } from 'vue'
import { connectKeychain } from '../bluetooth/keychain'
import { writeTag } from '../bluetooth/protocol'

const device = shallowRef<Keychain>()
const state = reactive({
  busy: false,
  figureKey: '',
  progress: 0,
  total: 0,
  status: '' as '' | 'protocol' | 'preparing' | 'prepareFailed' | 'writing' | 'written' | 'failed' | 'unsupported',
})

function disconnect() {
  device.value?.disconnect()
  device.value = undefined
}

async function write(key: string, prepare: () => Uint8Array | Promise<Uint8Array>, protocol?: Protocol) {
  if (state.busy)
    return
  Object.assign(state, { figureKey: key, progress: 0, total: 0, status: '' })
  if (!navigator.bluetooth) {
    state.status = 'unsupported'
    return
  }
  state.busy = true
  try {
    const connected = device.value ??= await connectKeychain(() => {
      device.value = undefined
    })
    const preferenceKey = `dex.protocol:${connected.id}`
    const saved = localStorage.getItem(preferenceKey)
    const selected = protocol ?? (saved === 'v1' || saved === 'v2' ? saved : undefined)
    if (!selected) {
      state.status = 'protocol'
      return
    }
    state.status = 'preparing'
    const payload = await prepare()
    state.status = 'writing'
    if (device.value !== connected)
      throw new Error('Keychain disconnected')
    await writeTag(payload, connected.send(selected), (done, total) => {
      state.progress = done
      state.total = total
    })
    localStorage.setItem(preferenceKey, selected)
    state.status = 'written'
  }
  catch (error) {
    if (state.status === 'preparing')
      state.status = 'prepareFailed'
    else
      state.status = error instanceof DOMException && error.name === 'NotFoundError' ? '' : 'failed'
  }
  finally {
    state.busy = false
  }
}

export function useKeychain() {
  return { device, state, disconnect, write }
}
