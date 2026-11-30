import type { Locale } from '../locales/languages'
import { figureNames, gameAliases, gamesZh } from '../locales/catalog-labels'
import { languages } from '../locales/languages'
import { officialFigureNames, officialGameNames, officialSeriesNames } from '../locales/official-labels'

export type { Locale } from '../locales/languages'
export type Platform = 'Switch 2' | 'Switch' | 'Wii U' | '3DS'
export interface Game { name: string, platform: Platform }
export interface Figure {
  id: string
  variant?: string
  name: string
  character: string
  series: string
  type: string
  zh?: string
  names?: Partial<Record<Locale, string>>
  image: string
  displayLabels?: Partial<Record<Locale, string>>
  games?: [number, [number, boolean][]][]
}

export interface Catalog { figures: Figure[], games: Game[], descriptions: string[] }
export interface Suggestion { key: string, kind: 'game' | 'figure', label: string, subtitle?: string, game?: number, figure?: Figure }

const catalogLocales = Object.keys(languages) as Locale[]

export function figureKey(figure: Figure) {
  return figure.variant ? `${figure.id}:${figure.variant}` : figure.id
}

export function gameBase(game: Game) {
  return game.name.replace(/\s*[–—-]\s*Nintendo Switch 2 Edition$/i, '')
}

export function gameName(game: Game, locale: Locale) {
  const name = gameBase(game)
  if (locale === 'zh-Hans')
    return gamesZh[name] ?? name
  return officialGameNames[name.replace(/'/g, '’')]?.[locale] ?? name
}

export function figureName(figure: Figure, locale: Locale) {
  const label = figure.displayLabels?.[locale]
  if (label)
    return label
  const name = figureNames[figure.id]
  if (locale === 'zh-Hans')
    return name?.[1] ?? figure.names?.[locale] ?? figure.zh ?? figure.name
  return officialFigureNames[figure.id]?.[locale] ?? figure.names?.[locale] ?? name?.[0] ?? figure.name
}

export function normalize(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Diacritic}/gu, '').trim()
}

export function hasTokens(value: string, query: string) {
  const text = normalize(value)
  return normalize(query).split(/\s+/).every(token => text.includes(token))
}

export function matchGame(game: Game, query: string) {
  return hasTokens([game.name, ...catalogLocales.map(locale => gameName(game, locale)), ...(gameAliases[gameBase(game)] ?? [])].join(' '), query)
}

export function matchFigure(figure: Figure, query: string) {
  return hasTokens([figure.name, figure.character, figure.series, figure.zh, ...catalogLocales.map(locale => figureName(figure, locale))].join(' '), query)
}

export function filterFigures(catalog: Catalog, query: string, gameIndex: number | null) {
  const games = new Set<number>()
  if (gameIndex !== null) {
    const game = catalog.games[gameIndex]
    const title = game && gameBase(game)
    for (const [index, entry] of catalog.games.entries()) {
      if (gameBase(entry) === title)
        games.add(index)
    }
  }
  else if (query.trim()) {
    for (const [index, game] of catalog.games.entries()) {
      if (matchGame(game, query))
        games.add(index)
    }
  }

  return catalog.figures.filter((figure) => {
    const related = figure.games?.some(([index]) => games.has(index)) ?? false
    return gameIndex === null ? related || matchFigure(figure, query) : related && matchFigure(figure, query)
  })
}

export function gameSuggestions(catalog: Catalog, query: string, locale: Locale): Suggestion[] {
  const names = new Set<string>()
  return catalog.games
    .map((game, index) => ({ game, index }))
    .sort((left, right) => Number(right.game.platform === 'Switch') - Number(left.game.platform === 'Switch'))
    .filter(({ game }) => {
      const title = gameBase(game)
      if (names.has(title) || !matchGame(game, query))
        return false
      names.add(title)
      return true
    })
    .slice(0, 4)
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

export function disambiguateNames(figures: Figure[]) {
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
        const series = officialSeriesNames[figure.series]?.[locale] ?? figure.series
        const code = counts.get(figure.series) === 1 ? '' : ` · ${figure.variant ?? figure.id.slice(8)}`
        const label = locale.startsWith('zh') || locale === 'ja' ? `${name}（${series}${code}）` : `${name} (${series}${code})`
        figure.displayLabels = { ...figure.displayLabels, [locale]: label }
      }
    }
  }
}

export async function loadCatalog(): Promise<Catalog> {
  const base = `${import.meta.env.BASE_URL}catalogs/`
  const [response, names] = await Promise.all([
    fetch(`${base}catalog.json`),
    fetch(`${base}fighter-names.json`)
      .then(async (res): Promise<Record<string, Figure['names']>> => res.ok ? await res.json() : {})
      .catch((): Record<string, Figure['names']> => ({})),
  ])
  if (!response.ok)
    throw new Error('Catalog unavailable')
  const result: Catalog = await response.json()
  for (const figure of result.figures)
    figure.names = names[figure.id]
  disambiguateNames(result.figures)
  const order = new Map(featured.map((id, index) => [id, index]))
  result.figures.sort((left, right) =>
    (order.get(left.id) ?? featured.length) - (order.get(right.id) ?? featured.length)
    || Number(right.type === 'Figure') - Number(left.type === 'Figure'),
  )
  return result
}
