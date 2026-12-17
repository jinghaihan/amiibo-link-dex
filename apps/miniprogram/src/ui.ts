import type { SavedKeychain } from '@amiibo-link/bluetooth'
import type { Locale } from '@amiibo-link/data'
import { languages, messages, preferredLocale } from '@amiibo-link/data'

export type Tap = WechatMiniprogram.TouchEvent
export const locales = Object.keys(languages) as Locale[]
const devicesStorage = 'dex.devices'
const selectedStorage = 'dex.selected'

const prompts = {
  'zh-Hans': { chooseFile: '从微信聊天选择 amiibo 文件', chooseMode: '选择工作模式', notFound: '未发现新设备，请唤醒钥匙扣后重试。' },
  'zh-Hant': { chooseFile: '從微信聊天選擇 amiibo 檔案', chooseMode: '選擇工作模式', notFound: '找不到新裝置，請喚醒鑰匙扣後重試。' },
  'en': { chooseFile: 'Select an amiibo file from a chat', chooseMode: 'Select a mode', notFound: 'No new devices found. Wake the keychain and try again.' },
  'ja': { chooseFile: 'チャットから amiibo ファイルを選択', chooseMode: 'モードを選択', notFound: '新しいデバイスが見つかりません。キーホルダーを起動して再試行してください。' },
  'ko': { chooseFile: '채팅에서 amiibo 파일 선택', chooseMode: '모드 선택', notFound: '새 기기를 찾지 못했습니다. 키링을 켜고 다시 시도하세요.' },
}

export function preferences() {
  const stored = wx.getStorageSync('dex.language')
  const infoApp = wx.getAppBaseInfo()
  const locale = locales.includes(stored) ? stored as Locale : preferredLocale(null, [(infoApp.language || 'zh-Hans').replace(/_/g, '-')])
  const info = wx.getWindowInfo()
  const capsule = wx.getMenuButtonBoundingClientRect()
  let theme = wx.getStorageSync('dex.theme')
  if (theme !== 'light' && theme !== 'dark') {
    theme = infoApp.theme === 'dark' ? 'dark' : 'light'
    wx.setStorageSync('dex.theme', theme)
  }
  const { drops, rewardNotes, acnh, ...text } = messages[locale]
  return {
    locale,
    theme,
    contrast: theme === 'dark' ? 'light' : 'dark',
    text: { ...text, ...prompts[locale], item: drops.item },
    top: capsule.top || info.statusBarHeight + 4,
    nav: capsule.height || 32,
    inset: capsule.left ? Math.max(94, info.windowWidth - capsule.left + 8) : 100,
    bottom: Math.max(10, info.screenHeight - (info.safeArea?.bottom ?? info.screenHeight)),
  }
}

export function updateBar(theme: string) {
  wx.setNavigationBarColor({ frontColor: theme === 'dark' ? '#ffffff' : '#000000', backgroundColor: theme === 'dark' ? '#000000' : '#ffffff' })
}

export function back() {
  if (getCurrentPages().length > 1)
    wx.navigateBack()
  else
    wx.reLaunch({ url: '/pages/catalog/index' })
}

export function savedDevices(): SavedKeychain[] {
  const stored: unknown = wx.getStorageSync(devicesStorage)
  return Array.isArray(stored) ? stored.filter((item): item is SavedKeychain => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string')) : []
}

export function selectedDeviceIndex(devices: SavedKeychain[]) {
  if (!devices.length)
    return 0
  const id: unknown = wx.getStorageSync(selectedStorage)
  const index = typeof id === 'string' ? devices.findIndex(item => item.id === id) : -1
  return index === -1 ? 0 : index
}

export function saveDevices(devices: SavedKeychain[], preferredId?: string) {
  const normalized = devices.map(({ id, name }) => ({ id, name }))
  wx.setStorageSync(devicesStorage, normalized)
  const index = preferredId ? Math.max(0, normalized.findIndex(item => item.id === preferredId)) : selectedDeviceIndex(normalized)
  wx.setStorageSync(selectedStorage, normalized[index]?.id ?? '')
  return { devices: normalized, selected: index }
}

export function selectDeviceId(id: string) {
  wx.setStorageSync(selectedStorage, id)
}

export function selectedDevice() {
  const devices = savedDevices()
  return devices[selectedDeviceIndex(devices)] ?? null
}

export function openDevices(key?: string, mode: 'import' | 'write' = 'import') {
  wx.navigateTo({ url: `/pages/devices/index${key === undefined ? '' : `?${mode}=1&key=${encodeURIComponent(key)}`}` })
}
