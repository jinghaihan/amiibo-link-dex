import type { Locale } from './languages'

type Platform = 'Switch 2' | 'Switch' | 'Wii U' | '3DS'
export type LocalizedNames = Partial<Record<Locale, string>>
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
