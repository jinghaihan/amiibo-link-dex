import type { Locale } from './languages'
import rewardData from './zelda-rewards.json'

type LocalizedNames = Partial<Record<Locale, string>>
interface Reward { name: string, note: string }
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

export function figureRewards(id: string, game: string) {
  const data = games[game]
  const entry = data?.entries[id]
  if (!data || !entry)
    return undefined
  return {
    url: `https://zeldawiki.wiki/w/index.php?oldid=${data.revision}#${encodeURIComponent(entry.section)}`,
    items: entry.items.map(item => ({ ...item, names: data.names[item.name] })),
  }
}

export function rewardName(item: Reward & { names?: LocalizedNames }, locale: Locale) {
  return item.names?.[locale] ?? item.name
}
