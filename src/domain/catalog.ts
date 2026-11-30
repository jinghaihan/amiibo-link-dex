import { figureNames, gameAliases, gamesZh } from '../locales/catalog-labels'

export type Locale = 'en' | 'zh-Hans'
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
  image: string
  games?: [number, [number, boolean][]][]
}

export interface Catalog { figures: Figure[], games: Game[], descriptions: string[] }
export interface Suggestion { key: string, kind: 'game' | 'figure', label: string, subtitle?: string, game?: number, figure?: Figure }

export function figureKey(figure: Figure) {
  return figure.variant ? `${figure.id}:${figure.variant}` : figure.id
}

export function gameBase(game: Game) {
  return game.name.replace(/\s*[–—-]\s*Nintendo Switch 2 Edition$/i, '')
}

export function gameName(game: Game, locale: Locale) {
  const name = gameBase(game)
  return locale === 'zh-Hans' ? (gamesZh[name] ?? name) : name
}

export function figureName(figure: Figure, locale: Locale) {
  const name = figureNames[figure.id]
  return locale === 'zh-Hans' ? (name?.[1] ?? figure.zh ?? figure.name) : (name?.[0] ?? figure.name)
}

export function normalize(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Diacritic}/gu, '').trim()
}

export function hasTokens(value: string, query: string) {
  const text = normalize(value)
  return normalize(query).split(/\s+/).every(token => text.includes(token))
}

export function matchGame(game: Game, query: string) {
  return hasTokens([game.name, gameName(game, 'zh-Hans'), ...(gameAliases[gameBase(game)] ?? [])].join(' '), query)
}

export function matchFigure(figure: Figure, query: string) {
  return hasTokens([figure.name, figure.character, figure.series, figureName(figure, 'en'), figureName(figure, 'zh-Hans')].join(' '), query)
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
  '0100000000040002', '0100000004180902', '0101000004190902', '01020100041a0902',
  '0100000003530902', '0100000003540902', '01000000034d0902', '01000000034b0902',
]

export async function loadCatalog(): Promise<Catalog> {
  const response = await fetch(`${import.meta.env.BASE_URL}catalogs/catalog.json`)
  if (!response.ok)
    throw new Error('Catalog unavailable')
  const result: Catalog = await response.json()
  const order = new Map(featured.map((id, index) => [id, index]))
  result.figures.sort((left, right) => (order.get(left.id) ?? featured.length) - (order.get(right.id) ?? featured.length))
  return result
}
