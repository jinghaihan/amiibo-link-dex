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
