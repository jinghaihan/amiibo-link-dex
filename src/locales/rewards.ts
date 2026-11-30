import type { Locale } from './languages'
import fireEmblemData from './fire-emblem-rewards.json'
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

const fireEmblem: Record<string, {
  url: string
  entries: Record<string, string[]>
  shared?: string[]
  rewards: Record<string, Reward>
}> = fireEmblemData

export function figureRewards(id: string, game: string) {
  const fireEmblemGame = fireEmblem[game]
  if (fireEmblemGame) {
    const keys = fireEmblemGame.entries[id]
    if (!keys)
      return undefined
    const items = [...keys, ...(fireEmblemGame.shared ?? [])].map(key => fireEmblemGame.rewards[key]!)
    return { url: fireEmblemGame.url, items }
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
