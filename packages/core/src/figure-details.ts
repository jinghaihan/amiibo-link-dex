import type { Catalog, Figure } from './catalog'
import { figureRewards, newHorizons, newHorizonsRewards, rewardImages, rewardKey } from '@amiibo-link/data'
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
  const rewardGames = matchingRewardGames(catalog, figure, query)
  const compatible = figure.games ?? []
  const games = (scoped ? compatible.filter(([index]) => index === gameIndex) : compatible).map(([index, ids]) => {
    const game = catalog.games[index]!
    const base = gameBase(game)
    const animalCrossing = base === newHorizons ? newHorizonsRewards(figure.id) : undefined
    const key = rewardKey(base, game.platform)
    const verified = figureRewards(figure.id, key)
    const effects = ids.flatMap(([description, write]) => {
      const text = catalog.descriptions[description]
      return text ? [{ text, write }] : []
    })
    return {
      index,
      game,
      base,
      key,
      verified,
      animalCrossing,
      effects,
      matchesReward: rewardGames.has(key),
      title: game,
      platforms: [game.platform],
      hasDetails: Boolean(verified || animalCrossing),
      images: images[base],
    }
  })
  // Rank before merging so an explicit edition keeps its place and identity.
  const groups = new Map<string, typeof games[number]>()
  for (const record of orderGameDetails(games, catalog, gameIndex, query, figure.gameSeries)) {
    const { base, effects, hasDetails, game } = record
    if (!hasDetails && !effects.length)
      continue
    const key = hasDetails ? record.key : JSON.stringify([base, effects])
    const existing = groups.get(key)
    if (!existing) {
      groups.set(key, record)
      continue
    }
    if (!existing.platforms.includes(game.platform))
      existing.platforms.push(game.platform)
    if (game.name === base)
      existing.title = game
  }
  return [...groups.values()]
}
