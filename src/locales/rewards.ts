import type { Locale } from './languages'

interface Reward { en: string, zh: string, enNote?: string, zhNote?: string }
interface RewardPage { url: string, items: Reward[] }

const epona: Reward = {
  en: 'Epona',
  zh: '伊波娜',
  enNote: 'First eligible scan in an area that allows horses',
  zhNote: '在允许骑马的地面首次有效扫描',
}
const twilight: Reward = { en: 'Twilight Set', zh: '黄昏之勇者套装', enNote: 'Rare chest drop', zhNote: '稀有宝箱掉落' }
const twilightMirror: Reward = { en: 'Mirror of Twilight Fabric', zh: '阴影之镜的布料', enNote: 'Rare chest drop', zhNote: '稀有宝箱掉落' }
const totk = 'The Legend of Zelda: Tears of the Kingdom'
const botw = 'The Legend of Zelda: Breath of the Wild'
const totkSource = 'https://zeldawiki.wiki/wiki/Amiibo_in_Tears_of_the_Kingdom'
const botwSource = 'https://amiibo.life/games/switch/the-legend-of-zelda-breath-of-the-wild'

// Traditional Chinese and Japanese item labels follow the game data used by botw-totk-tracker.
const itemNames: Record<string, Partial<Record<Locale, string>>> = {
  'Epona': { 'zh-Hant': '伊波娜', 'ja': 'エポナ' },
  'Twilight Set': { 'zh-Hant': '黃昏之勇者套裝', 'ja': '黄昏の勇者セット' },
  'Mirror of Twilight Fabric': { 'zh-Hant': '陰影之鏡的布料', 'ja': '陰りの鏡の生地' },
  'Champion’s Leathers Fabric': { 'zh-Hant': '新式‧英傑服的布料', 'ja': '新式・英傑の服の生地' },
  'Princess Zelda Fabric': { 'zh-Hant': '薩爾達公主的布料', 'ja': 'ゼルダ姫の生地' },
  'Gerudo-King Fabric': { 'zh-Hant': '格魯德王的布料', 'ja': 'ゲルド王の生地' },
}

const noteNames: Record<string, Partial<Record<Locale, string>>> = {
  'First eligible scan in an area that allows horses': { 'zh-Hant': '在可騎馬的地點首次有效掃描', 'ja': '馬に乗れる場所で初めて読み込んだとき', 'ko': '말을 탈 수 있는 지역에서 처음 스캔할 때' },
  'Rare chest drop': { 'zh-Hant': '稀有寶箱掉落', 'ja': '宝箱からまれに入手', 'ko': '보물 상자에서 낮은 확률로 획득' },
}

export function rewardName(item: Reward, locale: Locale) {
  return locale === 'zh-Hans' ? item.zh : itemNames[item.en]?.[locale] ?? item.en
}

export function rewardNote(item: Reward, locale: Locale) {
  return locale === 'zh-Hans' ? item.zhNote : item.enNote && (noteNames[item.enNote]?.[locale] ?? item.enNote)
}
const twilightRewards = {
  [totk]: { url: totkSource, items: [epona, twilightMirror, twilight] },
  [botw]: { url: botwSource, items: [epona, twilight] },
}
export const rewards: Record<string, Record<string, RewardPage>> = {
  '0100000000040002': twilightRewards,
  '01000000034d0902': twilightRewards,
  '0100000004180902': {
    [totk]: { url: totkSource, items: [{ en: 'Champion’s Leathers Fabric', zh: '新式·英杰服的布料' }] },
  },
  '0101000004190902': {
    [totk]: { url: totkSource, items: [{ en: 'Princess Zelda Fabric', zh: '塞尔达公主的布料' }] },
  },
  '01020100041a0902': {
    [totk]: { url: totkSource, items: [{ en: 'Gerudo-King Fabric', zh: '格鲁德王的布料' }] },
  },
}
