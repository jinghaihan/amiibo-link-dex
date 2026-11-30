import type { Keychain, SavedKeychain } from '../bluetooth/keychain'
import type { DeviceMode, Protocol } from '../bluetooth/protocol'
import { computed, reactive, shallowRef } from 'vue'
import { connectKeychain, supportsWebBluetooth } from '../bluetooth/keychain'
import { writePixlDump } from '../bluetooth/pixl-transfer'
import { resetKeychain, setDeviceMode, writeTag } from '../bluetooth/protocol'
import { TAG_2K_BYTES } from '../domain/dump'

const storageKey = 'dex.keychains'
const protocolKey = (id: string) => `dex.protocol:${id}`

function getSavedKeychains(): SavedKeychain[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(stored))
      return stored.filter(item => typeof item?.id === 'string' && typeof item?.name === 'string')
  }
  catch {
    // A missing or invalid list should not prevent Bluetooth writes.
  }
  return []
}

const savedKeychains = shallowRef(getSavedKeychains())
const device = shallowRef<Keychain>()
const deviceProtocol = shallowRef<Protocol>()
const canResetDevice = computed(() => deviceProtocol.value === 'v2' && device.value?.supportsFactoryReset === true)
const currentMode = shallowRef<DeviceMode>()
const changingMode = shallowRef(false)
const resettingDevice = shallowRef(false)
const managerError = shallowRef('')
const state = reactive({
  busy: false,
  figureKey: '',
  deviceFile: '',
  progress: 0,
  total: 0,
  status: '' as '' | 'detecting' | 'detectionFailed' | 'preparing' | 'prepareFailed' | 'writing' | 'written' | 'failed' | 'unsupported' | 'connect' | 'fileFailed',
})

function saveList(devices: SavedKeychain[]) {
  savedKeychains.value = devices
  localStorage.setItem(storageKey, JSON.stringify(devices))
}

function clearConnection() {
  device.value = undefined
  deviceProtocol.value = undefined
  currentMode.value = undefined
}

function disconnect() {
  const connected = device.value
  clearConnection()
  connected?.disconnect()
}

async function connect(saved?: SavedKeychain) {
  const connected: Keychain = await connectKeychain(() => {
    if (device.value === connected)
      clearConnection()
  }, saved)
  const previous = device.value
  if (previous?.id !== connected.id)
    previous?.disconnect()
  device.value = connected
  currentMode.value = undefined
  const rememberedProtocol = localStorage.getItem(protocolKey(connected.id))
    ?? (saved && localStorage.getItem(protocolKey(saved.id)))
  deviceProtocol.value = undefined
  const { id, name } = connected
  if (saved && saved.id !== id && rememberedProtocol) {
    localStorage.setItem(protocolKey(id), rememberedProtocol)
    localStorage.removeItem(protocolKey(saved.id))
  }
  saveList([{ id, name }, ...savedKeychains.value.filter(item => item.id !== id && item.id !== saved?.id)])
  return connected
}

async function identify(connected: Keychain) {
  const saved = localStorage.getItem(protocolKey(connected.id))
  const info = await connected.identify(saved === 'v1' || saved === 'v2' ? saved : undefined)
  if (device.value !== connected)
    throw new Error('Keychain disconnected')
  deviceProtocol.value = info.protocol
  currentMode.value = info.mode
  localStorage.setItem(protocolKey(connected.id), info.protocol)
  return info.protocol
}

async function refreshMode() {
  const connected = device.value
  if (!connected || state.busy || currentMode.value)
    return
  state.busy = true
  managerError.value = ''
  try {
    await identify(connected)
  }
  catch {
    managerError.value = 'modeUnavailable'
  }
  finally {
    state.busy = false
  }
}

async function selectDevice(saved?: SavedKeychain) {
  if (state.busy)
    return
  managerError.value = ''
  if (!supportsWebBluetooth()) {
    managerError.value = 'unsupportedBluetooth'
    return
  }
  state.busy = true
  try {
    const connected = await connect(saved)
    await identify(connected).catch(() => {
      managerError.value = 'modeUnavailable'
    })
  }
  catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError'))
      managerError.value = 'connectionFailed'
  }
  finally {
    state.busy = false
  }
}

function removeDevice(id: string) {
  if (state.busy)
    return
  if (device.value?.id === id)
    disconnect()
  localStorage.removeItem(protocolKey(id))
  saveList(savedKeychains.value.filter(item => item.id !== id))
}

async function changeMode(mode: DeviceMode) {
  const connected = device.value
  const protocol = deviceProtocol.value
  if (state.busy || !connected || !protocol)
    return
  managerError.value = ''
  changingMode.value = true
  state.busy = true
  try {
    await setDeviceMode(mode, connected.send(protocol))
    if (device.value === connected) {
      currentMode.value = mode
    }
  }
  catch {
    managerError.value = 'modeFailed'
  }
  finally {
    changingMode.value = false
    state.busy = false
  }
}

async function factoryReset(id: string) {
  const connected = device.value
  if (state.busy || !canResetDevice.value || connected?.id !== id)
    return false
  state.busy = true
  resettingDevice.value = true
  managerError.value = ''
  try {
    await resetKeychain(connected.send('v2'))
    return true
  }
  catch {
    return false
  }
  finally {
    // Read the mode on the next connection, even if the reset was not acknowledged.
    if (device.value === connected)
      disconnect()
    resettingDevice.value = false
    state.busy = false
  }
}

async function write(key: string, prepare: Uint8Array | (() => Promise<Uint8Array>)) {
  if (state.busy)
    return
  Object.assign(state, { figureKey: key, deviceFile: '', progress: 0, total: 0, status: '' })
  if (!supportsWebBluetooth()) {
    state.status = 'unsupported'
    return
  }
  const fileTransfer = prepare instanceof Uint8Array && prepare.length === TAG_2K_BYTES
  state.busy = true
  try {
    const connected = device.value ?? await connect()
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
    state.status = 'detecting'
    const selected = deviceProtocol.value ?? await identify(connected)
    state.status = 'preparing'
    const payload = typeof prepare === 'function' ? await prepare() : prepare
    state.status = 'writing'
    if (device.value !== connected)
      throw new Error('Keychain disconnected')
    await writeTag(payload, connected.send(selected), progress)
    state.status = 'written'
  }
  catch (error) {
    if (state.status === 'detecting') {
      state.status = 'detectionFailed'
    }
    else if (state.status === 'preparing') {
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
      deviceProtocol.value = undefined
      state.status = 'failed'
    }
  }
  finally {
    state.busy = false
  }
}

export function useKeychain() {
  return { device, state, write, savedKeychains, deviceProtocol, currentMode, changingMode, managerError, selectDevice, disconnect, removeDevice, refreshMode, changeMode, canResetDevice, resettingDevice, factoryReset }
}
