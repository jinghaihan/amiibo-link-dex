import type { Catalog, Game } from './catalog'
import { gameReleases as releases } from '@amiibo-link/data'
import { findGameSeries, gameBase } from './catalog'

interface GameDetail {
  index: number
  game: Game
  matchesReward: boolean
  hasDetails: boolean
}

export function gameReleaseDate(game: Game) {
  const dates: Record<string, string> = releases.dates
  return dates[`${game.platform}:${game.name}`] ?? ''
}

function originalDate(game: Game) {
  const base = gameBase(game)
  return base === game.name ? gameReleaseDate(game) : gameReleaseDate({ name: base, platform: 'Switch' })
}

export function orderGameDetails<T extends GameDetail>(
  records: T[],
  catalog: Catalog,
  gameIndex: number | null,
  query = '',
  characterSeries?: string,
): T[] {
  const selected = gameIndex === null ? undefined : catalog.games[gameIndex]
  const series = selected?.gameSeries ?? findGameSeries(catalog, query)?.[0]
  const rank = (record: T) => {
    if (record.index === gameIndex)
      return 0
    if (selected && gameBase(record.game) === gameBase(selected))
      return 1
    if (record.matchesReward)
      return 2
    if (series && record.game.gameSeries === series)
      return 3
    if (characterSeries && record.game.gameSeries === characterSeries)
      return 4
    return 5
  }

  return [...records].sort((left, right) =>
    rank(left) - rank(right)
    || Number(right.hasDetails) - Number(left.hasDetails)
    || gameReleaseDate(right.game).localeCompare(gameReleaseDate(left.game))
    || originalDate(right.game).localeCompare(originalDate(left.game))
    || left.game.name.localeCompare(right.game.name, 'en')
    || left.game.platform.localeCompare(right.game.platform, 'en')
    || left.index - right.index,
  )
}
