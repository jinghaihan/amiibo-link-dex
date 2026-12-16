import type { Reward, RewardTable } from '@amiibo-link/data'
import { normalize } from './catalog'

export function rewardMatcher(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return (item: Reward) => words.length > 0 && [item.name, ...Object.values(item.names ?? {})].some((name) => {
    const text = normalize(name)
    return words.every(word => text.includes(word))
  })
}

export function rewardStage(table: RewardTable, saved: string | null, matches: (item: Reward) => boolean) {
  const stages = table.stages ?? []
  const index = stages.indexOf(saved ?? '')
  const preferred = index < 0 ? Math.max(0, stages.length - 1) : index
  const hits = table.groups.flatMap(group => group.items.filter(matches))
  if (!hits.length || hits.some(item => !item.available || item.available.includes(preferred)))
    return preferred
  // Reveal a search hit without changing the user's saved progress.
  return hits[0]?.available?.[0] ?? preferred
}

export function rewardGroups(table: RewardTable, stage: number, matches: (item: Reward) => boolean) {
  return table.groups.map((group) => {
    const items = group.items.filter(item => !item.available || item.available.includes(stage))
    const total = items.reduce((sum, item) => sum + (item.rate ?? 0), 0)
    const locked = group.lockedHint ? group.items.reduce((sum, item) => sum + (item.rate ?? 0), 0) - total : 0
    const partial = items.length > 0 && items.every(item => item.rate != null) && total + locked < 99.9
    const hints = new Set(group.hints)
    for (const item of items) {
      if (item.hint)
        hints.add(item.hint)
    }
    return { ...group, items, hints: [...hints], locked, partial, total, hit: items.some(matches) }
  })
}
