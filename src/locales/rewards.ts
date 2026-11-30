import type { Locale } from './languages'
import bayonettaData from './bayonetta-rewards.json'
import donkeyKongData from './donkey-kong-rewards.json'
import fireEmblemData from './fire-emblem-rewards.json'
import kirbyData from './kirby-rewards.json'
import marioExtrasData from './mario-extras-rewards.json'
import marioKartData from './mario-kart-rewards.json'
import metroidData from './metroid-rewards.json'
import monsterHunterData from './monster-hunter-rewards.json'
import newLeafData from './new-leaf-rewards.json'
import pikminData from './pikmin-rewards.json'
import shovelKnightData from './shovel-knight-rewards.json'
import splatoonData from './splatoon-rewards.json'
import streetFighterData from './street-fighter-rewards.json'
import xenobladeData from './xenoblade-rewards.json'
import yoshiData from './yoshi-rewards.json'
import zeldaExtrasData from './zelda-extras-rewards.json'
import rewardData from './zelda-rewards.json'

type LocalizedNames = Partial<Record<Locale, string>>
interface Reward { name: string, note: string, names?: LocalizedNames }
interface RewardEntry { section: string, items: Reward[] }
interface GameRewards {
  revision: number
  entries: Record<string, RewardEntry>
  names: Record<string, LocalizedNames>
}

const games: Record<string, GameRewards> = {
  'The Legend of Zelda: Breath of the Wild': rewardData.botw,
  'The Legend of Zelda: Tears of the Kingdom': rewardData.totk,
}

const curatedGames: Record<string, {
  url: string
  entries: Record<string, string[]>
  shared?: string[]
  rewards: Record<string, Reward>
}> = {
  ...fireEmblemData,
  ...kirbyData,
  ...marioExtrasData,
  ...marioKartData,
  ...metroidData,
  ...monsterHunterData,
  ...newLeafData,
  ...splatoonData,
  ...xenobladeData,
  ...yoshiData,
  ...donkeyKongData,
  ...pikminData,
  ...streetFighterData,
  ...bayonettaData,
  ...shovelKnightData,
  ...zeldaExtrasData,
}

export function figureRewards(id: string, game: string) {
  const curated = curatedGames[game]
  if (curated) {
    const keys = curated.entries[id]
    if (!keys)
      return undefined
    const items = [...keys, ...(curated.shared ?? [])].map(key => curated.rewards[key]!)
    return { url: curated.url, items }
  }

  const data = games[game]
  const entry = data?.entries[id]
  if (!data || !entry)
    return undefined
  return {
    url: `https://zeldawiki.wiki/w/index.php?oldid=${data.revision}#${encodeURIComponent(entry.section)}`,
    items: entry.items.map(item => ({ ...item, names: data.names[item.name] })),
  }
}

export function rewardName(item: Reward, locale: Locale) {
  return item.names?.[locale] ?? item.name
}
