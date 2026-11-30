import type { Catalog } from '../src/domain/catalog'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { disambiguateNames, figureName, filterFigures, gameSuggestions, matchFigure } from '../src/domain/catalog'
import { figureRewards, rewardName } from '../src/locales/rewards'

const catalog: Catalog = JSON.parse(readFileSync(new URL('../public/catalogs/catalog.json', import.meta.url), 'utf8'))

describe('amiibo catalog', () => {
  it('uses one image source and unique model/variant keys', () => {
    const ids = new Set(catalog.figures.map(figure => `${figure.id}:${figure.variant ?? ''}`))
    expect(ids.size).toBe(catalog.figures.length)
    expect(catalog.figures.length).toBeGreaterThan(900)
    expect(catalog.figures.every(figure => figure.image.startsWith('https://raw.githubusercontent.com/8bitDream/AmiiboAPI/'))).toBe(true)
  })

  it('looks up the Chinese game alias and filters by compatibility rather than figure series', () => {
    const [option] = gameSuggestions(catalog, '王国之泪', 'zh-Hans')
    expect(option?.game).toBeDefined()
    expect(option?.label).toBe('塞尔达传说 王国之泪')
    const results = filterFigures(catalog, '林克', option!.game!)
    const smash = results.find(figure => figure.id === '0100000000040002')
    expect(smash && figureName(smash, 'zh-Hans')).toBe('林克')
    expect(results.length).toBeLessThan(catalog.figures.length)
  })

  it('keeps preferred names in the catalog and uses alternate names for search', () => {
    const knight = catalog.figures.find(figure => figure.id === '1f01000000270002')!
    const cloud = catalog.figures.find(figure => figure.id === '3600000002590002')!
    const link = catalog.figures.find(figure => figure.id === '01000000034d0902')!

    expect(figureName(knight, 'zh-Hans')).toBe('魅塔骑士')
    expect(matchFigure(knight, '梅塔骑士')).toBe(true)
    expect(figureName(cloud, 'zh-Hans')).toBe('克劳德')
    expect(figureName(link, 'ko')).toBe(link.name)
  })

  it('only qualifies identical names in a flat catalog', () => {
    const figures = ['0101000003560902', '01010000000e0002', '0140000003550902']
      .map(id => ({ ...catalog.figures.find(figure => figure.id === id)! }))
    disambiguateNames(figures)
    expect(figures.map(figure => figureName(figure, 'en'))).toEqual([
      'Zelda (Legend Of Zelda)',
      'Zelda (Super Smash Bros.)',
      'Guardian',
    ])
  })

  it('finds the named reward on the compatible figure', () => {
    const rewards = figureRewards('0100000000040002', 'The Legend of Zelda: Tears of the Kingdom')
    expect(rewards?.items.map(item => rewardName(item, 'zh-Hans'))).toContain('阴影之镜的布料')
  })

  it('keeps Guardian rewards and progression conditions specific to each game', () => {
    const id = '0140000003550902'
    const breathOfTheWild = figureRewards(id, 'The Legend of Zelda: Breath of the Wild')
    const tearsOfTheKingdom = figureRewards(id, 'The Legend of Zelda: Tears of the Kingdom')

    expect(breathOfTheWild?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Ancient Core', note: 'rare' }),
      expect.objectContaining({ name: 'Ancient Arrow', note: 'rareParaglider' }),
    ]))
    expect(tearsOfTheKingdom?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Ancient-Sheikah Fabric', note: 'rare' }),
      expect.objectContaining({ name: 'Ancient Blade', note: 'commonDepths' }),
    ]))
  })
})
