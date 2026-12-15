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
})
