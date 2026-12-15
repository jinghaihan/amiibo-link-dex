import type { Locale } from '../locales/languages'
import { newHorizons, newHorizonsFigureNames, newHorizonsRewards } from '../locales/acnh-rewards'
import { languages } from '../locales/languages'
import { figureRewards } from '../locales/rewards'

export type { Locale } from '../locales/languages'
type Platform = 'Switch 2' | 'Switch' | 'Wii U' | '3DS'
type LocalizedNames = Partial<Record<Locale, string>>
interface GameSeries { names?: LocalizedNames, aliases: string[], games: string[] }
export interface Game { name: string, platform: Platform, gameSeries?: string, names?: LocalizedNames, aliases?: string[] }
export interface Figure {
  id: string
  variant?: string
  name: string
  character: string
  series: string
  gameSeries?: string
  type: string
  names?: LocalizedNames
  aliases?: string[]
  image: string
  displayLabels?: Partial<Record<Locale, string>>
  games?: [number, [number, boolean][]][]
}

export interface Catalog {
  figures: Figure[]
  games: Game[]
  descriptions: string[]
  seriesNames?: Record<string, LocalizedNames>
  gameSeries?: Record<string, GameSeries>
}
export interface Suggestion { key: string, kind: 'game' | 'figure', label: string, subtitle?: string, game?: number, figure?: Figure }

const catalogLocales = Object.keys(languages) as Locale[]

export function figureKey(figure: Figure) {
  return figure.variant ? `${figure.id}:${figure.variant}` : figure.id
}

export function gameBase(game: Game) {
  return game.name.replace(/\s*[–—-]\s*Nintendo Switch 2 Edition$/i, '')
}

export function gameName(game: Game, locale: Locale) {
  return game.names?.[locale] ?? game.name
}

export function figureName(figure: Figure, locale: Locale) {
  return figure.displayLabels?.[locale] ?? figure.names?.[locale] ?? figure.name
}

export function normalize(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Diacritic}/gu, '').trim()
}

function includesWords(text: string, words: string[]) {
  return words.every(word => text.includes(word))
}

function seriesTerms(catalog: Catalog, name?: string) {
  if (!name)
    return []
  const series = catalog.gameSeries?.[name]
  return [name, ...Object.values(series?.names ?? {}), ...(series?.aliases ?? [])]
}

export function findGameSeries(catalog: Catalog, text: string) {
  return Object.entries(catalog.gameSeries ?? {}).find(([name]) =>
    seriesTerms(catalog, name).some(term => normalize(term) === normalize(text)),
  )
}

export function matchGame(catalog: Catalog, game: Game, words: string[]) {
  const text = normalize([
    game.name,
    ...Object.values(game.names ?? {}),
    ...(game.aliases ?? []),
    ...seriesTerms(catalog, game.gameSeries),
  ].join(' '))
  return includesWords(text, words)
}

interface SearchEntry {
  text: string
  rewards: Map<string, string[]>
}

const searchIndexes = new WeakMap<Catalog, Map<string, SearchEntry>>()

function searchIndex(catalog: Catalog) {
  const cached = searchIndexes.get(catalog)
  if (cached)
    return cached

  const index = new Map<string, SearchEntry>()
  const normalized = new Map<string, string>()
  const gameTitles = catalog.games.map(gameBase)
  for (const figure of catalog.figures) {
    const byGame = new Map<string, string[]>()
    for (const [gameIndex] of figure.games ?? []) {
      const game = gameTitles[gameIndex]
      if (!game || byGame.has(game))
        continue
      const rewards = figureRewards(figure.id, game)
      const horizons = game === newHorizons ? newHorizonsRewards(figure.id) : undefined
      const names = rewards?.items.flatMap(item => [item.name, ...Object.values(item.names ?? {})])
        ?? (horizons && [
          ...horizons.residents,
          ...horizons.posters.map(item => item.names),
          ...(horizons.shop?.map(item => item.names) ?? []),
        ].flatMap(Object.values))
      if (!names?.length)
        continue
      byGame.set(game, [...new Set(names.map((name) => {
        const cachedName = normalized.get(name)
        if (cachedName !== undefined)
          return cachedName
        const text = normalize(name)
        normalized.set(name, text)
        return text
      }))])
    }
    const text = normalize([
      figure.name,
      figure.character,
      figure.series,
      ...seriesTerms(catalog, figure.gameSeries),
      ...Object.values(figure.names ?? {}),
      ...Object.values(figure.displayLabels ?? {}),
      ...(figure.aliases ?? []),
    ].join(' '))
    index.set(figureKey(figure), { text, rewards: byGame })
  }
  searchIndexes.set(catalog, index)
  return index
}

function matchesReward(names: string[], words: string[]) {
  return names.some(name => includesWords(name, words))
}

export function matchingRewardGames(catalog: Catalog, figure: Figure, query: string) {
  const games = new Set<string>()
  const text = normalize(query)
  if (!text)
    return games

  const words = text.split(/\s+/)
  const rewards = searchIndex(catalog).get(figureKey(figure))?.rewards
  for (const [game, names] of rewards ?? []) {
    if (matchesReward(names, words))
      games.add(game)
  }
  return games
}

