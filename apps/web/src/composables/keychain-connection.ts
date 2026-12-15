import type { Keychain, SavedKeychain } from '../bluetooth/keychain'
import type { DeviceMode, Protocol } from '../bluetooth/protocol'
import { TAG_2K_BYTES } from '@amiibo-link/core'
import { computed, reactive, shallowRef } from 'vue'
import { connectKeychain, DeviceSelectionCancelled, selectKeychain, supportsFactoryReset, supportsWebBluetooth } from '../bluetooth/keychain'
import { writePixlDump } from '../bluetooth/pixl-transfer'
import { resetKeychain, setDeviceMode, writeTag } from '../bluetooth/protocol'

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
const device = shallowRef<SavedKeychain>()
const connectedDevice = shallowRef<Keychain>()
const deviceProtocol = shallowRef<Protocol>()
const canResetDevice = computed(() => device.value !== undefined && deviceProtocol.value !== 'v1' && supportsFactoryReset(device.value))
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

function disconnect() {
  const connected = connectedDevice.value
  connectedDevice.value = undefined
  connected?.disconnect()
}

async function connect(saved?: SavedKeychain) {
  disconnect()
  const connected: Keychain = await connectKeychain(() => {
    if (connectedDevice.value === connected)
      connectedDevice.value = undefined
  }, saved)
  connectedDevice.value = connected
  rememberDevice(connected, saved)
  return connected
}

async function connectForWrite(selectAgain: boolean) {
  if (selectAgain)
    return connect()
  try {
    return await connect(device.value)
  }
  catch (error) {
    if (error instanceof DeviceSelectionCancelled || !device.value || !navigator.userActivation?.isActive)
      throw error
    return connect()
  }
}

function rememberDevice(selected: SavedKeychain, saved?: SavedKeychain) {
  const rememberedProtocol = localStorage.getItem(protocolKey(selected.id))
    ?? (saved && localStorage.getItem(protocolKey(saved.id)))
  if (device.value?.id !== selected.id) {
    device.value = { id: selected.id, name: selected.name }
    currentMode.value = undefined
    deviceProtocol.value = rememberedProtocol === 'v1' || rememberedProtocol === 'v2' ? rememberedProtocol : undefined
  }
  const { id, name } = selected
  if (saved && saved.id !== id && rememberedProtocol) {
    localStorage.setItem(protocolKey(id), rememberedProtocol)
    localStorage.removeItem(protocolKey(saved.id))
  }
  saveList([{ id, name }, ...savedKeychains.value.filter(item => item.id !== id && item.id !== saved?.id)])
}

async function identify(connected: Keychain) {
  const saved = localStorage.getItem(protocolKey(connected.id))
  const info = await connected.identify(saved === 'v1' || saved === 'v2' ? saved : undefined)
  if (connectedDevice.value !== connected)
    throw new Error('Keychain disconnected')
  deviceProtocol.value = info.protocol
  currentMode.value = info.mode
  localStorage.setItem(protocolKey(connected.id), info.protocol)
  return info.protocol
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
    rememberDevice(await selectKeychain(saved), saved)
  }
  catch (error) {
    if (!(error instanceof DeviceSelectionCancelled))
      managerError.value = 'connectionFailed'
  }
  finally {
    disconnect()
    state.busy = false
  }
}

function removeDevice(id: string) {
  if (state.busy)
    return
  if (device.value?.id === id) {
    disconnect()
    device.value = undefined
    deviceProtocol.value = undefined
    currentMode.value = undefined
    if (state.status === 'connect')
      state.status = ''
  }
  localStorage.removeItem(protocolKey(id))
  saveList(savedKeychains.value.filter(item => item.id !== id))
}

async function changeMode(mode: DeviceMode) {
  const selected = device.value
  const previousMode = currentMode.value
  if (state.busy || !selected)
    return
  managerError.value = ''
  changingMode.value = true
  state.busy = true
  try {
    const connected = await connect(selected)
    const protocol = await identify(connected)
    if (mode === 'infiniteAuto' && protocol !== 'v2')
      throw new Error('Unsupported device mode')
    await setDeviceMode(mode, connected.send(protocol))
    currentMode.value = mode
  }
  catch {
    currentMode.value = previousMode
    managerError.value = 'modeFailed'
  }
  finally {
    disconnect()
    changingMode.value = false
    state.busy = false
  }
}

async function factoryReset(id: string) {
  const selected = device.value
  if (state.busy || !canResetDevice.value || selected?.id !== id)
    return false
  state.busy = true
  resettingDevice.value = true
  managerError.value = ''
  try {
    const connected = await connect(selected)
    if (await identify(connected) !== 'v2')
      throw new Error('Unsupported reset protocol')
    await resetKeychain(connected.send('v2'))
    return true
  }
  catch {
    return false
  }
  finally {
    // Read the mode on the next connection, even if the reset was not acknowledged.
    disconnect()
    currentMode.value = undefined
    resettingDevice.value = false
    state.busy = false
  }
}

async function write(key: string, prepare: Uint8Array | (() => Promise<Uint8Array>)) {
  if (state.busy)
    return
  const selectAgain = state.status === 'connect'
  Object.assign(state, { figureKey: key, deviceFile: '', progress: 0, total: 0, status: '' })
  if (!supportsWebBluetooth()) {
    state.status = 'unsupported'
    return
  }
  const fileTransfer = prepare instanceof Uint8Array && prepare.length === TAG_2K_BYTES
  state.busy = true
  let connected: Keychain | undefined
  try {
    connected = await connectForWrite(selectAgain)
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
    state.status = 'preparing'
    const payload = typeof prepare === 'function' ? await prepare() : prepare
    state.status = 'detecting'
    const selected = await identify(connected)
    state.status = 'writing'
    if (connectedDevice.value !== connected)
      throw new Error('Keychain disconnected')
    await writeTag(payload, connected.send(selected), progress)
    state.status = 'written'
  }
  catch (error) {
    if (error instanceof DeviceSelectionCancelled) {
      state.status = selectAgain ? 'connect' : ''
    }
    else if (!connected) {
      state.status = 'connect'
      console.warn('AmiiboLink connection failed', error)
    }
    else if (state.status === 'detecting') {
      state.status = 'detectionFailed'
    }
    else if (state.status === 'preparing') {
      state.status = 'prepareFailed'
    }
    else if (fileTransfer) {
      state.status = 'fileFailed'
    }
    else {
      deviceProtocol.value = undefined
      state.status = 'failed'
    }
  }
  finally {
    disconnect()
    state.busy = false
  }
}

window.addEventListener('pagehide', disconnect)

export function useKeychain() {
  return { device, connectedDevice, state, write, savedKeychains, deviceProtocol, currentMode, changingMode, managerError, selectDevice, disconnect, removeDevice, changeMode, canResetDevice, resettingDevice, factoryReset }
}
