import { describe, expect, it } from 'vitest'
import { byKey, cards, dex, records, rewards } from '../src/model'
import { locales } from '../src/ui'

describe('mini Program catalog', () => {
  it('uses distinct IDs and renders both tabs in every language', () => {
    for (const locale of locales) {
      const figures = cards(locale, 'figures', '', null)
      expect(new Set(figures.map(item => item.key)).size).toBe(dex.figures.length)
      const games = cards(locale, 'games', '', null)
      expect(games.length).toBeGreaterThan(0)
      expect(games.every(item => item.title && item.shell && item.subtitle)).toBe(true)
      expect(figures.every(item => item.title && byKey(item.key))).toBe(true)
    }
  })

  it('keeps the selected edition and reward stage in scope', () => {
    const [game] = cards('zh-Hans', 'games', '旷野之息', null)
    const id = Number(game.key)
    const [item] = cards('zh-Hans', 'figures', '伊波娜', id)
    const rows = records(byKey(item.key)!, id, '伊波娜')
    expect(rows.map(row => row.index)).toEqual([id])
    const body = rewards(rows[0], 'zh-Hans', '伊波娜', null, 0)
    expect(body.stages.length).toBeGreaterThan(1)
    expect(body.stage).toBe(0)
    expect(body.rows.some(row => row.hit)).toBe(true)
    expect(rewards(rows[0], 'en', '', null, 1).stage).toBe(1)
  })

  it('prioritizes the matching reward across all games', () => {
    const [item] = cards('zh-Hans', 'figures', '神兽兵装', null)
    const [first] = records(byKey(item.key)!, null, '神兽兵装')
    expect(first.matchesReward).toBe(true)
    expect(first.base).toContain('Zelda')
  })
})
