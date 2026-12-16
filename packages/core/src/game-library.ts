import type { Catalog, Figure, Game } from './catalog'
import { gameCovers as covers, rewardKey } from '@amiibo-link/data'
import { gameBase, matchGame, normalize } from './catalog'
import { gameReleaseDate } from './game-order'

const platformOrder: Game['platform'][] = ['Switch 2', 'Switch', 'Wii U', '3DS']
const featured = ['The Legend of Zelda', 'Animal Crossing', 'Splatoon', 'Xenoblade', 'Fire Emblem', 'Super Mario', 'Kirby', 'Metroid', 'Monster Hunter']
const families = ['Super Smash Bros.', 'Style Savvy', 'The Elder Scrolls', 'Resident Evil', 'Mega Man', 'Star Fox', 'Shovel Knight', 'Azure Striker Gunvolt']

function family(game: Game) {
  if (game.gameSeries)
    return game.gameSeries
  if (/\bYoshi\b/.test(game.name))
    return 'Yoshi'
  return families.find(name => game.name.startsWith(name)) ?? gameBase(game)
}

const priority = new Map(featured.map((name, rank) => [name, rank]))
const artwork: Record<string, string> = covers

export function gameLibrary(catalog: Catalog) {
  type Compatibility = NonNullable<Figure['games']>
  const entries = catalog.games.map((): Compatibility => [])
  for (const [figure, item] of catalog.figures.entries()) {
    for (const [index, effects] of item.games ?? [])
      entries[index]?.push([figure, effects])
  }

  // Only combine editions when both the compatible figures and their effects match.
  const groups = new Map<string, number[]>()
  for (const [index, game] of catalog.games.entries()) {
    const key = JSON.stringify([rewardKey(gameBase(game), game.platform), entries[index]])
    const group = groups.get(key) ?? []
    if (game.platform === 'Switch')
      group.unshift(index)
    else
      group.push(index)
    groups.set(key, group)
  }
  const dates = new Map<string, string>()
  return Array.from(groups.values(), (indices) => {
    const index = indices[0]!
    const game = catalog.games[index]!
    const platforms = indices.map(id => catalog.games[id]!.platform)
    const path = artwork[game.name]
    const series = family(game)
    const date = gameReleaseDate(game)
    if (date > (dates.get(series) ?? ''))
      dates.set(series, date)
    return {
      game,
      index,
      indices,
      platforms,
      displayPlatform: platformOrder.find(platform => platforms.includes(platform)) ?? game.platform,
      series,
      date,
      order: catalog.gameSeries?.[series]?.games.indexOf(gameBase(game)) ?? 0,
      count: entries[index]!.length,
      cover: path ? `https://www.nintendo.com${path}` : undefined,
      href: `#games/${encodeURIComponent(`${game.platform}:${game.name}`)}`,
    }
  }).sort((a, b) =>
    platformOrder.indexOf(a.displayPlatform) - platformOrder.indexOf(b.displayPlatform)
    || (priority.get(a.series) ?? featured.length) - (priority.get(b.series) ?? featured.length)
    || (dates.get(b.series) ?? '').localeCompare(dates.get(a.series) ?? '')
    || a.series.localeCompare(b.series, 'en')
    || a.order - b.order
    || b.date.localeCompare(a.date)
    || a.game.name.localeCompare(b.game.name, 'en'),
  )
}

export type LibraryGame = ReturnType<typeof gameLibrary>[number]

export function filterLibrary(catalog: Catalog, library: LibraryGame[], query: string) {
  const words = normalize(query).split(/\s+/)
  return library.filter(entry => entry.indices.some(index => matchGame(catalog, catalog.games[index]!, words)))
}
