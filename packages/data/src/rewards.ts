import type { Locale } from './languages'
import bayonettaData from './bayonetta-rewards.json'
import crossoverData from './crossover-rewards.json'
import donkeyKongData from './donkey-kong-rewards.json'
import festivalData from './festival-rewards.json'
import fireEmblemData from './fire-emblem-rewards.json'
import kirbyData from './kirby-rewards.json'
import marioExtrasData from './mario-extras-rewards.json'
import marioKartData from './mario-kart-rewards.json'
import marioPartyData from './mario-party-rewards.json'
import metroidData from './metroid-rewards.json'
import miitopiaData from './miitopia-rewards.json'
import monsterHunterData from './monster-hunter-rewards.json'
import newLeafData from './new-leaf-rewards.json'
import pikminData from './pikmin-rewards.json'
import shovelKnightData from './shovel-knight-rewards.json'
import splatoonData from './splatoon-rewards.json'
import starFoxData from './star-fox-rewards.json'
import streetFighterData from './street-fighter-rewards.json'
import styleSavvyData from './style-savvy-rewards.json'
import xenobladeData from './xenoblade-rewards.json'
import yoshiData from './yoshi-rewards.json'
import { zeldaRewards } from './zelda'
import zeldaExtrasData from './zelda-extras-rewards.json'

type LocalizedNames = Partial<Record<Locale, string>>
export interface Reward { name: string, note: string, names?: LocalizedNames }
export interface RewardGroup {
  label: string
  rate?: number
  quantity?: string
  column?: string
  baseColumn?: string
  lockedHint?: string
  items: (Reward & { value?: number, rate?: number, count?: number, available?: number[], hint?: string })[]
  hints?: string[]
}
export interface RewardTable {
  key: string
  intro?: string
  stages?: string[]
  groups: RewardGroup[]
  specials?: Reward[]
}
export interface Rewards {
  url: string
  items: Reward[]
  table?: RewardTable
}

const curatedGames: Record<string, {
  url: string
  entries: Record<string, string[]>
  shared?: string[]
  intro?: string
  groups?: RewardGroup[]
  rewards: Record<string, Reward>
}> = {
  ...fireEmblemData,
  ...festivalData,
  ...marioPartyData,
  ...starFoxData,
  ...crossoverData,
  ...miitopiaData,
  ...styleSavvyData,
  ...kirbyData,
  ...marioExtrasData,
  ...marioKartData,
  ...metroidData,
  ...monsterHunterData,
  ...newLeafData,
  ...splatoonData,
  ...xenobladeData,
  ...yoshiData,
  ...donkeyKongData,
  ...pikminData,
  ...streetFighterData,
  ...bayonettaData,
  ...shovelKnightData,
  ...zeldaExtrasData,
}

export function rewardKey(game: string, platform: string) {
  const edition = `${platform}:${game}`
  return curatedGames[edition] ? edition : game
}

export function figureRewards(id: string, game: string): Rewards | undefined {
  const curated = curatedGames[game]
  if (curated) {
    const keys = curated.entries[id]
    if (!keys)
      return undefined
    const items = [...keys, ...(curated.shared ?? [])].map(key => curated.rewards[key]!)
    const { url, groups, intro } = curated
    if (!groups)
      return { url, items }
    return {
      url,
      items: [...items, ...groups.flatMap(group => group.items)],
      table: { key: game, intro, groups, specials: items },
    }
  }

  return zeldaRewards(id, game)
}

export function rewardName(item: Reward, locale: Locale) {
  return item.names?.[locale] ?? item.name
}
