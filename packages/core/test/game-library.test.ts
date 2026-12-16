import { filterLibrary, gameLibrary, searchFigures } from '@amiibo-link/core'
import catalog from '@amiibo-link/data/catalog.json'
import { describe, expect, it } from 'vitest'

const library = gameLibrary(catalog)

describe('game library', () => {
  it('covers every edition exactly once', () => {
    expect(library.flatMap(entry => entry.indices).sort((a, b) => a - b)).toEqual(catalog.games.map((_, index) => index))
    expect(new Set(library.map(entry => entry.href)).size).toBe(library.length)
    expect(library.every(entry => entry.cover && entry.count)).toBe(true)
  })

  it('groups by newest supported platform, then keeps each series together', () => {
    const platforms = library.map(entry => entry.displayPlatform)
    expect(platforms.filter((name, i) => name !== platforms[i - 1])).toEqual(['Switch 2', 'Switch', 'Wii U', '3DS'])
    for (const platform of new Set(platforms)) {
      const series = library.filter(entry => entry.displayPlatform === platform).map(entry => entry.series)
      expect(series.filter((name, i) => name !== series[i - 1])).toHaveLength(new Set(series).size)
    }
  })

  it('matches aliases across combined versions and scopes reward searches', () => {
    const games = filterLibrary(catalog, library, '塞尔达')
    const [totk, botw] = games
    expect(totk.platforms).toEqual(['Switch', 'Switch 2'])
    expect(botw.displayPlatform).toBe('Switch 2')
    expect(botw.platforms).toEqual(['Switch', 'Switch 2', 'Wii U'])
    expect(filterLibrary(catalog, library, 'TOTK')).toEqual([totk])
    expect(filterLibrary(catalog, library, '异度之刃')).toHaveLength(3)
    expect(searchFigures(catalog, '神兽兵装', totk.index, true).figures).toHaveLength(4)
    expect(searchFigures(catalog, '阴影之镜的布料', botw.index, true).figures).toHaveLength(0)
  })

  it('keeps separate games when platform compatibility differs', () => {
    const editions = filterLibrary(catalog, library, 'Miitopia')
    expect(editions).toHaveLength(2)
    for (const { index, count } of editions) {
      const { figures } = searchFigures(catalog, '', index, true)
      expect(figures).toHaveLength(count)
      expect(figures.every(figure => figure.games?.some(([id]) => id === index))).toBe(true)
    }
  })
})