export function searchFigures(catalog: Catalog, query: string, gameIndex: number | null, exactEdition = false) {
  const text = normalize(query)
  if (gameIndex === null && !text)
    return { figures: catalog.figures, suggestions: [] }

  const series = gameIndex === null ? findGameSeries(catalog, text) : undefined
  if (series) {
    const figures = catalog.figures.filter(figure => figure.gameSeries === series[0])
    return { figures, suggestions: figures.slice(0, 5) }
  }

  const selected = gameIndex === null ? undefined : catalog.games[gameIndex]
  const title = selected && gameBase(selected)
  const words = text.split(/\s+/)
  const games = new Set<number>()
  for (const [index, game] of catalog.games.entries()) {
    if (gameIndex === null ? matchGame(catalog, game, words) : exactEdition ? index === gameIndex : gameBase(game) === title)
      games.add(index)
  }

  const index = text ? searchIndex(catalog) : undefined
  const figures: Figure[] = []
  const nameMatches: Figure[] = []
  const rewardMatches: Figure[] = []
  for (const figure of catalog.figures) {
    const related = figure.games?.some(([index]) => games.has(index)) ?? false
    if (gameIndex !== null && !related)
      continue

    const entry = index?.get(figureKey(figure))
    const nameMatch = entry && includesWords(entry.text, words)
    const rewardNames = title ? [entry?.rewards.get(title) ?? []] : entry?.rewards.values()
    const rewardMatch = !nameMatch && rewardNames && Array.from(rewardNames).some(names => matchesReward(names, words))

    if (nameMatch)
      nameMatches.push(figure)
    if (rewardMatch)
      rewardMatches.push(figure)
    if (nameMatch || rewardMatch || (related && (gameIndex === null || !text)))
      figures.push(figure)
  }
  return { figures, suggestions: [...nameMatches, ...rewardMatches].slice(0, 5) }
}

export function gameSuggestions(catalog: Catalog, query: string, locale: Locale): Suggestion[] {
  const names = new Set<string>()
  const text = normalize(query)
  const words = text.split(/\s+/)
  const series = findGameSeries(catalog, text)
  const seriesOrder = series?.[1].games
  return catalog.games
    .map((game, index) => ({ game, index }))
    .filter(({ game }) => series ? game.gameSeries === series[0] : matchGame(catalog, game, words))
    .sort((left, right) =>
      (seriesOrder ? seriesOrder.indexOf(gameBase(left.game)) - seriesOrder.indexOf(gameBase(right.game)) : 0)
      || Number(right.game.platform === 'Switch') - Number(left.game.platform === 'Switch'),
    )
    .filter(({ game }) => {
      const title = gameBase(game)
      if (names.has(title))
        return false
      names.add(title)
      return true
    })
    .slice(0, seriesOrder?.length ?? 4)
    .map(({ game, index }) => ({ key: `game:${index}`, kind: 'game', label: gameName(game, locale), subtitle: game.platform, game: index }))
}

const featured = [
  '0100000000040002',
  '0100000004180902',
  '0101000004190902',
  '01020100041a0902',
  '0100000003530902',
  '0100000003540902',
  '01000000034d0902',
  '0140000003550902',
  '01410000035c0902',
  '3200000000300002',
  '1f00000002540c02',
  '1919000000090002',
  '05c0000000060002',
  '01810000037d0002',
  '0000000000340102',
  '0005000000390102',
  '0008000002640102',
  '08000100003e0402',
  '3f000000042e0002',
  '35c0000002500a02',
  '0003000000370102',
]

export function disambiguateNames(figures: Figure[], seriesNames: Record<string, LocalizedNames> = {}) {
  for (const locale of catalogLocales) {
    const labels = new Map<string, Figure[]>()
    for (const figure of figures) {
      const name = figureName(figure, locale)
      const variants = labels.get(name) ?? []
      if (!variants.length)
        labels.set(name, variants)
      variants.push(figure)
    }

    for (const [name, variants] of labels) {
      if (variants.length < 2)
        continue
      const counts = new Map<string, number>()
      for (const figure of variants)
        counts.set(figure.series, (counts.get(figure.series) ?? 0) + 1)
      for (const figure of variants) {
        const series = seriesNames[figure.series]?.[locale] ?? figure.series
        const code = counts.get(figure.series) === 1 ? '' : ` · ${figure.variant ?? figure.id.slice(8)}`
        const label = locale.startsWith('zh') || locale === 'ja' ? `${name}（${series}${code}）` : `${name} (${series}${code})`
        figure.displayLabels = { ...figure.displayLabels, [locale]: label }
      }
    }
  }
}

export async function loadCatalog(): Promise<Catalog> {
  const response = await fetch(`${import.meta.env.BASE_URL}catalogs/catalog.json`)
  if (!response.ok)
    throw new Error('Catalog unavailable')
  const result: Catalog = await response.json()
  for (const figure of result.figures) {
    if (figure.series !== 'Animal Crossing')
      continue
    const names = newHorizonsFigureNames(figure.id, figure.name)
    if (names) {
      figure.aliases = [...new Set([...(figure.aliases ?? []), ...Object.values(figure.names ?? {})])]
      figure.names = { ...figure.names, ...names }
    }
  }
  disambiguateNames(result.figures, result.seriesNames)
  const order = new Map(featured.map((id, index) => [id, index]))
  result.figures.sort((left, right) =>
    (order.get(left.id) ?? featured.length) - (order.get(right.id) ?? featured.length)
    || Number(right.type === 'Figure') - Number(left.type === 'Figure'),
  )
  return result
}
