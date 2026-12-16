import { figureDetails, gameLibrary, prepareCatalog, searchFigures } from '@amiibo-link/core'
import raw from '@amiibo-link/data/catalog.json'
import { describe, expect, it } from 'vitest'

describe('bundled catalog', () => {
  it('prepares independent views without mutating the shared dataset', () => {
    const before = JSON.stringify(raw)
    const catalog = prepareCatalog(raw)
    expect(prepareCatalog(raw)).toEqual(catalog)
    expect(JSON.stringify(raw)).toBe(before)
  })

  it('uses the same reward priority and game scope outside Vue', () => {
    const catalog = prepareCatalog(raw)
    const query = '神兽兵装'
    const { figures } = searchFigures(catalog, query, null)
    const totk = gameLibrary(catalog).find(entry => entry.game.name === 'The Legend of Zelda: Tears of the Kingdom')!
    expect(figures).toHaveLength(4)
    for (const figure of figures) {
      const args = { catalog, figure, query }
      const all = figureDetails({ ...args, gameIndex: null, scoped: false })
      expect(all.slice(0, 2).map(item => item.base)).toContain(totk.game.name)
      const selected = figureDetails({ ...args, gameIndex: totk.index, scoped: true })
      expect(selected.map(item => item.index)).toEqual([totk.index])
    }
  })

  it('ranks the character series first and breaks edition ties by original release', () => {
    const catalog = prepareCatalog(raw)
    const figure = catalog.figures.find(item => item.id === '0100000000040002')!
    const args = { catalog, figure, gameIndex: null, query: '', scoped: false }
    const games = figureDetails(args)
    expect(games.slice(0, 2).map(item => item.title.name)).toEqual([
      'The Legend of Zelda: Tears of the Kingdom',
      'The Legend of Zelda: Breath of the Wild',
    ])
    expect(games[0]!.platforms).toEqual(['Switch 2', 'Switch'])
    expect(games[1]!.platforms).toEqual(['Switch 2', 'Switch', 'Wii U'])
    const selected = catalog.games.findIndex(game => game.platform === 'Switch' && game.name === games[1]!.base)
    expect(figureDetails({ ...args, gameIndex: selected })[0]!.index).toBe(selected)
    const other = figureDetails({ ...args, query: '海拉鲁赛手服' })
    expect(other[0]).toMatchObject({ base: 'Mario Kart 8 Deluxe', matchesReward: true })
  })

  it('keeps Pixel Toad on Wii U in search and in the unscoped drawer', () => {
    const catalog = prepareCatalog(raw)
    const name = 'Captain Toad: Treasure Tracker'
    const query = 'Pixel Toad'
    const figure = catalog.figures.find(item => item.id === '000a000000380102')!
    const details = figureDetails({ catalog, figure, gameIndex: null, query, scoped: false })
    const games = details.filter(record => record.base === name)
    expect(games).toHaveLength(2)
    expect(games[0]).toMatchObject({ platforms: ['Wii U'], matchesReward: true })
    expect(games[1]?.verified?.items[0]?.name).toBe('Invincibility Mushroom')
    const index = catalog.games.findIndex(game => game.platform === 'Switch' && game.name === name)
    expect(searchFigures(catalog, query, index, true).figures).toEqual([])
    expect(searchFigures(catalog, query, index).figures.map(item => item.id)).toEqual([figure.id])
  })

  it('keeps differing effects separate and falls back to date for an unknown series', () => {
    const catalog = {
      ...raw,
      games: [
        { platform: 'Wii U' as const, name: 'Mario Kart 8' },
        { platform: 'Switch' as const, name: 'Mario Kart 8' },
        { platform: 'Switch' as const, name: 'Super Smash Bros. Ultimate' },
      ],
      descriptions: ['First', 'Second'],
    }
    const figure = { ...raw.figures[0]!, gameSeries: undefined }
    figure.games = [[0, [[0, false]]], [1, [[1, false]]], [2, [[0, false]]]]
    const games = figureDetails({ catalog, figure, gameIndex: null, query: '', scoped: false })
    expect(games.filter(game => game.base === 'Mario Kart 8')).toHaveLength(2)
    expect(games[0]?.game.name).toBe('Super Smash Bros. Ultimate')
  })
})
