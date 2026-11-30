import type { Catalog } from '../src/domain/catalog'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { disambiguateNames, figureName, filterFigures, gameSuggestions } from '../src/domain/catalog'
import { rewards } from '../src/locales/rewards'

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
    const results = filterFigures(catalog, '林克', option!.game!)
    const smash = results.find(figure => figure.id === '0100000000040002')
    expect(smash && figureName(smash, 'zh-Hans')).toBe('林克（大乱斗）')
    expect(results.length).toBeLessThan(catalog.figures.length)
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
    expect(rewards['0100000000040002']?.['The Legend of Zelda: Tears of the Kingdom']?.items.map(item => item.zh)).toContain('阴影之镜的布料')
  })
})
