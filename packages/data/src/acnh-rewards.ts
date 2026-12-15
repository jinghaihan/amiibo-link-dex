import type { Locale } from './languages'
import rewardData from './acnh-rewards.json'

type Names = { en: string } & Partial<Record<Locale, string>>
interface PricedItem {
  names: Names
  price: number
}
interface Actor {
  names: Names
  resident?: boolean
  hotel?: boolean
  posters?: PricedItem[]
}

interface NewHorizonsData {
  entries: Record<string, { actors: string[], shop?: string }>
  actors: Record<string, Actor>
  shops: Record<string, PricedItem[]>
}

const data: NewHorizonsData = rewardData
export const newHorizons = 'Animal Crossing: New Horizons'

export function newHorizonsRewards(id: string) {
  const entry = data.entries[id]
  if (!entry)
    return undefined

  const actors = entry.actors.map(code => data.actors[code]!)
  const residents = actors.filter(actor => actor.resident)
  const hasCharacter = entry.actors[0] !== 'villager'
  const collaboration = entry.shop === 'Zelda' || entry.shop === 'Splatoon'
  const posters = actors.flatMap(actor => actor.posters ?? [])
  return {
    residents: residents.map(actor => actor.names),
    collaboration,
    posters,
    photo: hasCharacter,
    coffee: hasCharacter && !collaboration && actors[0]?.names.en !== 'Brewster',
    hotel: actors.some(actor => actor.hotel) && !collaboration,
    vacationHome: hasCharacter && !collaboration,
    shop: entry.shop ? data.shops[entry.shop] : undefined,
    source: 'https://nookipedia.com/wiki/Amiibo#In_New_Horizons',
    translations: 'https://docs.google.com/spreadsheets/d/1MMbsvDfu59OY9YBEAfHhFJ6O8vRTllNFgMrX7RBZuyI/edit',
  }
}

export function newHorizonsFigureNames(id: string, name: string) {
  const code = data.entries[id]?.actors[0]
  const names = code ? data.actors[code]?.names : undefined
  return names?.en === name ? names : undefined
}
