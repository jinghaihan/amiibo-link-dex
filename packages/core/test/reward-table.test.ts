import type { RewardTable } from '@amiibo-link/data'
import { rewardGroups, rewardMatcher, rewardStage } from '@amiibo-link/core'
import { figureRewards } from '@amiibo-link/data'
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
