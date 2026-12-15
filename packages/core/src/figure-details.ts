import type { Catalog, Figure } from './catalog'
import { figureRewards, newHorizons, newHorizonsRewards, rewardImages } from '@amiibo-link/data'
import { gameBase, matchingRewardGames } from './catalog'
import { orderGameDetails } from './game-order'

const images: Record<string, Record<string, string>> = rewardImages

export function figureDetails({ catalog, figure, gameIndex, query, scoped }: {
  catalog: Catalog
  figure: Figure
  gameIndex: number | null
  query: string
  scoped: boolean
}) {
  const seen = new Set<string>()
  const rewardGames = matchingRewardGames(catalog, figure, query)
  const compatible = figure.games ?? []
  const games = (scoped ? compatible.filter(([index]) => index === gameIndex) : compatible).map(([index, ids]) => {
    const game = catalog.games[index]!
    const base = gameBase(game)
    const animalCrossing = base === newHorizons ? newHorizonsRewards(figure.id) : undefined
    const verified = figureRewards(figure.id, base)
    const effects = ids.flatMap(([description, write]) => {
      const text = catalog.descriptions[description]
      return text ? [{ text, write }] : []
    })
    return {
      index,
      game,
      base,
      verified,
      animalCrossing,
      effects,
      matchesReward: rewardGames.has(base),
      hasDetails: Boolean(verified || animalCrossing),
      images: images[base],
    }
  })
  return orderGameDetails(games, catalog, gameIndex, query).filter(({ base, verified, animalCrossing, effects }) => {
    if (!verified && !animalCrossing && !effects.length)
      return false
    const key = verified || animalCrossing ? base : JSON.stringify([base, effects])
    if (seen.has(key))
      return false
    seen.add(key)
    return true
  })
}
