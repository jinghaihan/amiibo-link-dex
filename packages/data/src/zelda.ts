import type { Reward, RewardGroup, Rewards } from './rewards'
import data from './zelda-rewards.json'

interface Drop {
  name: string
  rate: number
  stage?: number
  count?: number
}
interface Entry {
  section: string
  special?: Reward
  normal?: Drop[]
  extra?: Drop[]
  normalCount?: string
  extraCount?: string
  rare?: Drop[]
  common?: Drop[]
}

interface GameRewards {
  revision: number
  hints: Record<string, string>
  entries: Record<string, Entry>
  names: Record<string, NonNullable<Reward['names']>>
}

const games: Record<string, keyof typeof data> = {
  'The Legend of Zelda: Breath of the Wild': 'botw',
  'The Legend of Zelda: Tears of the Kingdom': 'totk',
}

const progress = {
  botw: ['plateau', 'glider', 'beast'],
  totk: ['start', 'sky', 'depths'],
}

export function zeldaRewards(id: string, game: string): Rewards | undefined {
  const key = games[game]
  if (!key)
    return
  const { entries, names, revision, hints }: GameRewards = data[key]
  const entry = entries[id]
  if (!entry)
    return
  const url = `https://zeldawiki.wiki/w/index.php?oldid=${revision}#${encodeURIComponent(entry.section)}`
  const specials = entry.special ? [{ ...entry.special, names: names[entry.special.name] }] : []
  if (!entry.rare)
    return { url, items: specials }

  const stages = progress[key]
  const indices = stages.map((_, index) => index)
  const suffix = key === 'botw' ? ['', 'Paraglider', 'DivineBeast'] : ['', 'Sky', 'Depths']
  const groups: RewardGroup[] = []
  const searchable = new Map(specials.map(item => [item.name, item]))
  for (const label of ['rare', 'common', 'extra', 'normal'] as const) {
    const drops = entry[label]
    if (!drops?.length)
      continue
    const chest = label === 'rare' || label === 'common'
    const items = drops.map(({ name, rate, count, stage = 0 }) => {
      // BotW replaces the entire chest table. TotK gates individual rolls.
      const available = chest && key === 'botw' ? [stage] : indices.slice(stage)
      const item = { name, names: names[name], note: label + suffix[stage] }
      if (!searchable.has(name))
        searchable.set(name, item)
      return { ...item, rate, count, available, hint: hints[name] }
    })
    groups.push({
      label,
      rate: { rare: 20, common: 80, normal: 100, extra: 20 }[label],
      quantity: label === 'normal' ? entry.normalCount : label === 'extra' ? entry.extraCount : undefined,
      column: chest ? 'boxShare' : 'itemShare',
      baseColumn: chest ? 'base' : undefined,
      lockedHint: chest && key === 'totk' ? 'locked' : undefined,
      items,
      hints: label === 'rare' ? ['pity'] : [],
    })
  }
  return { url, items: [...searchable.values()], table: { key, stages, groups, specials } }
}
