import type { RewardTable } from '@amiibo-link/data'
import { gameBase, rewardGroups, rewardMatcher, rewardStage } from '@amiibo-link/core'
import { figureRewards, messages, rewardKey } from '@amiibo-link/data'
import catalog from '@amiibo-link/data/catalog.json'
import { describe, expect, it } from 'vitest'

const botw = 'The Legend of Zelda: Breath of the Wild'
const totk = 'The Legend of Zelda: Tears of the Kingdom'
const noQuery = rewardMatcher('')

describe('reward tables', () => {
  it('supports groups without progress, rates or images', () => {
    const table: RewardTable = {
      key: 'simple',
      groups: [{ label: 'bonus', items: [{ name: 'Bonus item', note: '' }] }],
    }
    const match = rewardMatcher('item bonus')
    expect(rewardStage(table, null, match)).toBe(0)
    expect(rewardGroups(table, 0, match)[0]).toMatchObject({ hit: true, partial: false, locked: 0 })
  })

  it('replaces chest pools but keeps ground drops across Breath of the Wild stages', () => {
    const rider = figureRewards('0100000003540902', botw)!.table!
    const [start, glider, beast] = [0, 1, 2].map(stage => rewardGroups(rider, stage, noQuery))
    expect(start![0]!.items).toEqual([])
    expect(glider![0]!.items.find(item => item.name.endsWith('Saddle'))?.rate).toBe(35)
    expect(beast![0]!.items.find(item => item.name.endsWith('Saddle'))?.rate).toBe(20)
    expect(beast!.slice(2)).toEqual(start!.slice(2))
    expect(beast![2]!.items).toContainEqual(expect.objectContaining({ name: 'Arrow', count: 5, rate: 40 }))
  })

  it('reveals a match at a later stage and does not redistribute locked draws', () => {
    const mipha = figureRewards('01070000035a0902', totk)!.table!
    const match = rewardMatcher('神兽兵装')
    expect(rewardStage(mipha, 'start', match)).toBe(1)
    expect(rewardStage(mipha, 'depths', match)).toBe(2)
    expect(rewardStage(mipha, 'start', noQuery)).toBe(0)
    expect(rewardGroups(mipha, 0, match)[0]).toMatchObject({ total: 50, locked: 50, partial: false, hit: false })
    expect(rewardGroups(mipha, 1, match)[0]).toMatchObject({ total: 100, locked: 0, hit: true })
  })

  it('distinguishes an incomplete source from gating and preserves special rewards', () => {
    const link = figureRewards('0100000000040002', totk)!.table!
    expect(rewardGroups(link, 2, noQuery).find(group => group.label === 'extra')).toMatchObject({ partial: true, total: 60 })
    expect(link.specials?.[0]?.name).toBe('Epona')
    const wolf = figureRewards('01030000024f0902', botw)!
    expect(wolf.table).toBeUndefined()
    expect(wolf.items[0]?.note).toBe('companion')
  })
})

describe('curated rewards', () => {
  it('resolves each referenced reward and the translations used by the drawer', () => {
    const notes = new Set<string>()
    const labels = new Set<string>()
    for (const figure of catalog.figures) {
      for (const [index] of figure.games ?? []) {
        const game = catalog.games[index]!
        const details = figureRewards(figure.id, rewardKey(gameBase(game), game.platform))
        if (!details)
          continue
        if (!details.items.length || details.items.some(item => !item?.name))
          throw new Error(`Invalid reward for ${figure.id} in ${game.name}`)
        const { table } = details
        for (const item of table ? table.specials ?? [] : details.items)
          notes.add(item.note)
        if (table?.intro)
          labels.add(table.intro)
        for (const group of table?.groups ?? []) {
          labels.add(group.label)
          if (group.column)
            labels.add(group.column)
          for (const hint of group.hints ?? [])
            labels.add(hint)
        }
      }
    }
    for (const locale of Object.values(messages)) {
      expect([...notes].filter(key => !(key in locale.rewardNotes))).toEqual([])
      expect([...labels].filter(key => !(key in locale.drops))).toEqual([])
    }
  })

  it('keeps series variants, paint jobs and costume numbers distinct', () => {
    const first = (id: string, game: string) => figureRewards(id, game)?.items[0]?.name
    expect(first('1f000000000a0002', 'Team Kirby Clash Deluxe')).toBe('Elemental Fragments ×10')
    expect(first('1f00000002540c02', 'Team Kirby Clash Deluxe')).toBe('Elemental Fragments ×20')
    expect(first('00000000003c0102', 'Super Mario Maker')).toBe('#12 Mario (Gold)')
    expect(first('0000000002380602', 'Super Mario Maker')).toBe('Big Mushroom (Classic Color)')
    const samus = '05c0000000060002'
    expect(figureRewards(samus, 'Metroid Prime: Federation Force')?.items.map(item => item.name))
      .toEqual(['Samus', 'Bounty Hunter'])
    expect(figureRewards(samus, 'Metroid Prime: Blast Ball')?.items.map(item => item.name)).toEqual(['Samus'])
  })
})
